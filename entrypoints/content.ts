import { PortalHost } from "../lib/portal-host";
import type { ContentMessage } from "../lib/messages";

export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_idle",

  main() {
    const portal = new PortalHost({
      onRefresh: () => {
        void chrome.runtime.sendMessage({ type: "portal:refresh-from-content" });
      },
      onClose: () => {
        void chrome.runtime.sendMessage({ type: "portal:close-from-content" });
      },
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== "object" || !("type" in message)) {
        return false;
      }

      const type = message.type as string;

      if (type === "portal:ping") {
        sendResponse({ ok: true });
        return true;
      }

      if (type === "portal:show") {
        portal.show((message as ContentMessage & { type: "portal:show" }).payload);
        sendResponse({ ok: true });
        return true;
      }

      if (type === "portal:hide") {
        portal.hide();
        sendResponse({ ok: true });
        return true;
      }

      return false;
    });
  },
});
