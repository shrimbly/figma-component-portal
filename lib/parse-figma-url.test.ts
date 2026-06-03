import { describe, expect, it } from "vitest";
import { FigmaUrlParseError, parseFigmaUrl } from "./parse-figma-url";

describe("parseFigmaUrl", () => {
  it("parses design URL with node-id", () => {
    const result = parseFigmaUrl(
      "https://www.figma.com/design/AbCdEf12/My-File?node-id=42-99",
    );
    expect(result.fileKey).toBe("AbCdEf12");
    expect(result.nodeId).toBe("42:99");
    expect(result.label).toBe("My File");
  });

  it("parses legacy file URL", () => {
    const result = parseFigmaUrl(
      "https://figma.com/file/xyz789/Slug?node-id=1-2",
    );
    expect(result.fileKey).toBe("xyz789");
    expect(result.nodeId).toBe("1:2");
  });

  it("decodes encoded node-id", () => {
    const result = parseFigmaUrl(
      "https://figma.com/design/abc/def?node-id=10%3A20",
    );
    expect(result.nodeId).toBe("10:20");
  });

  it("rejects missing node-id", () => {
    expect(() =>
      parseFigmaUrl("https://figma.com/design/abc/def"),
    ).toThrow(FigmaUrlParseError);
  });

  it("rejects non-figma hosts", () => {
    expect(() =>
      parseFigmaUrl("https://example.com/design/abc?node-id=1-2"),
    ).toThrow(FigmaUrlParseError);
  });
});
