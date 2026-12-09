// Requires the "tabs" permission (see manifest) — without it, `url` comes
// back redacted/undefined for tabs the extension has no host permission for
// yet, which is exactly the case this function needs to distinguish.
export async function getActiveTab(): Promise<chrome.tabs.Tab> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) throw new Error('No active tab found.');
  return tab;
}
