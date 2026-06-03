import type { PortalSession } from "./messages";

const SESSION_KEY = "portalSession";

export async function getPortalSession(): Promise<PortalSession | null> {
  const result = await chrome.storage.session.get(SESSION_KEY);
  const session = result[SESSION_KEY];
  if (!session || typeof session !== "object") return null;
  const s = session as PortalSession;
  if (
    typeof s.url === "string" &&
    typeof s.fileKey === "string" &&
    typeof s.nodeId === "string" &&
    typeof s.tabId === "number"
  ) {
    return s;
  }
  return null;
}

export async function setPortalSession(session: PortalSession): Promise<void> {
  await chrome.storage.session.set({ [SESSION_KEY]: session });
}

export async function clearPortalSession(): Promise<void> {
  await chrome.storage.session.remove(SESSION_KEY);
}
