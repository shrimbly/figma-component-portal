import { resolvePortalDisplayDimensions } from "./display-dimensions";
import type { PortalShowPayload } from "./messages";
import { RULER_STYLES, RulerOverlay } from "./ruler-overlay";
import { getPortalPosition, setPortalPosition } from "./storage";

const HOST_ID = "figma-frame-portal-host";

export type PortalHostCallbacks = {
  onRefresh: () => void;
  onClose: () => void;
};

export class PortalHost {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private panel: HTMLDivElement | null = null;
  private img: HTMLImageElement | null = null;
  private currentBlobUrl: string | null = null;
  private payload: PortalShowPayload | null = null;
  private hideUiTimer: ReturnType<typeof setTimeout> | null = null;
  private ruler: RulerOverlay | null = null;

  private shouldIgnoreKeyTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, button")) return true;
    return target.isContentEditable;
  }

  private readonly onPortalKeyDown = (event: KeyboardEvent): void => {
    if (!this.isMounted() || !this.panel || !this.payload) return;
    if (this.shouldIgnoreKeyTarget(event)) return;

    if (event.code === "KeyR" && event.altKey && !event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      this.ruler?.handleAltR();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (this.ruler?.isPlacing()) {
        this.ruler.cancelPlacing();
        return;
      }
      this.callbacks.onClose();
      return;
    }

    const step = event.shiftKey ? 10 : 1;
    let dx = 0;
    let dy = 0;
    switch (event.key) {
      case "ArrowLeft":
        dx = -step;
        break;
      case "ArrowRight":
        dx = step;
        break;
      case "ArrowUp":
        dy = -step;
        break;
      case "ArrowDown":
        dy = step;
        break;
      default:
        return;
    }

    event.preventDefault();
    event.stopPropagation();

    const left = Math.round((parseFloat(this.panel.style.left) || 0) + dx);
    const top = Math.round((parseFloat(this.panel.style.top) || 0) + dy);
    this.panel.style.left = `${left}px`;
    this.panel.style.top = `${top}px`;
    void setPortalPosition(this.payload.fileKey, this.payload.nodeId, {
      left,
      top,
    });
  };

  constructor(private callbacks: PortalHostCallbacks) {}

  isMounted(): boolean {
    return this.host !== null;
  }

  show(payload: PortalShowPayload): void {
    const blobUrl = this.createBlobUrl(payload);
    if (this.currentBlobUrl && this.currentBlobUrl !== blobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
    }

    this.currentBlobUrl = blobUrl;
    this.payload = payload;

    if (!this.host) {
      this.mount(payload);
      return;
    }

    this.updateContent(payload);
  }

  hide(): void {
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }
    this.payload = null;
    if (this.hideUiTimer) {
      clearTimeout(this.hideUiTimer);
      this.hideUiTimer = null;
    }
    window.removeEventListener("keydown", this.onPortalKeyDown, true);
    this.ruler?.destroy();
    this.ruler = null;
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.panel = null;
    this.img = null;
  }

  private mount(payload: PortalShowPayload): void {
    const host = document.createElement("div");
    host.id = HOST_ID;
    host.style.all = "initial";
    document.documentElement.appendChild(host);
    this.host = host;

    const shadow = host.attachShadow({ mode: "closed" });
    this.shadow = shadow;

    shadow.innerHTML = `
      <style>${PORTAL_STYLES}</style>
      <style>${RULER_STYLES}</style>
      <div class="portal" role="dialog" aria-label="Figma frame portal" tabindex="0" data-drag-surface>
        <span class="portal__title"></span>
        <div class="portal__actions">
          <button type="button" class="portal__btn" data-refresh title="Refresh from Figma">↻</button>
          <button type="button" class="portal__btn" data-close title="Close portal">×</button>
        </div>
        <div class="portal__canvas">
          <img class="portal__img" alt="" draggable="false" />
        </div>
        <div class="portal__controls portal__controls--bottom">
          <label class="portal__opacity">
            Opacity
            <input type="range" min="10" max="100" value="100" data-opacity />
          </label>
          <span class="portal__size" data-size></span>
        </div>
      </div>
    `;

    const panel = shadow.querySelector(".portal") as HTMLDivElement;
    const img = shadow.querySelector(".portal__img") as HTMLImageElement;
    const refreshBtn = shadow.querySelector("[data-refresh]") as HTMLButtonElement;
    const closeBtn = shadow.querySelector("[data-close]") as HTMLButtonElement;
    const opacityInput = shadow.querySelector("[data-opacity]") as HTMLInputElement;

    this.panel = panel;
    this.img = img;

    const stopDrag = (event: Event) => event.stopPropagation();

    refreshBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.callbacks.onRefresh();
    });
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.callbacks.onClose();
    });

    panel.setAttribute(
      "aria-keyshortcuts",
      "ArrowKeys Move Escape Close Alt+r Place ruler",
    );
    opacityInput.addEventListener("mousedown", stopDrag);
    opacityInput.addEventListener("pointerdown", stopDrag);
    opacityInput.addEventListener("input", () => {
      const value = Number(opacityInput.value) / 100;
      img.style.opacity = String(value);
    });

    this.ruler = new RulerOverlay();
    this.ruler.mount(shadow);

    window.addEventListener("keydown", this.onPortalKeyDown, true);
    panel.addEventListener("pointerdown", () => {
      panel.focus({ preventScroll: true });
    });
    panel.focus({ preventScroll: true });

    this.setupUiVisibility(panel);
    this.setupDrag(panel, payload.fileKey, payload.nodeId);
    void this.applySavedPosition(panel, payload.fileKey, payload.nodeId);
    this.updateContent(payload);
  }

  private createBlobUrl(payload: PortalShowPayload): string {
    const binary = atob(payload.imageBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: payload.mimeType });
    return URL.createObjectURL(blob);
  }

  private updateContent(payload: PortalShowPayload): void {
    if (!this.shadow || !this.img || !this.panel) return;

    const title = this.shadow.querySelector(".portal__title");
    const size = this.shadow.querySelector("[data-size]");

    const blobUrl = this.currentBlobUrl ?? this.createBlobUrl(payload);
    this.currentBlobUrl = blobUrl;
    this.img.src = blobUrl;
    this.applyDisplayDimensions(payload);

    if (title) {
      title.textContent = payload.label;
    }
    if (size) {
      size.textContent = this.formatSizeLabel(payload);
    }

    this.img.onload = () => {
      if (!this.img) return;
      this.applyDisplayDimensions(payload);
      if (size) {
        size.textContent = this.formatSizeLabel(payload, this.img);
      }
    };
  }

  private applyDisplayDimensions(payload: PortalShowPayload): void {
    if (!this.img || !this.panel) return;

    let width = payload.width;
    let height = payload.height;

    if (this.img.complete && this.img.naturalWidth > 0 && this.img.naturalHeight > 0) {
      const resolved = resolvePortalDisplayDimensions(
        payload,
        this.img.naturalWidth,
        this.img.naturalHeight,
      );
      width = resolved.width;
      height = resolved.height;
    }

    this.img.style.width = `${width}px`;
    this.img.style.height = `${height}px`;
    this.panel.style.width = `${width}px`;
    this.panel.style.height = "";
  }

  private formatSizeLabel(
    payload: PortalShowPayload,
    img?: HTMLImageElement,
  ): string {
    const design = `${payload.width}×${payload.height}`;
    const meta = `${payload.exportScale}× export`;

    if (!img?.complete || !img.naturalWidth) {
      return `${design} · ${meta}`;
    }

    const resolved = resolvePortalDisplayDimensions(
      payload,
      img.naturalWidth,
      img.naturalHeight,
    );
    const display = `${resolved.width}×${resolved.height}`;
    const bitmap = `${img.naturalWidth}×${img.naturalHeight}px`;

    if (resolved.exportMismatch) {
      return `${display} on screen · Figma ${design} · ${meta} · ${bitmap}`;
    }

    return `${display} · ${meta} · ${bitmap}`;
  }

  private async applySavedPosition(
    panel: HTMLDivElement,
    fileKey: string,
    nodeId: string,
  ): Promise<void> {
    const saved = await getPortalPosition(fileKey, nodeId);
    if (saved) {
      panel.style.left = `${Math.round(saved.left)}px`;
      panel.style.top = `${Math.round(saved.top)}px`;
      return;
    }
    panel.style.left = `${Math.max(16, Math.round(window.innerWidth / 2 - 120))}px`;
    panel.style.top = "80px";
  }

  private setupUiVisibility(panel: HTMLDivElement): void {
    const controls = panel.querySelectorAll(".portal__controls");

    const showUi = (): void => {
      if (this.hideUiTimer) {
        clearTimeout(this.hideUiTimer);
        this.hideUiTimer = null;
      }
      panel.classList.add("portal--ui-visible");
    };

    const scheduleHideUi = (): void => {
      if (this.hideUiTimer) clearTimeout(this.hideUiTimer);
      this.hideUiTimer = setTimeout(() => {
        panel.classList.remove("portal--ui-visible");
        this.hideUiTimer = null;
      }, 280);
    };

    panel.addEventListener("pointerenter", showUi);
    panel.addEventListener("pointerleave", scheduleHideUi);
    for (const control of controls) {
      control.addEventListener("pointerenter", showUi);
      control.addEventListener("pointerleave", scheduleHideUi);
    }
  }

  private setupDrag(
    panel: HTMLDivElement,
    fileKey: string,
    nodeId: string,
  ): void {
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;
    let activeTarget: HTMLElement | null = null;

    const onPointerMove = (event: PointerEvent) => {
      const left = originLeft + (event.clientX - startX);
      const top = originTop + (event.clientY - startY);
      panel.style.left = `${Math.round(left)}px`;
      panel.style.top = `${Math.round(top)}px`;
    };

    const onPointerUp = async (event: PointerEvent) => {
      if (!activeTarget) return;
      activeTarget.releasePointerCapture(event.pointerId);
      activeTarget.removeEventListener("pointermove", onPointerMove);
      activeTarget.removeEventListener("pointerup", onPointerUp);
      activeTarget = null;
      const left = Math.round(parseFloat(panel.style.left) || 0);
      const top = Math.round(parseFloat(panel.style.top) || 0);
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      await setPortalPosition(fileKey, nodeId, { left, top });
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement;
      if (target.closest("button, input, label")) return;

      event.preventDefault();
      activeTarget = event.currentTarget as HTMLElement;
      startX = event.clientX;
      startY = event.clientY;
      originLeft = parseFloat(panel.style.left) || 0;
      originTop = parseFloat(panel.style.top) || 0;
      activeTarget.setPointerCapture(event.pointerId);
      activeTarget.addEventListener("pointermove", onPointerMove);
      activeTarget.addEventListener("pointerup", onPointerUp);
    };

    panel.addEventListener("pointerdown", onPointerDown);
  }
}

