export default defineBackground(() => {
  async function ensureContentScript(tabId: number): Promise<void> {
    try {
      await chrome.tabs.sendMessage(tabId, { type: "portal:ping" });
      return;
    } catch {
      // Content script not ready yet — inject programmatically (needs host_permissions).
    }

    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["/content-scripts/content.js"],
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not inject portal.";
      if (message.includes("permission") || message.includes("Cannot access")) {
        throw new Error(
          `${message} Reload the extension after updating, refresh this tab, then try again.`,
        );
      }
      throw error;
    }
  }

  async function sendToTab(
    tabId: number,
    message: { type: string; payload?: unknown },
  ): Promise<void> {
    await ensureContentScript(tabId);
    await chrome.tabs.sendMessage(tabId, message);
  }

  async function openPortal(url: string, tabId: number): Promise<void> {
    const { buildPortalPayload, resolveToken } = await import(
      "../lib/portal-pipeline"
    );
    const { parseFigmaUrl } = await import("../lib/parse-figma-url");
    const { setPortalSession, clearPortalSession } = await import(
      "../lib/session"
    );

    const token = await resolveToken();
    const parsed = parseFigmaUrl(url);
    const payload = await buildPortalPayload(url, token);

    await setPortalSession({
      url,
      fileKey: parsed.fileKey,
      nodeId: parsed.nodeId,
      label: payload.label,
      tabId,
    });

    await sendToTab(tabId, { type: "portal:show", payload });
  }

  async function refreshPortal(): Promise<void> {
    const { getPortalSession } = await import("../lib/session");
    const { buildPortalPayload, resolveToken } = await import(
      "../lib/portal-pipeline"
    );

    const session = await getPortalSession();
    if (!session) {
      throw new Error("No active portal. Open a Figma link first.");
    }

    const token = await resolveToken();
    const payload = await buildPortalPayload(session.url, token);

    await sendToTab(session.tabId, { type: "portal:show", payload });
  }

  async function closePortal(): Promise<void> {
    const { getPortalSession, clearPortalSession } = await import(
      "../lib/session"
    );
    const session = await getPortalSession();
    await clearPortalSession();

    if (session?.tabId) {
      try {
        await chrome.tabs.sendMessage(session.tabId, { type: "portal:hide" });
      } catch {
        // Tab may be closed
      }
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const handle = async () => {
      if (!message || typeof message !== "object" || !("type" in message)) {
        return { ok: false as const, error: "Invalid message" };
      }

      const type = message.type as string;

      if (type === "figma:validate-token") {
        const { validateFigmaToken } = await import("../lib/figma-api");
        const token = message.token as string;
        const user = await validateFigmaToken(token);
        return { ok: true as const, email: user.email, handle: user.handle };
      }

      if (type === "figma:get-token") {
        const { getFigmaToken } = await import("../lib/storage");
        const token = await getFigmaToken();
        return { ok: true as const, hasToken: Boolean(token) };
      }

      if (type === "portal:get-session") {
        const { getPortalSession } = await import("../lib/session");
        const { getFigmaToken } = await import("../lib/storage");
        const session = await getPortalSession();
        const token = await getFigmaToken();
        return {
          ok: true as const,
          session,
          hasToken: Boolean(token),
        };
      }

      if (type === "portal:open") {
        const url = message.url as string;
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!tab?.id) {
          return { ok: false as const, error: "No active tab." };
        }
        if (tab.url?.startsWith("chrome://") || tab.url?.startsWith("chrome-extension://")) {
          return {
            ok: false as const,
            error: "Open a regular web page first, then launch the portal.",
          };
        }
        await openPortal(url, tab.id);
        return { ok: true as const };
      }

      if (type === "portal:refresh") {
        await refreshPortal();
        return { ok: true as const };
      }

      if (type === "portal:close") {
        await closePortal();
        return { ok: true as const };
      }

      if (type === "portal:refresh-from-content") {
        await refreshPortal();
        return { ok: true as const };
      }

      if (type === "portal:close-from-content") {
        await closePortal();
        return { ok: true as const };
      }

      return { ok: false as const, error: "Unknown message type" };
    };

    handle()
      .then(sendResponse)
      .catch((error: unknown) => {
        const msg =
          error instanceof Error ? error.message : "Something went wrong.";
        sendResponse({ ok: false, error: msg });
      });

    return true;
  });
});
