export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "theme";
const listeners = new Set<() => void>();
let currentTheme: Theme = "system";
let hasInMemoryTheme = false;
let stopBrowserSubscriptions: (() => void) | undefined;

function isTheme(value: string | null): value is Theme {
	return value === "light" || value === "dark" || value === "system";
}

export function getTheme(): Theme {
	if (hasInMemoryTheme) return currentTheme;
	try {
		const stored = window.localStorage.getItem(STORAGE_KEY);
		currentTheme = isTheme(stored) ? stored : "system";
		return currentTheme;
	} catch {
		return hasInMemoryTheme ? currentTheme : "system";
	}
}

export function getSystemTheme(): ResolvedTheme {
	try {
		return window.matchMedia("(prefers-color-scheme: dark)").matches
			? "dark"
			: "light";
	} catch {
		return "light";
	}
}

export function getResolvedTheme(theme = getTheme()): ResolvedTheme {
	return theme === "system" ? getSystemTheme() : theme;
}

export function applyTheme(theme = getTheme()): void {
	if (typeof document === "undefined") return;
	document.documentElement.classList.toggle(
		"dark",
		getResolvedTheme(theme) === "dark",
	);
}

export function setTheme(theme: Theme): void {
	currentTheme = theme;
	try {
		window.localStorage.setItem(STORAGE_KEY, theme);
		hasInMemoryTheme = false;
	} catch {
		hasInMemoryTheme = true;
		// Keep the selected theme active when browser storage is unavailable.
	}
	applyTheme(theme);
	for (const listener of listeners) listener();
}

export function subscribeTheme(listener: () => void): () => void {
	listeners.add(listener);
	if (listeners.size === 1 && typeof window !== "undefined") {
		const media = window.matchMedia("(prefers-color-scheme: dark)");

		const onStorage = (event: StorageEvent) => {
			if (event.key !== STORAGE_KEY && event.key !== null) return;
			hasInMemoryTheme = false;
			currentTheme = getTheme();
			applyTheme();
			for (const subscriber of listeners) subscriber();
		};
		const onSystemChange = () => {
			if (getTheme() === "system") applyTheme("system");
			for (const subscriber of listeners) subscriber();
		};
		window.addEventListener("storage", onStorage);
		media.addEventListener("change", onSystemChange);
		stopBrowserSubscriptions = () => {
			window.removeEventListener("storage", onStorage);
			media.removeEventListener("change", onSystemChange);
		};
	}
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			stopBrowserSubscriptions?.();
			stopBrowserSubscriptions = undefined;
		}
	};
}

export function getServerTheme(): Theme {
	return "system";
}

export function getServerSystemTheme(): ResolvedTheme {
	return "light";
}
