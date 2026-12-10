import { useCallback, useEffect, useRef, useState } from 'react';
import type { CommandAck, PickMode, PickerEvent } from '../../lib/messages';
import { getActiveTab } from './useMessaging';

// Range picking has two clicks: "start" waits for the first, "end" waits for
// the second. Single picking is always "start".
export type PickPhase = 'start' | 'end';

// Drives the debugger-backed element picker (see background/picker.ts) from
// the side panel: starts a pick session on the active tab, listens for the
// (asynchronous, push-style) result, and cleans up if the caller unmounts
// mid-pick. `onPicked` receives the picked element's raw outerHTML (or the
// whole range's markup in range mode).
export function usePagePicker(onPicked: (html: string) => void) {
  const [picking, setPicking] = useState(false);
  const [mode, setMode] = useState<PickMode>('single');
  const [phase, setPhase] = useState<PickPhase>('start');
  const [startName, setStartName] = useState<string | null>(null);
  const [rangeWarning, setRangeWarning] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const pickingRef = useRef(false);

  useEffect(() => {
    pickingRef.current = picking;
  }, [picking]);

  const cancel = useCallback(() => {
    setPicking(false);
    setPhase('start');
    setStartName(null);
    setRangeWarning(null);
    void chrome.runtime.sendMessage({ type: 'picker/stop' });
  }, []);

  useEffect(() => {
    function handleMessage(message: PickerEvent) {
      if (!pickingRef.current) return;
      switch (message.type) {
        case 'picker/selected':
          onPicked(message.html);
          setPicking(false);
          setPhase('start');
          setStartName(null);
          setRangeWarning(null);
          break;
        case 'picker/range-anchored':
          setPhase('end');
          setStartName(message.startName);
          setRangeWarning(null);
          break;
        case 'picker/range-warning':
          setPhase('end');
          setStartName(message.startName);
          setRangeWarning(message.reason);
          break;
        case 'picker/cancelled':
          // Esc-triggered cancellations arrive with reason 'cancelled' and are
          // a quiet reset, not an error worth showing.
          if (message.reason !== 'cancelled') setPickError(message.reason);
          setPicking(false);
          setPhase('start');
          setStartName(null);
          setRangeWarning(null);
          break;
      }
    }
    chrome.runtime.onMessage.addListener(handleMessage);
    return () => chrome.runtime.onMessage.removeListener(handleMessage);
  }, [onPicked]);

  useEffect(() => {
    if (!picking) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') cancel();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [picking, cancel]);

  // Stop any in-flight session if the caller unmounts mid-pick.
  useEffect(() => {
    return () => {
      if (pickingRef.current) void chrome.runtime.sendMessage({ type: 'picker/stop' });
    };
  }, []);

  const start = useCallback(
    async (pickMode: PickMode): Promise<chrome.tabs.Tab | undefined> => {
      setPickError(null);
      setRangeWarning(null);
      setPhase('start');
      setStartName(null);
      const tab = await getActiveTab().catch((error: unknown) => {
        setPickError(error instanceof Error ? error.message : 'No active tab found.');
        return undefined;
      });
      if (!tab?.id) return undefined;
      if (!/^https?:\/\//.test(tab.url ?? '')) {
        setPickError("Can't pick elements on this kind of page. Open a regular web page and try again.");
        return undefined;
      }

      setMode(pickMode);
      setPicking(true);
      const response = (await chrome.runtime.sendMessage({
        type: 'picker/start',
        tabId: tab.id,
        mode: pickMode,
      })) as CommandAck;
      if (!response?.ok) {
        setPickError(response?.error ?? 'Failed to start picking.');
        setPicking(false);
        return undefined;
      }
      return tab;
    },
    [],
  );

  return {
    picking,
    mode,
    phase,
    startName,
    rangeWarning,
    pickError,
    start,
    cancel,
  };
}