const PORTAL_STYLES = `
  :host {
    all: initial;
  }

  .portal {
    position: fixed;
    z-index: 2147483646;
    box-sizing: border-box;
    background: transparent;
    overflow: visible;
    pointer-events: auto;
    font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
    font-size: 12px;
    cursor: grab;
    touch-action: none;
    transform: translateZ(0);
    outline: none;
  }

  .portal:active {
    cursor: grabbing;
  }

  .portal__canvas {
    position: relative;
    z-index: 1;
    line-height: 0;
  }

  .portal__img {
    display: block;
    max-width: none;
    max-height: none;
    vertical-align: top;
  }

  .portal__controls {
    position: absolute;
    left: 0;
    right: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    background: #f2f2f0;
    color: #1c1c1e;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.16);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease;
  }

  .portal--ui-visible .portal__controls,
  .portal--ui-visible .portal__actions,
  .portal:focus-within .portal__controls,
  .portal:focus-within .portal__actions {
    opacity: 1;
    pointer-events: auto;
  }

  .portal__controls--top {
    bottom: 100%;
    justify-content: space-between;
    border-radius: 14px 14px 0 0;
  }

  .portal__controls--bottom {
    top: 100%;
    justify-content: space-between;
    border-radius: 0 0 14px 14px;
    font-size: 11px;
    color: #767674;
    cursor: default;
  }

  .portal__title {
    position: absolute;
    left: 0;
    bottom: calc(100% + 4px);
    z-index: 3;
    max-width: min(360px, 100%);
    color: #0a84ff;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.2;
    text-shadow:
      0 1px 2px rgba(255, 255, 255, 0.9),
      0 0 8px rgba(255, 255, 255, 0.7);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
  }

  .portal__actions {
    position: absolute;
    right: 0;
    bottom: calc(100% + 4px);
    z-index: 4;
    display: flex;
    gap: 4px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease;
  }

  .portal__btn {
    width: 28px;
    height: 28px;
    border: 1px solid #d7d7d2;
    border-radius: 9px;
    background: #fff;
    color: #1c1c1e;
    cursor: pointer;
    font-size: 14px;
    font-weight: 700;
    line-height: 1;
    padding: 0;
  }

  .portal__btn:hover {
    border-color: #bdbdb7;
    background: #fbfbfa;
  }

  .portal__btn[data-refresh] {
    border-color: #111;
    background: #111;
    color: #fff;
  }

  .portal__btn[data-refresh]:hover {
    border-color: #000;
    background: #000;
  }

  .portal__opacity {
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: default;
  }

  .portal__opacity input {
    width: 72px;
    accent-color: #111;
  }

  .portal__size {
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }
`;
