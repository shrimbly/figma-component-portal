import {
  getRulerChipPosition,
  setRulerChipPosition,
} from "./storage";

export type PlacedRuler = {
  id: string;
  axis: "x" | "y";
  /** Viewport position: clientY for horizontal, clientX for vertical */
  position: number;
};

type PlacementMode = "idle" | "horizontal" | "vertical";

export class RulerOverlay {
  private root: HTMLDivElement | null = null;
  private hint: HTMLDivElement | null = null;
  private linesHost: HTMLDivElement | null = null;
  private chip: HTMLDivElement | null = null;
  private chipValue: HTMLSpanElement | null = null;
  private cursorLabel: HTMLDivElement | null = null;
  private chipUsesCornerAnchor = true;
  private placed: PlacedRuler[] = [];
  private mode: PlacementMode = "idle";
  private cursorX = 0;
  private cursorY = 0;
  private nextId = 0;

  private readonly onMouseMove = (event: MouseEvent): void => {
    this.cursorX = event.clientX;
    this.cursorY = event.clientY;
    if (this.isActive()) {
      this.updateChip();
    }
    if (this.mode !== "idle") {
      this.renderLines();
    }
  };

  private readonly onClick = (event: MouseEvent): void => {
    if (this.isChipInComposedPath(event)) return;

    if (this.findPinnedRulerInComposedPath(event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (this.mode === "idle") return;

    event.preventDefault();
    event.stopPropagation();

    const axis = this.mode === "horizontal" ? "y" : "x";
    const position = axis === "y" ? this.cursorY : this.cursorX;
    this.placed.push({
      id: `ruler-${this.nextId++}`,
      axis,
      position: Math.round(position),
    });

    this.stopPlacing();
    this.renderLines();
    this.updateChip();
  };

  mount(parent: ShadowRoot): void {
    this.root = document.createElement("div");
    this.root.className = "rulers";

    this.hint = document.createElement("div");
    this.hint.className = "rulers__hint";
    this.hint.hidden = true;

    this.linesHost = document.createElement("div");
    this.linesHost.className = "rulers__lines";

    this.chip = document.createElement("div");
    this.chip.className = "rulers__chip";
    this.chip.dataset.rulerChip = "true";
    this.chip.hidden = true;
    this.chipValue = document.createElement("span");
    this.chipValue.className = "rulers__chip-value";
    this.chip.appendChild(this.chipValue);

    this.cursorLabel = document.createElement("div");
    this.cursorLabel.className = "rulers__cursor-label";
    this.cursorLabel.hidden = true;

    this.root.append(this.hint, this.linesHost, this.chip, this.cursorLabel);
    parent.appendChild(this.root);

    void this.applyChipPosition();
    this.setupChipDrag(this.chip);

    window.addEventListener("mousemove", this.onMouseMove, true);
    window.addEventListener("click", this.onClick, true);
  }

  destroy(): void {
    window.removeEventListener("mousemove", this.onMouseMove, true);
    window.removeEventListener("click", this.onClick, true);
    this.stopPlacing();
    this.root?.remove();
    this.root = null;
    this.hint = null;
    this.linesHost = null;
    this.chip = null;
    this.chipValue = null;
    this.cursorLabel = null;
    this.placed = [];
  }

  handleAltR(): void {
    if (this.mode === "idle") {
      this.mode = "horizontal";
      this.root?.classList.add("rulers--placing");
      this.updateHint();
      this.renderLines();
      this.updateChip();
      return;
    }

    this.mode = this.mode === "horizontal" ? "vertical" : "horizontal";
    this.updateHint();
    this.renderLines();
    this.updateChip();
  }

  cancelPlacing(): void {
    this.stopPlacing();
    this.renderLines();
    this.updateChip();
  }

  isPlacing(): boolean {
    return this.mode !== "idle";
  }

  private isActive(): boolean {
    return this.placed.length > 0 || this.mode !== "idle";
  }

  private stopPlacing(): void {
    this.mode = "idle";
    this.root?.classList.remove("rulers--placing");
    if (this.hint) this.hint.hidden = true;
  }

  private removePlaced(id: string): void {
    this.placed = this.placed.filter((r) => r.id !== id);
    this.renderLines();
    this.updateChip();
  }

  private movePlaced(id: string, position: number): void {
    const ruler = this.placed.find((r) => r.id === id);
    if (!ruler) return;
    ruler.position = Math.round(position);
  }

  private isChipInComposedPath(event: MouseEvent): boolean {
    return event.composedPath().some(
      (node) =>
        node instanceof HTMLElement && node.closest("[data-ruler-chip]"),
    );
  }

  private findPinnedRulerInComposedPath(event: MouseEvent): string | null {
    for (const node of event.composedPath()) {
      if (!(node instanceof HTMLElement)) continue;
      if (!node.classList.contains("ruler--pinned")) continue;
      const id = node.dataset.rulerId;
      if (id) return id;
    }
    return null;
  }

  private updateHint(): void {
    if (!this.hint) return;
    this.hint.hidden = false;
    if (this.mode === "horizontal") {
      this.hint.textContent =
        "Horizontal ruler — click to place · drag to move · Alt+R for vertical";
    } else if (this.mode === "vertical") {
      this.hint.textContent =
        "Vertical ruler — click to place · drag to move · Alt+R for horizontal";
    }
  }

  private getHorizontalPositions(): number[] {
    const positions = this.placed
      .filter((r) => r.axis === "y")
      .map((r) => r.position);
    if (this.mode === "horizontal") {
      positions.push(this.cursorY);
    }
    return positions;
  }

  private getVerticalPositions(): number[] {
    const positions = this.placed
      .filter((r) => r.axis === "x")
      .map((r) => r.position);
    if (this.mode === "vertical") {
      positions.push(this.cursorX);
    }
    return positions;
  }

  private nearestDistance(cursor: number, positions: number[]): number | null {
    if (positions.length === 0) return null;
    return Math.min(...positions.map((p) => Math.abs(cursor - p)));
  }

  private updateChip(): void {
    if (!this.chip || !this.chipValue) return;

    if (!this.isActive()) {
      this.chip.hidden = true;
      if (this.cursorLabel) this.cursorLabel.hidden = true;
      return;
    }

    const label = this.formatDistances();
    this.chipValue.textContent = label;
    this.chip.hidden = label.length === 0;
    if (!this.chip.hidden) {
      this.ensureChipOnScreen();
    }
    this.updateCursorLabel(label);
    this.root?.classList.add("rulers--active");
  }

  private formatDistances(): string {
    const verticalDist = this.nearestDistance(
      this.cursorY,
      this.getHorizontalPositions(),
    );
    const horizontalDist = this.nearestDistance(
      this.cursorX,
      this.getVerticalPositions(),
    );

    const parts: string[] = [];
    if (verticalDist !== null) {
      parts.push(`↕ ${Math.round(verticalDist)}px`);
    }
    if (horizontalDist !== null) {
      parts.push(`↔ ${Math.round(horizontalDist)}px`);
    }
    return parts.join(" · ");
  }

  private updateCursorLabel(label: string): void {
    if (!this.cursorLabel) return;

    if (!this.isActive() || label.length === 0) {
      this.cursorLabel.hidden = true;
      return;
    }

    this.cursorLabel.textContent = label;
    this.cursorLabel.hidden = false;

    const margin = 14;
    const width = this.cursorLabel.offsetWidth || 80;
    const height = this.cursorLabel.offsetHeight || 24;
    const left = Math.min(
      window.innerWidth - width - 8,
      Math.max(8, this.cursorX + margin),
    );
    const top = Math.min(
      window.innerHeight - height - 8,
      Math.max(8, this.cursorY + margin),
    );
    this.cursorLabel.style.left = `${Math.round(left)}px`;
    this.cursorLabel.style.top = `${Math.round(top)}px`;
  }

  private ensureChipOnScreen(): void {
    if (!this.chip || this.chip.hidden) return;

    if (this.chipUsesCornerAnchor) {
      this.applyDefaultChipCorner();
      return;
    }

    const rect = this.chip.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    const left = Math.min(maxLeft, Math.max(8, rect.left));
    const top = Math.min(maxTop, Math.max(8, rect.top));
    this.chip.style.left = `${Math.round(left)}px`;
    this.chip.style.top = `${Math.round(top)}px`;
    this.chip.style.right = "auto";
    this.chip.style.bottom = "auto";
  }

  private applyDefaultChipCorner(): void {
    if (!this.chip) return;
    this.chip.style.left = "auto";
    this.chip.style.top = "auto";
    this.chip.style.right = "16px";
    this.chip.style.bottom = "16px";
  }

  private renderLines(): void {
    if (!this.linesHost || !this.root) return;

    const fragment = document.createDocumentFragment();

    for (const ruler of this.placed) {
      fragment.appendChild(
        this.createLine(ruler.axis, ruler.position, true, ruler.id),
      );
    }

    if (this.mode === "horizontal") {
      fragment.appendChild(
        this.createLine("y", this.cursorY, false, "preview-h"),
      );
    } else if (this.mode === "vertical") {
      fragment.appendChild(
        this.createLine("x", this.cursorX, false, "preview-v"),
      );
    }

    this.linesHost.replaceChildren(fragment);
    this.root.classList.toggle("rulers--active", this.isActive());
  }

  private async applyChipPosition(): Promise<void> {
    if (!this.chip) return;

    const saved = await getRulerChipPosition();
    if (saved) {
      this.chipUsesCornerAnchor = false;
      this.chip.style.left = `${Math.round(saved.left)}px`;
      this.chip.style.top = `${Math.round(saved.top)}px`;
      this.chip.style.right = "auto";
      this.chip.style.bottom = "auto";
      return;
    }

    this.chipUsesCornerAnchor = true;
    this.applyDefaultChipCorner();
  }

  private setupChipDrag(chip: HTMLDivElement): void {
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;
    let dragging = false;

    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const left = Math.max(
        0,
        Math.min(
          window.innerWidth - chip.offsetWidth,
          originLeft + (event.clientX - startX),
        ),
      );
      const top = Math.max(
        0,
        Math.min(
          window.innerHeight - chip.offsetHeight,
          originTop + (event.clientY - startY),
        ),
      );
      chip.style.left = `${Math.round(left)}px`;
      chip.style.top = `${Math.round(top)}px`;
    };

    const onPointerUp = async (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      chip.releasePointerCapture(event.pointerId);
      chip.removeEventListener("pointermove", onPointerMove);
      chip.removeEventListener("pointerup", onPointerUp);
      const left = Math.round(parseFloat(chip.style.left) || 0);
      const top = Math.round(parseFloat(chip.style.top) || 0);
      await setRulerChipPosition({ left, top });
    };

    chip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      dragging = true;
      this.chipUsesCornerAnchor = false;
      startX = event.clientX;
      startY = event.clientY;
      const rect = chip.getBoundingClientRect();
      originLeft = rect.left;
      originTop = rect.top;
      chip.style.left = `${Math.round(originLeft)}px`;
      chip.style.top = `${Math.round(originTop)}px`;
      chip.style.right = "auto";
      chip.style.bottom = "auto";
      chip.setPointerCapture(event.pointerId);
      chip.addEventListener("pointermove", onPointerMove);
      chip.addEventListener("pointerup", onPointerUp);
    });
  }

  private createLine(
    axis: "x" | "y",
    position: number,
    pinned: boolean,
    id: string,
  ): HTMLButtonElement {
    const line = document.createElement("button");
    line.type = "button";
    line.className = `ruler ruler--${axis === "x" ? "v" : "h"}`;
    line.dataset.rulerId = id;
    if (pinned) line.classList.add("ruler--pinned");
    else line.classList.add("ruler--preview");

    if (axis === "x") {
      line.style.left = `${position}px`;
      line.title = pinned
        ? "Vertical ruler — drag to move · double-click to remove"
        : "Vertical preview";
    } else {
      line.style.top = `${position}px`;
      line.title = pinned
        ? "Horizontal ruler — drag to move · double-click to remove"
        : "Horizontal preview";
    }

    if (pinned) {
      this.setupPinnedRulerDrag(line, axis, id);
    }

    return line;
  }

  private setupPinnedRulerDrag(
    line: HTMLButtonElement,
    axis: "x" | "y",
    id: string,
  ): void {
    const dragThreshold = 3;
    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let dragging = false;

    const applyPosition = (position: number): void => {
      const rounded = Math.round(position);
      this.movePlaced(id, rounded);
      if (axis === "x") {
        line.style.left = `${rounded}px`;
      } else {
        line.style.top = `${rounded}px`;
      }
      this.updateChip();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (pointerId === null || event.pointerId !== pointerId) return;

      const delta = axis === "y" ? event.clientY - startY : event.clientX - startX;
      if (!dragging) {
        if (Math.abs(delta) < dragThreshold) return;
        dragging = true;
        line.classList.add("ruler--dragging");
      }

      applyPosition(axis === "y" ? event.clientY : event.clientX);
    };

    const endDrag = (event: PointerEvent) => {
      if (pointerId === null || event.pointerId !== pointerId) return;

      line.releasePointerCapture(event.pointerId);
      line.removeEventListener("pointermove", onPointerMove);
      line.removeEventListener("pointerup", endDrag);
      line.removeEventListener("pointercancel", endDrag);

      if (dragging) {
        this.renderLines();
        this.updateChip();
      }

      dragging = false;
      line.classList.remove("ruler--dragging");
      pointerId = null;
    };

    line.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();

      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      dragging = false;

      line.setPointerCapture(event.pointerId);
      line.addEventListener("pointermove", onPointerMove);
      line.addEventListener("pointerup", endDrag);
      line.addEventListener("pointercancel", endDrag);
    });

    line.addEventListener("dblclick", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.removePlaced(id);
    });
  }
}

