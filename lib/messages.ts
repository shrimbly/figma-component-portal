export type PortalShowPayload = {
  imageBase64: string;
  mimeType: string;
  width: number;
  height: number;
  label: string;
  nodeId: string;
  fileKey: string;
  /** Figma export scale (always 2); CSS size stays at logical px. */
  exportScale: number;
};

export type PortalSession = {
  url: string;
  fileKey: string;
  nodeId: string;
  label: string;
  tabId: number;
};

export type BackgroundRequest =
  | { type: "portal:open"; url: string }
  | { type: "portal:refresh" }
  | { type: "portal:close" }
  | { type: "portal:get-session" }
  | { type: "portal:get-page-background" }
  | { type: "portal:open-options" }
  | { type: "figma:validate-token"; token: string }
  | { type: "figma:get-token" };

export type BackgroundResponse =
  | { ok: true; session?: PortalSession | null }
  | { ok: false; error: string }
  | { ok: true; email?: string; handle?: string }
  | { ok: true; color?: string };

export type ContentMessage =
  | { type: "portal:show"; payload: PortalShowPayload }
  | { type: "portal:hide" }
  | { type: "portal:request-refresh" }
  | { type: "portal:get-page-background" }
  | { type: "launcher:toggle" };

export type PopupState = {
  hasSession: boolean;
  hasToken: boolean;
  label?: string;
  error?: string;
};
