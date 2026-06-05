import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "Figma Frame Portal",
    description:
      "Overlay a Figma component at 1:1 size on any page for pixel-perfect comparison.",
    action: {
      default_title: "Figma Frame Portal",
    },
    permissions: ["storage", "scripting", "activeTab"],
    // <all_urls> required for scripting.executeScript fallback (e.g. localhost dev servers)
    host_permissions: ["https://api.figma.com/*", "<all_urls>"],
  },
});
