export default defineBackground(() => {
  function toCssColor(r: number, g: number, b: number): string {
    return `rgb(${r}, ${g}, ${b})`;
  }

  async function getViewportTopColor(): Promise<string | null> {
    const dataUrl = await chrome.tabs.captureVisibleTab(
      chrome.windows.WINDOW_ID_CURRENT,
      { format: "png" },
    );
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;

    context.drawImage(bitmap, 0, 0);

    const sampleWidth = Math.min(520, bitmap.width);
    const sampleHeight = Math.min(28, bitmap.height);
    const startX = Math.max(0, bitmap.width - sampleWidth);
    const imageData = context.getImageData(startX, 0, sampleWidth, sampleHeight);
    const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

    for (let i = 0; i < imageData.data.length; i += 4) {
      const r = imageData.data[i];
      const g = imageData.data[i + 1];
      const b = imageData.data[i + 2];
      const a = imageData.data[i + 3];
      if (r === undefined || g === undefined || b === undefined || a === undefined || a < 128) {
        continue;
      }

      const key = `${Math.round(r / 8)},${Math.round(g / 8)},${Math.round(b / 8)}`;
      const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
      bucket.count += 1;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      buckets.set(key, bucket);
    }

    let best: { count: number; r: number; g: number; b: number } | null = null;
    for (const bucket of buckets.values()) {
      if (!best || bucket.count > best.count) {
        best = bucket;
      }
    }
    if (!best) return null;

    return toCssColor(
      Math.round(best.r / best.count),
      Math.round(best.g / best.count),
      Math.round(best.b / best.count),
    );
  }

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

      if (type === "portal:get-page-background") {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!tab?.id || tab.url?.startsWith("chrome://") || tab.url?.startsWith("chrome-extension://")) {
          return { ok: true as const, color: "#f2f2f0" };
        }

        try {
          const capturedColor = await getViewportTopColor();
          if (capturedColor) {
            return { ok: true as const, color: capturedColor };
          }
        } catch {
          // Fall back to computed styles below.
        }

        try {
          await ensureContentScript(tab.id);
          const response = await chrome.tabs.sendMessage(tab.id, {
            type: "portal:get-page-background",
          });
          return {
            ok: true as const,
            color: typeof response?.color === "string" ? response.color : "#f2f2f0",
          };
        } catch {
          return { ok: true as const, color: "#f2f2f0" };
        }
      }

      if (type === "portal:open-options") {
        await chrome.runtime.openOptionsPage();
        return { ok: true as const };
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

  chrome.action.onClicked.addListener((tab) => {
    void (async () => {
      if (!tab.id || tab.url?.startsWith("chrome://") || tab.url?.startsWith("chrome-extension://")) {
        await chrome.runtime.openOptionsPage();
        return;
      }

      await sendToTab(tab.id, { type: "launcher:toggle" });
    })();
  });
});
