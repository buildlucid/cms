const storageKey = "lucid:tab-id";

/** Restores and removes the tab ID from session storage so reloads retain it while duplicated tabs receive distinct IDs. */
const restore = () => {
	try {
		const stored = sessionStorage.getItem(storageKey);
		sessionStorage.removeItem(storageKey);
		return stored;
	} catch {
		return null;
	}
};

/** Identifies this browser tab for document holds and agent screen calls, keeping the same ID through reloads. */
export const tabId = restore() ?? crypto.randomUUID();

window.addEventListener("pagehide", () => {
	try {
		sessionStorage.setItem(storageKey, tabId);
	} catch {}
});
window.addEventListener("pageshow", (event) => {
	if (event.persisted) restore();
});
