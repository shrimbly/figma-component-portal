# Manual test checklist

Load the extension from `.output/chrome-mv3` after `npm run build`.

## Setup

- [ ] Save a valid Figma PAT in Settings; validation shows your handle/email
- [ ] Invalid token shows a clear error

## Open portal

- [ ] Frame link with `node-id` opens overlay at correct width × height (footer label)
- [ ] Component link renders cropped to the node (`contents_only`)
- [ ] Text node renders without unwanted cropping (`use_absolute_bounds`)
- [ ] Missing `node-id` shows a helpful error in the popup
- [ ] Team/private file works when PAT has access
- [ ] File without access shows permission/not-found error

## Overlay behavior

- [ ] Portal drags from title bar only; position persists after reload
- [ ] Opacity slider affects image only
- [ ] Host page CSS does not restyle the portal (Shadow DOM)
- [ ] Page remains clickable outside the portal
- [ ] Close removes overlay and revokes blob (no duplicate hosts on reopen)

## Refresh

- [ ] Edit node in Figma → Refresh updates the image
- [ ] Refresh from popup and from portal toolbar (↻) both work

## Edge cases

- [ ] `chrome://` tab shows error instead of failing silently
- [ ] Browser zoom at 100% aligns overlay with implementation pixels
