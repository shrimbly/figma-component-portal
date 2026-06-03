export type FigmaNodeDocument = {
  name?: string;
  type?: string;
  /** Design width/height from Figma (properties panel); requires geometry=paths. */
  size?: {
    x?: number;
    y?: number;
  };
  absoluteBoundingBox?: {
    width?: number;
    height?: number;
  };
};

export function extractNodeBounds(document: FigmaNodeDocument): {
  width: number;
  height: number;
  nodeName: string;
  nodeType: string;
} {
  const designWidth = document.size?.x;
  const designHeight = document.size?.y;
  const box = document.absoluteBoundingBox;
  const width = designWidth ?? box?.width;
  const height = designHeight ?? box?.height;

  if (
    typeof width !== "number" ||
    typeof height !== "number" ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error("Node has no measurable bounds.");
  }

  return {
    width: Math.round(width),
    height: Math.round(height),
    nodeName: document.name ?? "Component",
    nodeType: document.type ?? "NODE",
  };
}

/** Logical CSS px from a Figma export bitmap and its API scale factor. */
export function dimensionsFromExportPixels(
  naturalWidth: number,
  naturalHeight: number,
  exportScale: number,
): { width: number; height: number } {
  if (exportScale <= 0 || naturalWidth <= 0 || naturalHeight <= 0) {
    throw new Error("Invalid export dimensions.");
  }
  return {
    width: Math.round(naturalWidth / exportScale),
    height: Math.round(naturalHeight / exportScale),
  };
}
