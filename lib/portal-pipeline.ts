import {
  fetchImageBlob,
  getNodeBounds,
  getNodeImageUrl,
  shouldUseAbsoluteBounds,
  FigmaApiError,
} from "./figma-api";
import { resolveExportScale } from "./export-scale";
import { parseFigmaUrl, FigmaUrlParseError } from "./parse-figma-url";
import type { PortalShowPayload } from "./messages";
import { getFigmaToken } from "./storage";

export async function buildPortalPayload(
  url: string,
  token: string,
): Promise<PortalShowPayload> {
  let parsed;
  try {
    parsed = parseFigmaUrl(url);
  } catch (error) {
    if (error instanceof FigmaUrlParseError) {
      throw error;
    }
    throw new FigmaUrlParseError("Could not parse Figma URL.");
  }

  const bounds = await getNodeBounds(parsed.fileKey, parsed.nodeId, token);
  const exportScale = resolveExportScale();
  const imageUrl = await getNodeImageUrl(
    parsed.fileKey,
    parsed.nodeId,
    token,
    {
      useAbsoluteBounds: shouldUseAbsoluteBounds(bounds.nodeType),
      scale: exportScale,
    },
  );
  const blob = await fetchImageBlob(imageUrl);
  const imageBase64 = await blobToBase64(blob);

  const label = `${bounds.nodeName} (${parsed.label})`;

  return {
    imageBase64,
    mimeType: blob.type || "image/png",
    width: bounds.width,
    height: bounds.height,
    label,
    nodeId: parsed.nodeId,
    fileKey: parsed.fileKey,
    exportScale,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Failed to encode image."));
        return;
      }
      const base64 = result.split(",")[1];
      if (!base64) {
        reject(new Error("Failed to encode image."));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Failed to read image blob."));
    reader.readAsDataURL(blob);
  });
}

export async function resolveToken(): Promise<string> {
  const token = await getFigmaToken();
  if (!token) {
    throw new FigmaApiError(
      "No Figma token configured. Open extension options and add your personal access token.",
    );
  }
  return token;
}
