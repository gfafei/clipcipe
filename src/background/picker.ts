// Element picking, built on chrome.debugger + the Chrome DevTools Protocol
// instead of a hand-rolled content-script overlay — Overlay.setInspectMode
// with mode "searchForNode" is the exact hover-highlight/click picker DevTools
// itself uses, including piercing shadow DOM/iframes, which querySelectorAll
// from a content script cannot do. Trade-off: attaching shows Chrome's
// persistent "is debugging this browser" infobar, and only one debugger
// client (this or real DevTools) can attach to a tab at a time.
//
// Picking hands back the picked element's raw outerHTML rather than a CSS
// selector — a selector like `p` or `div.byline` matches many elements on the
// page, not specifically the one the user clicked, so it's useless for
// reliably re-extracting "that one thing" later. The panel converts the HTML
// to Markdown itself and clips it directly.
//
// Two modes:
// - "single": one click picks one element (the original behaviour).
// - "range": two clicks define start and end; the result is every sibling
//   element between them (inclusive) under their shared parent. The first
//   click only anchors, so the debugger session stays attached and inspect
//   mode stays on until the second click resolves or rejects the range.
import type { CommandAck, PickMode, PickerEvent } from '../lib/messages';

// At most one picking session runs at a time — starting a new one implicitly
// cancels whatever was running before.
interface ActiveSession {
  tabId: number;
  mode: PickMode;
  // Range mode only: the first click's element, while waiting for the second.
  anchorBackendNodeId: number | null;
  anchorName: string | null;
}

let active: ActiveSession | null = null;

async function disableInspectMode(tabId: number): Promise<void> {
  try {
    // Chrome's CDP implementation requires highlightConfig even for mode
    // "none" — omitting it fails with "highlight configuration parameter is
    // "missing", so an (unused) config is passed regardless of mode.
    await chrome.debugger.sendCommand({ tabId }, 'Overlay.setInspectMode', {
      mode: 'none',
      highlightConfig: {},
    });
  } catch {
    // tab may already be gone — nothing to clean up
  }
}

async function detach(tabId: number): Promise<void> {
  try {
    await chrome.debugger.detach({ tabId });
  } catch {
    // already detached
  }
}

export async function stopPicking(): Promise<void> {
  const session = active;
  if (session === null) return;
  active = null;
  await disableInspectMode(session.tabId);
  await detach(session.tabId);
}

