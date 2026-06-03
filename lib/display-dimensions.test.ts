import { describe, expect, it } from "vitest";
import { resolvePortalDisplayDimensions } from "./display-dimensions";
import type { PortalShowPayload } from "./messages";

const basePayload: PortalShowPayload = {
  imageBase64: "",
  mimeType: "image/png",
  width: 384,
  height: 200,
  label: "Card",
  nodeId: "1:2",
  fileKey: "abc",
  exportScale: 2,
};

describe("resolvePortalDisplayDimensions", () => {
  it("uses Figma design size when export matches", () => {
    expect(
      resolvePortalDisplayDimensions(basePayload, 768, 400),
    ).toEqual({
      width: 384,
      height: 200,
      exportMismatch: false,
    });
  });

  it("uses export logical size when bitmap does not match design", () => {
    expect(
      resolvePortalDisplayDimensions(basePayload, 740, 400),
    ).toEqual({
      width: 370,
      height: 200,
      exportMismatch: true,
    });
  });
});
