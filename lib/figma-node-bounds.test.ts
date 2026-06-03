import { describe, expect, it } from "vitest";
import {
  dimensionsFromExportPixels,
  extractNodeBounds,
} from "./figma-node-bounds";

describe("extractNodeBounds", () => {
  it("extracts rounded dimensions and metadata", () => {
    const result = extractNodeBounds({
      name: "Button",
      type: "COMPONENT",
      absoluteBoundingBox: { width: 120.4, height: 40.6 },
    });
    expect(result).toEqual({
      width: 120,
      height: 41,
      nodeName: "Button",
      nodeType: "COMPONENT",
    });
  });

  it("prefers design size over absoluteBoundingBox when geometry=paths", () => {
    const result = extractNodeBounds({
      name: "Card",
      type: "FRAME",
      size: { x: 384, y: 200 },
      absoluteBoundingBox: { width: 370.2, height: 198.1 },
    });
    expect(result.width).toBe(384);
    expect(result.height).toBe(200);
  });

  it("derives logical px from export bitmap", () => {
    expect(dimensionsFromExportPixels(768, 400, 2)).toEqual({
      width: 384,
      height: 200,
    });
  });

  it("rejects missing bounds", () => {
    expect(() => extractNodeBounds({ type: "FRAME" })).toThrow(
      "Node has no measurable bounds.",
    );
  });
});
