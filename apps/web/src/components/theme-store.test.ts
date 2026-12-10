import { afterEach, describe, expect, it, vi } from "vitest";
import {
	getResolvedTheme,
	getTheme,
	setTheme,
	subscribeTheme,
} from "./theme-store";

describe("theme store", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("stores the selected preference and applies its class", () => {
		const values = new Map<string, string>();
		const classes = new Set<string>();
		vi.stubGlobal("window", {
			localStorage: {
				getItem: (key: string) => values.get(key) ?? null,
				setItem: (key: string, value: string) => values.set(key, value),
			},
			matchMedia: () => ({ matches: false }),
		});
		vi.stubGlobal("document", {
			documentElement: {
				classList: {
					toggle: (name: string, active: boolean) => {
						if (active) classes.add(name);
						else classes.delete(name);
					},
				},
			},
		});

		setTheme("dark");

		expect(values.get("theme")).toBe("dark");
		expect(classes.has("dark")).toBe(true);
	});

	it("resolves system preference from the operating system", () => {
		vi.stubGlobal("window", {
			localStorage: { getItem: () => "system" },
			matchMedia: () => ({ matches: true }),
		});

		expect(getResolvedTheme()).toBe("dark");
	});

	it("tracks system changes and synchronizes preferences from other tabs", () => {
		const values = new Map([["theme", "system"]]);
		const classes = new Set<string>();
		let systemDark = false;
		const windowListeners = new Map<string, (event: StorageEvent) => void>();
		let mediaListener: (() => void) | undefined;
		vi.stubGlobal("window", {
			localStorage: { getItem: (key: string) => values.get(key) ?? null },
			matchMedia: () => ({
				get matches() {
					return systemDark;
				},
				addEventListener: (_type: string, listener: () => void) => {
					mediaListener = listener;
				},
				removeEventListener: () => {},
			}),
			addEventListener: (
				type: string,
				listener: (event: StorageEvent) => void,
			) => {
				windowListeners.set(type, listener);
			},
			removeEventListener: () => {},
		});
		vi.stubGlobal("document", {
			documentElement: {
				classList: {
					toggle: (name: string, active: boolean) => {
						if (active) classes.add(name);
						else classes.delete(name);
					},
				},
			},
		});
		const listener = vi.fn();
		const unsubscribe = subscribeTheme(listener);

		systemDark = true;
		mediaListener?.();
		expect(getResolvedTheme()).toBe("dark");
		expect(classes.has("dark")).toBe(true);

		values.set("theme", "light");
		windowListeners.get("storage")?.({ key: "theme" } as StorageEvent);
		expect(getTheme()).toBe("light");
		expect(classes.has("dark")).toBe(false);
		expect(listener).toHaveBeenCalledTimes(2);
		unsubscribe();
	});

	it("uses the system preference when storage throws", () => {
		vi.stubGlobal("window", {
			localStorage: {
				getItem: () => {
					throw new Error("blocked");
				},
			},
			matchMedia: () => ({ matches: true }),
		});

		expect(getResolvedTheme()).toBe("dark");
	});

	it("keeps a selected preference in memory when storage cannot be written", () => {
		const classes = new Set<string>();
		vi.stubGlobal("window", {
			localStorage: {
				getItem: () => {
					throw new Error("blocked");
				},
				setItem: () => {
					throw new Error("blocked");
				},
			},
			matchMedia: () => ({ matches: false }),
		});
		vi.stubGlobal("document", {
			documentElement: {
				classList: {
					toggle: (name: string, active: boolean) => {
						if (active) classes.add(name);
						else classes.delete(name);
					},
				},
			},
		});

		setTheme("dark");

		expect(getResolvedTheme()).toBe("dark");
		expect(classes.has("dark")).toBe(true);
	});
});
