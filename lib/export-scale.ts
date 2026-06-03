/** Figma image API max is 4; we always export at 2× and display at logical CSS px. */
export const PORTAL_EXPORT_SCALE = 2;

export function resolveExportScale(): number {
  return PORTAL_EXPORT_SCALE;
}
