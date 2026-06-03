import { describe, expect, it } from "vitest";
import { PORTAL_EXPORT_SCALE, resolveExportScale } from "./export-scale";

describe("resolveExportScale", () => {
  it("always exports at 2×", () => {
    expect(resolveExportScale()).toBe(2);
    expect(PORTAL_EXPORT_SCALE).toBe(2);
  });
});
