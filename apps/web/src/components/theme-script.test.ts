import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { THEME_SCRIPT } from "./theme-script";

function applyThemeScript({
	storedTheme,
	systemDark,
	storageThrows = false,
}: {
	storedTheme?: string | null;
	systemDark: boolean;
	storageThrows?: boolean;
}) {
	const classes = new Set<string>();
	const context = {
		document: {
			documentElement: {
				classList: {
					add: (name: string) => classes.add(name),
					remove: (name: string) => classes.delete(name),
				},
			},
		},
		localStorage: {
			getItem: () => {
				if (storageThrows) throw new Error("Storage unavailable");
				return storedTheme ?? null;
			},
		},
		window: { matchMedia: () => ({ matches: systemDark }) },
	};
	runInNewContext(THEME_SCRIPT, context);
	return classes.has("dark");
}

describe("theme head script", () => {
	it.each([
		{ storedTheme: "dark", systemDark: false, expected: true },
		{ storedTheme: "light", systemDark: true, expected: false },
		{ storedTheme: "system", systemDark: true, expected: true },
		{ storedTheme: "system", systemDark: false, expected: false },
		{ storedTheme: null, systemDark: true, expected: true },
		{ storedTheme: null, systemDark: false, expected: false },
		{
			storedTheme: null,
			systemDark: true,
			storageThrows: true,
			expected: true,
		},
	])("applies the expected dark class for $storedTheme", (input) => {
		expect(applyThemeScript(input)).toBe(input.expected);
	});
});
