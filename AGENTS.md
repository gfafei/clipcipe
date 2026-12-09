# AGENTS.md

Chrome MV3 extension (React side panel + service worker) that clips a single
picked page element to Markdown. One feature, fully local (no backend, no
network, no storage): debugger-based element pick → HTML→Markdown preview →
copy to clipboard.

## Commands

```bash
npm run dev     # vite build --watch (rebuilds dist/, NOT a dev server / no HMR)
npm run build   # tsc -b && vite build — typecheck is part of build; no separate lint
npm test        # vitest run
npx vitest run test/turndownSetup.test.ts   # single test file
```

There is no lint/format config — don't invent commands. TypeScript is strict
with `noUnusedLocals`/`noUnusedParameters`; `npm run build` catches it.

## Reload loop (easy to get wrong)

`npm run dev` only rewrites `dist/`. After a rebuild: click reload on
`chrome://extensions`, and reopen the side panel (it does not hot-reload).

## Build wiring

- Vite has two fixed entries (`vite.config.ts`): `background.js` and
  `src/sidepanel/index.html`. `public/manifest.json` references the worker by
  exact filename — renaming an entry means updating the manifest.
- Load the **`dist/`** folder as an unpacked extension, never `src/`.

## Architecture facts that bite

- **Element picker uses `chrome.debugger`** (`background/picker.ts`,
  `Overlay.setInspectMode`), not a content-script overlay — there is **no
  content script and no host permission**. Chrome documents `debugger` as not
  needing host access; manifest permissions are just `debugger`, `tabs`,
  `sidePanel`. Attaching shows Chrome's debugging infobar; only one pick
  session at a time.
- Message protocol in `lib/messages.ts` is panel↔background only
  (`chrome.runtime.sendMessage`): `picker/start` / `picker/stop` requests;
  `picker/selected` / `picker/cancelled` are *pushed* after the request
  returns (the user's click comes later).
- All listeners in the service worker are registered synchronously at module
  top level (the worker can be evicted after ~30s idle).
- The panel converts picked HTML to Markdown itself (`lib/markdown`, Turndown +
  marked); the service worker has no DOM.
- UI is untested; only `lib/markdown/turndownSetup` has a unit test.
- `App.tsx` renders a single view (`QuickClipView`) — no router/state shell.
