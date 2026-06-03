# Figma Component Portal

Chrome extension that overlays a Figma frame or component on any web page at **1:1 CSS pixel size**, so you can compare your implementation against the design export in context.

Built with [WXT](https://wxt.dev/) and TypeScript (Manifest V3).

## Features

- **1:1 overlay** — exports at 2× from the Figma API and displays at logical design dimensions
- **Any page** — localhost, staging, or production; the portal floats above your app
- **Draggable portal** — move by dragging the panel; position is remembered per file + node
- **Opacity** — ghost the design over your UI
- **Manual rulers** — `Alt+R` to place horizontal/vertical guides; drag to reposition; double-click to remove
- **Distance readout** — live px from the cursor to the nearest rulers (chip + cursor label)
- **Refresh** — pull the latest export after you change the design in Figma

## Requirements

- Google Chrome (or Chromium)
- A [Figma personal access token](https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens) with **`file_content:read`**
- A Figma link that includes **`node-id`** (copy link from a selected frame or component)

Use **100% browser zoom** when comparing pixels.

## Install (development)

```bash
git clone https://github.com/shrimbly/figma-component-portal.git
cd figma-component-portal
npm install
npm run build
```

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select `.output/chrome-mv3`
4. Approve **access to all sites** when prompted (needed for `localhost` and your app URLs)

For day-to-day development:

```bash
npm run dev
```

Reload the extension after WXT rebuilds, then refresh the tab you are testing on.

## Configure

1. Open the extension **Options** page and save your Figma PAT
2. In Figma, select a frame or component → **Copy link**
3. On your app page, open the extension **popup** → paste the URL → **Open portal**

## Usage

| Action | How |
|--------|-----|
| Move portal | Drag the panel (not the image) |
| Nudge portal | Focus the portal, then arrow keys (`Shift` = 10px) |
| Opacity | Bottom slider |
| Refresh | ↻ in the portal toolbar or from the popup |
| Close | × or `Escape` |
| Place ruler | `Alt+R` → move cursor → click to pin |
| Toggle H / V preview | `Alt+R` again before clicking |
| Move ruler | Drag a pinned ruler |
| Remove ruler | Double-click a pinned ruler |
| Cancel placing | `Escape` |

The footer shows dimensions (Figma design size, export scale, and bitmap size). If the export does not match the design frame, the label calls that out.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | WXT dev server with HMR |
| `npm run build` | Production build to `.output/chrome-mv3` |
| `npm run zip` | Packaged `.zip` for the Chrome Web Store |
| `npm test` | Vitest unit tests |
| `npm run compile` | Typecheck |

## How it works

1. **Background** — parses the Figma URL, fetches node metadata (`geometry=paths` for design `size`), exports a PNG at 2× with `use_absolute_bounds`, and sends base64 image data to the tab
2. **Content script** — mounts a closed Shadow DOM host so page CSS cannot affect the overlay
3. **Portal** — sizes the image from Figma design dimensions and reconciles with the exported bitmap when needed

## Permissions

| Permission | Why |
|------------|-----|
| `storage` | PAT, portal position, ruler chip position |
| `scripting` / `activeTab` | Inject the content script when needed |
| `https://api.figma.com/*` | Figma REST API |
| `<all_urls>` | Run on localhost and arbitrary app origins |

## Limitations

- Raster PNG export only (not a live Figma canvas)
- Requires PAT access to the file
- Very large nodes may be downscaled by Figma (>32MP)
- Effects outside the node may still differ slightly from in-app rendering

## Manual QA

See [TESTING.md](./TESTING.md) for a checklist.

## License

MIT
