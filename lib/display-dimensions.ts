import { dimensionsFromExportPixels } from "./figma-node-bounds";
import type { PortalShowPayload } from "./messages";

export type PortalDisplayDimensions = {
  width: number;
  height: number;
  /** True when export bitmap logical size differs from Figma design size. */
  exportMismatch: boolean;
};

export function resolvePortalDisplayDimensions(
  payload: PortalShowPayload,
  naturalWidth: number,
  naturalHeight: number,
): PortalDisplayDimensions {
  const fromExport = dimensionsFromExportPixels(
    naturalWidth,
    naturalHeight,
    payload.exportScale,
  );

  const exportMismatch =
    fromExport.width !== payload.width || fromExport.height !== payload.height;

  if (exportMismatch) {
    return { ...fromExport, exportMismatch: true };
  }

  return {
    width: payload.width,
    height: payload.height,
    exportMismatch: false,
  };
}
