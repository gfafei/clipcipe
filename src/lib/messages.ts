// Discriminated-union message protocol between the side panel and the
// background service worker (see background/picker.ts).

// "single": one click clips one element.
// "range": two clicks clip every sibling element between them (inclusive)
// under their shared parent.
export type PickMode = 'single' | 'range';

// Starts an element-picking session on the given tab via the debugger
// protocol — the response only acknowledges the session started; the picked
// element's HTML arrives later as a separate push message
// (PickerSelectedMessage), since the user's click can come long after this
// call returns.
export interface PickerStartMessage {
  type: 'picker/start';
  tabId: number;
  mode: PickMode;
}

// Ends whichever picking session is currently active, if any. Safe to send
// even if no session is active (a no-op in that case).
export interface PickerStopMessage {
  type: 'picker/stop';
}

export type BackgroundRequest = PickerStartMessage | PickerStopMessage;

export interface CommandAck {
  ok: boolean;
  error?: string;
}

// Range-mode metadata attached to a successful selection, for panel feedback.
export interface PickedRange {
  count: number;
  parentTag: string;
}

// Background -> Panel (chrome.runtime.sendMessage, pushed whenever the
// active picking session ends, successfully or not). `html` is the picked
// element's outerHTML — or, in range mode, the concatenated markup of the
// whole selected range. The panel converts it to Markdown itself (via
// Turndown, which needs a real DOM the service worker doesn't have).
export interface PickerSelectedMessage {
  type: 'picker/selected';
  html: string;
  range?: PickedRange;
}

// Range mode only: the first click landed; the panel prompts for the end
// click. `startName` is the anchor element's tag name (lowercase), if known.
export interface PickerRangeAnchoredMessage {
  type: 'picker/range-anchored';
  startName: string | null;
}

// Range mode only: the second click wasn't a sibling of the anchor under the
// same parent, so that click became a new anchor instead.
export interface PickerRangeWarningMessage {
  type: 'picker/range-warning';
  reason: string;
  startName: string | null;
}

export interface PickerCancelledMessage {
  type: 'picker/cancelled';
  reason: string;
}

export type PickerEvent =
  | PickerSelectedMessage
  | PickerRangeAnchoredMessage
  | PickerRangeWarningMessage
  | PickerCancelledMessage;
