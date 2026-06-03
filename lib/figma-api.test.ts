import { describe, expect, it } from "vitest";
import { getFigmaAuthHeaders } from "./figma-api";

describe("getFigmaAuthHeaders", () => {
  it("uses X-Figma-Token for personal access tokens", () => {
    expect(getFigmaAuthHeaders("figd_abc123")).toEqual({
      "X-Figma-Token": "figd_abc123",
    });
  });

  it("uses X-Figma-Token for legacy PAT format without dots", () => {
    expect(getFigmaAuthHeaders("legacy-token-value")).toEqual({
      "X-Figma-Token": "legacy-token-value",
    });
  });

  it("uses Bearer for OAuth-style tokens", () => {
    expect(getFigmaAuthHeaders("eyJhbGciOiJIUzI1NiJ9.payload.sig")).toEqual({
      Authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
    });
  });
});
