export type NodeBounds = {
  width: number;
  height: number;
  nodeName: string;
  nodeType: string;
};

export class FigmaApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "FigmaApiError";
    this.status = status;
  }
}

const FIGMA_API = "https://api.figma.com/v1";

/** PATs use X-Figma-Token; OAuth access tokens use Authorization: Bearer. */
export function getFigmaAuthHeaders(token: string): Record<string, string> {
  const trimmed = token.trim();
  if (trimmed.startsWith("figd_") || !trimmed.includes(".")) {
    return { "X-Figma-Token": trimmed };
  }
  return { Authorization: `Bearer ${trimmed}` };
}

async function readFigmaErrorMessage(response: Response): Promise<string | null> {
  try {
    const data = (await response.json()) as { message?: string; err?: string };
    return data.message ?? data.err ?? null;
  } catch {
    return null;
  }
}

async function figmaFetch(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(`${FIGMA_API}${path}`, {
    ...init,
    headers: {
      ...getFigmaAuthHeaders(token),
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 429) {
    throw new FigmaApiError(
      "Figma rate limit reached. Wait a minute and try again.",
      429,
    );
  }

  return response;
}

export async function validateFigmaToken(
  token: string,
): Promise<{ email: string; handle: string }> {
  const response = await figmaFetch("/me", token);
  if (!response.ok) {
    const detail = await readFigmaErrorMessage(response);
    let message = `Token validation failed (${response.status}).`;
    if (response.status === 401 || response.status === 403) {
      message =
        detail ??
        "Invalid or expired token. Generate a new personal access token in Figma → Settings → Security.";
    } else if (detail) {
      message = detail;
    }
    throw new FigmaApiError(message, response.status);
  }

  const data = (await response.json()) as {
    email?: string;
    handle?: string;
  };

  return {
    email: data.email ?? "unknown",
    handle: data.handle ?? "unknown",
  };
}

import { extractNodeBounds } from "./figma-node-bounds";

export async function getNodeBounds(
  fileKey: string,
  nodeId: string,
  token: string,
): Promise<NodeBounds> {
  const params = new URLSearchParams({
    ids: nodeId,
    geometry: "paths",
  });
  const response = await figmaFetch(
    `/files/${fileKey}/nodes?${params}`,
    token,
  );

  if (!response.ok) {
    throw new FigmaApiError(
      response.status === 404
        ? "File or node not found. Check link and file access."
        : `Failed to load node (${response.status}).`,
      response.status,
    );
  }

  const data = (await response.json()) as {
    nodes?: Record<string, { document?: Parameters<typeof extractNodeBounds>[0] } | null>;
  };

  const entry = data.nodes?.[nodeId];
  if (!entry?.document) {
    throw new FigmaApiError("Node not found in file.");
  }

  try {
    return extractNodeBounds(entry.document);
  } catch (error) {
    throw new FigmaApiError(
      error instanceof Error ? error.message : "Node has no measurable bounds.",
    );
  }
}

export type ImageExportOptions = {
  useAbsoluteBounds?: boolean;
  scale?: number;
};

export async function getNodeImageUrl(
  fileKey: string,
  nodeId: string,
  token: string,
  options: ImageExportOptions = {},
): Promise<string> {
  const scale = options.scale ?? 1;
  const params = new URLSearchParams({
    ids: nodeId,
    format: "png",
    scale: String(scale),
    contents_only: "false",
  });

  if (options.useAbsoluteBounds) {
    params.set("use_absolute_bounds", "true");
  }

  const response = await figmaFetch(
    `/images/${fileKey}?${params}`,
    token,
  );

  if (!response.ok) {
    throw new FigmaApiError(
      `Image export failed (${response.status}).`,
      response.status,
    );
  }

  const data = (await response.json()) as {
    images?: Record<string, string | null>;
    err?: string;
  };

  if (data.err) {
    throw new FigmaApiError(data.err);
  }

  const imageUrl = data.images?.[nodeId];
  if (!imageUrl) {
    throw new FigmaApiError(
      "Figma could not render this node. Try a frame or component with visible content.",
    );
  }

  return imageUrl;
}

export async function fetchImageBlob(imageUrl: string): Promise<Blob> {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new FigmaApiError(`Failed to download image (${response.status}).`);
  }
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) {
    throw new FigmaApiError("Downloaded asset is not an image.");
  }
  return blob;
}

export function shouldUseAbsoluteBounds(_nodeType: string): boolean {
  return true;
}
