export type ParsedFigmaUrl = {
  fileKey: string;
  nodeId: string;
  label: string;
};

export class FigmaUrlParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FigmaUrlParseError";
  }
}

function decodeNodeId(raw: string): string {
  const decoded = decodeURIComponent(raw.trim());
  return decoded.replace(/-/g, ":");
}

export function parseFigmaUrl(input: string): ParsedFigmaUrl {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new FigmaUrlParseError("Invalid URL. Paste a full Figma design link.");
  }

  const host = url.hostname.replace(/^www\./, "");
  if (host !== "figma.com") {
    throw new FigmaUrlParseError("URL must be a figma.com design link.");
  }

  const designMatch = url.pathname.match(/^\/(design|file)\/([^/]+)/);
  if (!designMatch?.[2]) {
    throw new FigmaUrlParseError(
      "Could not find file key. Use a /design/ or /file/ link.",
    );
  }

  const nodeIdParam = url.searchParams.get("node-id");
  if (!nodeIdParam) {
    throw new FigmaUrlParseError(
      "Missing node-id. In Figma, select the frame or component and copy its link.",
    );
  }

  const fileKey = designMatch[2];
  const nodeId = decodeNodeId(nodeIdParam);
  const slug = url.pathname.split("/").slice(3).join("/") || "component";

  return {
    fileKey,
    nodeId,
    label: slug.replace(/-/g, " "),
  };
}
