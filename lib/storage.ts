const TOKEN_KEY = "figmaPat";
const POSITION_PREFIX = "portalPosition:";

export async function getFigmaToken(): Promise<string | null> {
  const result = await chrome.storage.local.get(TOKEN_KEY);
  const token = result[TOKEN_KEY];
  return typeof token === "string" && token.length > 0 ? token : null;
}

export async function setFigmaToken(token: string): Promise<void> {
  await chrome.storage.local.set({ [TOKEN_KEY]: token });
}

export async function clearFigmaToken(): Promise<void> {
  await chrome.storage.local.remove(TOKEN_KEY);
}

export type PortalPosition = { left: number; top: number };

export async function getPortalPosition(
  fileKey: string,
  nodeId: string,
): Promise<PortalPosition | null> {
  const key = `${POSITION_PREFIX}${fileKey}:${nodeId}`;
  const result = await chrome.storage.local.get(key);
  const value = result[key];
  if (
    value &&
    typeof value === "object" &&
    "left" in value &&
    "top" in value &&
    typeof value.left === "number" &&
    typeof value.top === "number"
  ) {
    return { left: value.left, top: value.top };
  }
  return null;
}

export async function setPortalPosition(
  fileKey: string,
  nodeId: string,
  position: PortalPosition,
): Promise<void> {
  const key = `${POSITION_PREFIX}${fileKey}:${nodeId}`;
  await chrome.storage.local.set({ [key]: position });
}

const RULER_CHIP_POSITION_KEY = "rulerChipPosition";

export async function getRulerChipPosition(): Promise<PortalPosition | null> {
  const result = await chrome.storage.local.get(RULER_CHIP_POSITION_KEY);
  const value = result[RULER_CHIP_POSITION_KEY];
  if (
    value &&
    typeof value === "object" &&
    "left" in value &&
    "top" in value &&
    typeof value.left === "number" &&
    typeof value.top === "number"
  ) {
    return { left: value.left, top: value.top };
  }
  return null;
}

export async function setRulerChipPosition(
  position: PortalPosition,
): Promise<void> {
  await chrome.storage.local.set({ [RULER_CHIP_POSITION_KEY]: position });
}