export async function startPicking(tabId: number, mode: PickMode): Promise<CommandAck> {
  await stopPicking();

  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    await chrome.debugger.sendCommand({ tabId }, 'DOM.enable');
    await chrome.debugger.sendCommand({ tabId }, 'Runtime.enable');
    await chrome.debugger.sendCommand({ tabId }, 'Overlay.enable');
    await chrome.debugger.sendCommand({ tabId }, 'Overlay.setInspectMode', {
      mode: 'searchForNode',
      highlightConfig: {
        showInfo: true,
        contentColor: { r: 111, g: 168, b: 220, a: 0.35 },
        borderColor: { r: 66, g: 133, b: 244, a: 0.8 },
      },
    });
    active = { tabId, mode, anchorBackendNodeId: null, anchorName: null };
    return { ok: true };
  } catch (error) {
    await detach(tabId);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

interface GetOuterHtmlResult {
  outerHTML: string;
}

function notifyPanel(event: PickerEvent) {
  // No listener (side panel closed) just means this rejects — nothing to do about it.
  void chrome.runtime.sendMessage(event).catch(() => {});
}

async function handleSinglePick(tabId: number, backendNodeId: number): Promise<void> {
  try {
    const result = (await chrome.debugger.sendCommand({ tabId }, 'DOM.getOuterHTML', {
      backendNodeId,
    })) as unknown as GetOuterHtmlResult;
    await stopPicking();
    notifyPanel({ type: 'picker/selected', html: result.outerHTML });
  } catch (error) {
    await stopPicking();
    notifyPanel({
      type: 'picker/cancelled',
      reason: error instanceof Error ? error.message : 'Failed to read the picked element.',
    });
  }
}

// callFunctionOn response shapes we use — the @types/chrome debugger payload is
// a plain object, so the relevant fields are typed at the use sites.
interface RemoteObject {
  objectId?: string;
  value?: unknown;
}

interface ResolveNodeResult {
  object: RemoteObject;
}

interface DescribeNodeResult {
  node: { nodeName?: string };
}

// Range computation runs inside the page (element sibling walks are DOM work
// the CDP DOM domain can't do directly). Returning a structured result instead
// of an HTML string keeps it JSON-serialisable across the debugger boundary.
//   status 'ok'       -> start/end are sibling elements; html is the inclusive
//                        range markup, wrapped in the parent's tag when the
//                        children alone (li/tr/...) would lose list/table
//                        semantics during HTML -> Markdown conversion.
//   status 'not-siblings' -> different parents, end being no element, etc.
const rangeFunction = `function (startEl, endEl) {
  if (!(startEl instanceof Element) || !(endEl instanceof Element)) {
    return { status: 'not-siblings' };
  }
  if (startEl.parentElement !== endEl.parentElement || startEl.parentElement === null) {
    return { status: 'not-siblings' };
  }
  const parent = startEl.parentElement;
  const children = Array.prototype.filter.call(
    parent.children,
    function (el) { return el instanceof Element; },
  );
  const i = children.indexOf(startEl);
  const j = children.indexOf(endEl);
  const lo = Math.min(i, j);
  const hi = Math.max(i, j);
  const slice = children.slice(lo, hi + 1);
  const inner = slice.map(function (el) { return el.outerHTML; }).join('\\n');
  const tag = parent.tagName.toLowerCase();
  // Children that are only meaningful inside their parent: re-wrap so
  // Turndown produces a list/table/definition group instead of loose text.
  const wrappers = {
    ul: ['ul'], ol: ['ol'], menu: ['menu'],
    tbody: ['table', 'tbody'], thead: ['table', 'thead'], tfoot: ['table', 'tfoot'],
    tr: ['table', 'tbody', 'tr'],
    dl: ['dl'],
    select: ['select'],
  };
  const chain = wrappers[tag];
  let html = inner;
  if (chain) {
    html = chain.reduceRight(function (acc, t) {
      return '<' + t + '>' + acc + '</' + t + '>';
    }, inner);
  }
  return { status: 'ok', html: html, count: slice.length, parentTag: tag };
}`;

type RangeOutcome =
  | { status: 'ok'; html: string; count: number; parentTag: string }
  | { status: 'not-siblings' };

async function buildRange(
  tabId: number,
  startBackendNodeId: number,
  endBackendNodeId: number,
): Promise<RangeOutcome> {
  let startObjectId: string | null = null;
  let endObjectId: string | null = null;
  try {
    const startResolved = (await chrome.debugger.sendCommand({ tabId }, 'DOM.resolveNode', {
      backendNodeId: startBackendNodeId,
    })) as unknown as ResolveNodeResult;
    const endResolved = (await chrome.debugger.sendCommand({ tabId }, 'DOM.resolveNode', {
      backendNodeId: endBackendNodeId,
    })) as unknown as ResolveNodeResult;
    startObjectId = startResolved.object.objectId ?? null;
    endObjectId = endResolved.object.objectId ?? null;
    if (!startObjectId || !endObjectId) return { status: 'not-siblings' };

    const evaluated = (await chrome.debugger.sendCommand({ tabId }, 'Runtime.callFunctionOn', {
      functionDeclaration: rangeFunction,
      objectId: startObjectId,
      arguments: [{ objectId: startObjectId }, { objectId: endObjectId }],
      returnByValue: true,
    })) as unknown as { result?: { value?: RangeOutcome }; exceptionDetails?: unknown };

    if (evaluated.exceptionDetails || !evaluated.result?.value) {
      // Cross-process iframe boundaries can land the two nodes in different
      // execution contexts, which resolve/callFunctionOn can't bridge — treat
      // it the same as "not siblings": let the second click become a new anchor.
      return { status: 'not-siblings' };
    }
    return evaluated.result.value;
  } finally {
    if (startObjectId) {
      await chrome.debugger
        .sendCommand({ tabId }, 'Runtime.releaseObject', { objectId: startObjectId })
        .catch(() => {});
    }
    if (endObjectId) {
      await chrome.debugger
        .sendCommand({ tabId }, 'Runtime.releaseObject', { objectId: endObjectId })
        .catch(() => {});
    }
  }
}

async function describeName(tabId: number, backendNodeId: number): Promise<string | null> {
  try {
    const result = (await chrome.debugger.sendCommand({ tabId }, 'DOM.describeNode', {
      backendNodeId,
    })) as unknown as DescribeNodeResult;
    return result.node.nodeName?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

async function handleInspectNodeRequested(tabId: number, backendNodeId: number): Promise<void> {
  const session = active;
  if (session === null || session.tabId !== tabId) return;

  if (session.mode === 'single' || session.anchorBackendNodeId === null) {
    // Single mode finishes immediately. In range mode this is the first click:
    // anchor it and keep inspect mode alive for the second click. Set state
    // synchronously before any await so a fast second click can't race it.
    if (session.mode === 'single') {
      await handleSinglePick(tabId, backendNodeId);
      return;
    }
    session.anchorBackendNodeId = backendNodeId;
    session.anchorName = await describeName(tabId, backendNodeId);
    notifyPanel({
      type: 'picker/range-anchored',
      startName: session.anchorName,
    });
    return;
  }

  // Range mode, second click.
  let outcome: RangeOutcome;
  try {
    outcome = await buildRange(tabId, session.anchorBackendNodeId, backendNodeId);
  } catch {
    outcome = { status: 'not-siblings' };
  }
  if (outcome.status === 'ok') {
    await stopPicking();
    notifyPanel({
      type: 'picker/selected',
      html: outcome.html,
      range: { count: outcome.count, parentTag: outcome.parentTag },
    });
    return;
  }

  // Not the same parent (or unbridgeable contexts): rather than failing the
  // whole session, re-anchor on the element the user just clicked.
  session.anchorBackendNodeId = backendNodeId;
  session.anchorName = await describeName(tabId, backendNodeId);
  notifyPanel({
    type: 'picker/range-warning',
    reason: 'Those two elements are not sibling children of the same parent — the second click is now the new start. Pick the end element.',
    startName: session.anchorName,
  });
}

// Registered synchronously at module load — see the top-level-listener note
// in background/index.ts.
chrome.debugger.onEvent.addListener((source, method, params) => {
  if (source.tabId == null || active === null || source.tabId !== active.tabId) return;

  if (method === 'Overlay.inspectNodeRequested') {
    const { backendNodeId } = params as unknown as { backendNodeId: number };
    void handleInspectNodeRequested(source.tabId, backendNodeId);
    return;
  }

  // Esc while inspecting cancels the mode (Chrome stops inspect mode before
  // closing the debugger session). Finish quietly — the panel just resets.
  if (method === 'Overlay.inspectModeCanceled') {
    void stopPicking().then(() => {
      notifyPanel({ type: 'picker/cancelled', reason: 'cancelled' });
    });
  }
});

// Fires when the debugger session ends for a reason we didn't initiate
// ourselves — most commonly the user closing Chrome's "is debugging this
// browser" infobar, or the tab navigating/closing. Our own stopPicking()
// calls above already null out active before detaching, so this only ever
// matches an externally-triggered detach.
chrome.debugger.onDetach.addListener((source, reason) => {
  if (source.tabId == null || active === null || source.tabId !== active.tabId) return;
  active = null;
  notifyPanel({ type: 'picker/cancelled', reason });
});
