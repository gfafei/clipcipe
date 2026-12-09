# Clipcipe

A Chrome extension (Manifest V3) that clips a single element on any web page
to Markdown via a point-and-click element pick: pick an element, see its
rendered Markdown, copy it. Everything runs locally — there is no backend,
account, or network call.

## Setup

```
npm install
npm run build
```

Load the extension in Chrome:

1. Go to `chrome://extensions`, enable **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder.
3. Click the Clipcipe toolbar icon to open the side panel, then click
   **Pick element**.

## Development

```
npm run dev     # vite build --watch — rebuilds dist/ on every source change
npm test        # vitest
npm run build   # full production build (tsc -b && vite build)
```

`npm run dev` does **not** hot-reload the extension itself — after a rebuild,
click the reload icon for Clipcipe on `chrome://extensions`, and reopen the
side panel.

## Project layout

```
src/
├─ background/     service worker: side-panel behavior + the debugger picker
├─ sidepanel/      the React UI (single Quick clip view)
└─ lib/            messages + HTML↔Markdown helpers
```

## Notes

- The picker uses `chrome.debugger` + DevTools' `Overlay.setInspectMode`, so
  starting a pick shows Chrome's "is debugging this browser" infobar for the
  duration of the pick. Only one debugger client can attach to a tab at a time.
- The panel converts the picked element's HTML to Markdown itself (Turndown),
  since the service worker has no DOM.
- Permissions: `debugger` (the picker; it needs no host permission), `tabs`
  (read the active tab's URL), and `sidePanel`.
