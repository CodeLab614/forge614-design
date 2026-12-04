import { beforeEach, describe, expect, it, vi } from "vitest";

const mockedEnglish = vi.hoisted(() => ({
	value: {} as Record<string, unknown>,
}));

vi.mock("../locales/en.json", () => ({ default: mockedEnglish.value }));

const englishCatalog = {
	app: {
		name: "forge614-design",
		description:
			"Themes, GSAP-animated components and icons for web and React Native.",
	},
	home: {
		title: "forge614-design",
		comingSoon: "The site is under construction.",
	},
	language: {
		toggle: "Change language",
		names: { es: "Español", en: "English" },
	},
	errors: { generic: "Something went wrong. Please try again." },
};

function setEnglishCatalog(value: Record<string, unknown>): void {
	for (const key of Object.keys(mockedEnglish.value)) {
		delete mockedEnglish.value[key];
	}
	Object.assign(mockedEnglish.value, structuredClone(value));
}

describe("getTranslator", () => {
	beforeEach(() => {
		setEnglishCatalog(englishCatalog);
		vi.resetModules();
	});

	it("translates catalog messages for Spanish and English", async () => {
		const { getTranslator } = await import("./translator");

		expect(getTranslator("es")("home.comingSoon")).toBe(
			"La web está en construcción.",
		);
		expect(getTranslator("en")("home.comingSoon")).toBe(
			"The site is under construction.",
		);
	});

	it("caches one translator instance per locale", async () => {
		const { getTranslator } = await import("./translator");

		expect(getTranslator("es")).toBe(getTranslator("es"));
	});

	it("falls back to the Spanish message when English is missing a key", async () => {
		const { home, ...englishWithoutComingSoon } = englishCatalog;
		setEnglishCatalog(englishWithoutComingSoon);
		const { getTranslator } = await import("./translator");

		expect(getTranslator("en")("home.comingSoon")).toBe(
			"La web está en construcción.",
		);
	});

	it("falls back to Spanish when the English ICU pattern is invalid", async () => {
		setEnglishCatalog({
			...englishCatalog,
			home: { ...englishCatalog.home, comingSoon: "{count" },
		});
		const { getTranslator } = await import("./translator");

		expect(getTranslator("en")("home.comingSoon")).toBe(
			"La web está en construcción.",
		);
	});

	it("falls back to Spanish when English formatting fails", async () => {
		setEnglishCatalog({
			...englishCatalog,
			home: { ...englishCatalog.home, comingSoon: "Welcome {name}" },
		});
		const { getTranslator } = await import("./translator");

		expect(getTranslator("en")("home.comingSoon")).toBe(
			"La web está en construcción.",
		);
	});

	it("formats ICU plural messages", async () => {
		setEnglishCatalog({
			...englishCatalog,
			home: {
				...englishCatalog.home,
				iconCount: "{count, plural, one {# icon} other {# icons}}",
			},
		});
		const { getTranslator } = await import("./translator");
		const translate = getTranslator("en") as (
			key: string,
			values?: { count: number },
		) => string;

		expect(translate("home.iconCount", { count: 1 })).toBe("1 icon");
		expect(translate("home.iconCount", { count: 3 })).toBe("3 icons");
	});
});

describe("locale helpers", () => {
	it("validates and normalizes supported locales", async () => {
		const { isLocale, normalizeLocale } = await import("./locale");

		expect(isLocale("es")).toBe(true);
		expect(isLocale("ES")).toBe(false);
		expect(isLocale("fr")).toBe(false);
		expect(normalizeLocale("en")).toBe("en");
		expect(normalizeLocale(42)).toBeUndefined();
	});
});
