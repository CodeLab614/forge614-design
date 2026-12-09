export const LOCALE_CHANGE_TIMEOUT_MS = 8000;

export function scheduleLocaleChangeTimeout(onTimeout: () => void): () => void {
	const timeout = setTimeout(onTimeout, LOCALE_CHANGE_TIMEOUT_MS);
	return () => clearTimeout(timeout);
}
