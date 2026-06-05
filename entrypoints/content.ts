import { PortalHost } from "../lib/portal-host";
import type { ContentMessage } from "../lib/messages";

const LAUNCHER_HOST_ID = "figma-frame-portal-launcher";

type PortalStateResponse = {
  ok: boolean;
  error?: string;
  hasToken?: boolean;
  session?: { url: string } | null;
};

type PortalActionResponse = {
  ok: boolean;
  error?: string;
};

class PortalLauncher {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private input: HTMLInputElement | null = null;
  private actionButton: HTMLButtonElement | null = null;
  private message: HTMLParagraphElement | null = null;
  private hasToken = true;
  private hasSession = false;

  isMounted(): boolean {
    return this.host !== null;
  }

  toggle(): void {
    if (this.host) {
      this.hide();
      return;
    }
    this.show();
  }

  hide(): void {
    window.removeEventListener("keydown", this.onKeyDown, true);
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.input = null;
    this.actionButton = null;
    this.message = null;
  }

  private show(): void {
    const existing = document.getElementById(LAUNCHER_HOST_ID);
    existing?.remove();

    const host = document.createElement("div");
    host.id = LAUNCHER_HOST_ID;
    host.style.all = "initial";
    document.documentElement.appendChild(host);
    this.host = host;

    const shadow = host.attachShadow({ mode: "closed" });
    this.shadow = shadow;
    shadow.innerHTML = `
      <style>${LAUNCHER_STYLES}</style>
      <form class="launcher" aria-label="Figma Frame Portal launcher">
        <input
          class="launcher__input"
          type="url"
          autocomplete="off"
          spellcheck="false"
          placeholder="Paste Figma node URL"
        />
        <button class="launcher__button launcher__button--run" type="submit" title="Open or refresh portal" aria-label="Open or refresh portal">↻</button>
        <button class="launcher__button launcher__button--menu" type="button" title="Settings" aria-label="Open settings">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M8.9 2.5h2.2l.35 2.05c.35.12.68.26 1 .43l1.7-1.2 1.55 1.55-1.2 1.7c.17.32.31.66.42 1.02L17 8.9v2.2l-2.08.35c-.11.36-.25.7-.42 1.02l1.2 1.7-1.55 1.55-1.7-1.2c-.32.17-.65.31-1 .43l-.35 2.05H8.9l-.35-2.05c-.35-.12-.68-.26-1-.43l-1.7 1.2-1.55-1.55 1.2-1.7c-.17-.32-.31-.66-.42-1.02L3 11.1V8.9l2.08-.35c.11-.36.25-.7.42-1.02l-1.2-1.7 1.55-1.55 1.7 1.2c.32-.17.65-.31 1-.43L8.9 2.5Zm1.1 5.1a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z" fill="currentColor"/>
          </svg>
        </button>
        <p class="launcher__message" hidden></p>
      </form>
    `;

    const form = shadow.querySelector(".launcher") as HTMLFormElement;
    const input = shadow.querySelector(".launcher__input") as HTMLInputElement;
    const actionButton = shadow.querySelector(".launcher__button--run") as HTMLButtonElement;
    const menuButton = shadow.querySelector(".launcher__button--menu") as HTMLButtonElement;
    const message = shadow.querySelector(".launcher__message") as HTMLParagraphElement;

    this.input = input;
    this.actionButton = actionButton;
    this.message = message;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.run();
    });
    menuButton.addEventListener("click", () => {
      void chrome.runtime.sendMessage({ type: "portal:open-options" });
    });

    window.addEventListener("keydown", this.onKeyDown, true);
    input.focus({ preventScroll: true });
    void this.loadState();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.host) return;
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    this.hide();
  };

  private showMessage(text: string): void {
    if (!this.message) return;
    this.message.textContent = text;
    this.message.hidden = false;
  }

  private clearMessage(): void {
    if (!this.message) return;
    this.message.textContent = "";
    this.message.hidden = true;
  }

  private async loadState(): Promise<void> {
    const response = await chrome.runtime.sendMessage({ type: "portal:get-session" }) as PortalStateResponse;
    if (!response.ok) {
      this.showMessage(response.error ?? "Could not load portal state.");
      return;
    }

    this.hasToken = Boolean(response.hasToken);
    this.hasSession = Boolean(response.session);

    if (this.input) {
      this.input.disabled = !this.hasToken;
      this.input.placeholder = this.hasToken
        ? "Paste Figma node URL"
        : "Add Figma token in settings";
      if (response.session?.url && !this.input.value.trim()) {
        this.input.value = response.session.url;
      }
    }

    if (this.actionButton) {
      this.actionButton.disabled = !this.hasToken;
    }
  }

  private async run(): Promise<void> {
    this.clearMessage();

    if (!this.hasToken) {
      this.showMessage("Add your Figma token in settings.");
      return;
    }

    if (this.actionButton) {
      this.actionButton.disabled = true;
    }

    const url = this.input?.value.trim() ?? "";
    const request = url
      ? { type: "portal:open", url }
      : this.hasSession
        ? { type: "portal:refresh" }
        : null;

    if (!request) {
      this.showMessage("Paste a Figma design link with node-id.");
      if (this.actionButton) this.actionButton.disabled = false;
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage(request) as PortalActionResponse;
      if (!response.ok) {
        this.showMessage(response.error ?? "Portal action failed.");
        return;
      }
      this.hide();
    } catch (error) {
      this.showMessage(error instanceof Error ? error.message : "Portal action failed.");
    } finally {
      if (this.actionButton) {
        this.actionButton.disabled = false;
      }
    }
  }
}