export const RULER_STYLES = `
  .rulers {
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    pointer-events: none;
    overflow: visible;
  }

  .rulers--placing {
    pointer-events: none;
  }

  .rulers--active {
    pointer-events: none;
  }

  .rulers__lines {
    position: fixed;
    inset: 0;
    pointer-events: none;
  }

  .rulers__hint {
    position: fixed;
    top: 12px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 3;
    padding: 6px 12px;
    border-radius: 6px;
    background: rgba(20, 20, 20, 0.75);
    color: #f5f5f5;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 12px;
    pointer-events: none;
    white-space: nowrap;
  }

  .rulers__cursor-label {
    position: fixed;
    z-index: 5;
    padding: 4px 8px;
    border-radius: 6px;
    background: rgba(20, 20, 20, 0.88);
    color: #f5f5f5;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
    pointer-events: none;
    white-space: nowrap;
  }

  .rulers__chip {
    position: fixed;
    z-index: 4;
    padding: 6px 10px;
    border-radius: 8px;
    background: rgba(20, 20, 20, 0.82);
    color: #f5f5f5;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
    backdrop-filter: blur(6px);
    pointer-events: auto;
    cursor: grab;
    touch-action: none;
    user-select: none;
  }

  .rulers__chip:active {
    cursor: grabbing;
  }

  .rulers__chip-value {
    white-space: nowrap;
  }

  .ruler {
    position: fixed;
    margin: 0;
    padding: 0;
    border: none;
    pointer-events: auto;
    background: transparent;
    touch-action: none;
    user-select: none;
  }

  .ruler--preview {
    opacity: 0.7;
    pointer-events: none;
    cursor: default;
  }

  .ruler--pinned {
    opacity: 1;
    cursor: grab;
  }

  .ruler--dragging {
    cursor: grabbing;
  }

  .ruler--v {
    top: 0;
    bottom: 0;
    width: 9px;
    margin-left: -4px;
    background: linear-gradient(
      to right,
      transparent 3px,
      rgba(236, 72, 153, 0.85) 3px,
      rgba(236, 72, 153, 0.85) 4px,
      transparent 4px
    );
  }

  .ruler--v.ruler--preview {
    background: linear-gradient(
      to right,
      transparent 3px,
      rgba(236, 72, 153, 0.45) 3px,
      rgba(236, 72, 153, 0.45) 4px,
      transparent 4px
    );
  }

  .ruler--v.ruler--pinned {
    background: linear-gradient(
      to right,
      transparent 3px,
      rgba(250, 204, 21, 0.95) 3px,
      rgba(250, 204, 21, 0.95) 4px,
      transparent 4px
    );
  }

  .ruler--h {
    left: 0;
    right: 0;
    height: 9px;
    margin-top: -4px;
    background: linear-gradient(
      to bottom,
      transparent 3px,
      rgba(56, 189, 248, 0.85) 3px,
      rgba(56, 189, 248, 0.85) 4px,
      transparent 4px
    );
  }

  .ruler--h.ruler--preview {
    background: linear-gradient(
      to bottom,
      transparent 3px,
      rgba(56, 189, 248, 0.45) 3px,
      rgba(56, 189, 248, 0.45) 4px,
      transparent 4px
    );
  }

  .ruler--h.ruler--pinned {
    background: linear-gradient(
      to bottom,
      transparent 3px,
      rgba(250, 204, 21, 0.95) 3px,
      rgba(250, 204, 21, 0.95) 4px,
      transparent 4px
    );
  }
`;