function isVisibleColor(color: string): boolean {
  return !color.includes("rgba(0, 0, 0, 0)") && color !== "transparent";
}

function getPageBackgroundColor(): string {
  const samplePoints = [
    [window.innerWidth - 16, 16],
    [window.innerWidth - 120, 16],
    [16, 16],
    [Math.floor(window.innerWidth / 2), 16],
  ] as const;

  for (const [x, y] of samplePoints) {
    const element = document.elementFromPoint(x, y);
    if (!element) continue;

    let current: Element | null = element;
    while (current) {
      const color = getComputedStyle(current).backgroundColor;
      if (isVisibleColor(color)) return color;
      current = current.parentElement;
    }
  }

  const bodyColor = getComputedStyle(document.body).backgroundColor;
  if (isVisibleColor(bodyColor)) return bodyColor;

  const documentColor = getComputedStyle(document.documentElement).backgroundColor;
  if (isVisibleColor(documentColor)) return documentColor;

  return "#ffffff";
}

export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_idle",

  main() {
    const launcher = new PortalLauncher();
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
        launcher.hide();
        portal.show((message as ContentMessage & { type: "portal:show" }).payload);
        sendResponse({ ok: true });
        return true;
      }

      if (type === "portal:hide") {
        portal.hide();
        sendResponse({ ok: true });
        return true;
      }

      if (type === "portal:get-page-background") {
        sendResponse({ ok: true, color: getPageBackgroundColor() });
        return true;
      }

      if (type === "launcher:toggle") {
        launcher.toggle();
        sendResponse({ ok: true });
        return true;
      }

      return false;
    });
  },
});

const LAUNCHER_STYLES = `
  :host {
    all: initial;
  }

  .launcher {
    position: fixed;
    top: 0;
    right: 44px;
    z-index: 2147483647;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 34px 34px;
    gap: 6px;
    width: min(420px, calc(100vw - 88px));
    padding: 8px;
    margin: 0;
    border: 1px solid rgba(0, 0, 0, 0.1);
    border-top: 0;
    border-radius: 0 0 16px 16px;
    background: #f2f2f0;
    box-shadow: 0 14px 38px rgba(0, 0, 0, 0.18);
    font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
    font-size: 13px;
    pointer-events: auto;
    box-sizing: border-box;
  }

  .launcher,
  .launcher * {
    box-sizing: border-box;
  }

  .launcher__input {
    width: 100%;
    height: 34px;
    min-width: 0;
    padding: 0 11px;
    border: 1px solid #d7d7d2;
    border-radius: 10px;
    outline: none;
    background: #fff;
    color: #1c1c1e;
    font: inherit;
  }

  .launcher__input::placeholder {
    color: #767674;
  }

  .launcher__input:focus {
    border-color: #111;
    box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.08);
  }

  .launcher__input:disabled {
    background: #f1f1ef;
    color: #767674;
  }

  .launcher__button {
    width: 34px;
    height: 34px;
    padding: 0;
    border: 1px solid #d7d7d2;
    border-radius: 10px;
    background: #fff;
    color: #1c1c1e;
    cursor: pointer;
    font: inherit;
    font-size: 15px;
    font-weight: 700;
    line-height: 1;
  }

  .launcher__button:hover:not(:disabled) {
    border-color: #bdbdb7;
    background: #fbfbfa;
  }

  .launcher__button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .launcher__button--run {
    border-color: #111;
    background: #111;
    color: #fff;
    font-size: 16px;
  }

  .launcher__button--run:hover:not(:disabled) {
    background: #000;
  }

  .launcher__button--menu {
    color: #767674;
  }

  .launcher__button--menu svg {
    display: block;
    width: 18px;
    height: 18px;
    margin: auto;
  }

  .launcher__message {
    grid-column: 1 / -1;
    margin: 2px 0 0;
    padding: 7px 9px;
    border: 1px solid rgba(180, 35, 24, 0.22);
    border-radius: 10px;
    background: #fff3f0;
    color: #b42318;
    font-size: 12px;
    line-height: 1.35;
  }

  @media (max-width: 520px) {
    .launcher {
      right: 8px;
      width: calc(100vw - 16px);
    }
  }
`;
