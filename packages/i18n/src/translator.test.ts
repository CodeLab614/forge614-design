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

		expect(getTranslator("es")("app.name")).toBe("forge614-design");
		expect(getTranslator("en")("app.name")).toBe("forge614-design");
	});

	it("caches one translator instance per locale", async () => {
		const { getTranslator } = await import("./translator");

		expect(getTranslator("es")).toBe(getTranslator("es"));
	});

	it("falls back to the Spanish message when English is missing a key", async () => {
		const { description: _description, ...englishWithoutDescription } =
			englishCatalog.app;
		setEnglishCatalog({
			...englishCatalog,
			app: englishWithoutDescription,
		});
		const { getTranslator } = await import("./translator");

		expect(getTranslator("en")("app.description")).toBe(
			"Temas, componentes animados con GSAP e iconos para web y React Native.",
		);
	});

	it("falls back to Spanish when the English ICU pattern is invalid", async () => {
		setEnglishCatalog({
			...englishCatalog,
			app: { ...englishCatalog.app, description: "{count" },
		});
		const { getTranslator } = await import("./translator");

		expect(getTranslator("en")("app.description")).toBe(
			"Temas, componentes animados con GSAP e iconos para web y React Native.",
		);
	});

	it("falls back to Spanish when English formatting fails", async () => {
		setEnglishCatalog({
			...englishCatalog,
			app: { ...englishCatalog.app, description: "Welcome {name}" },
		});
		const { getTranslator } = await import("./translator");

		expect(getTranslator("en")("app.description")).toBe(
			"Temas, componentes animados con GSAP e iconos para web y React Native.",
		);
	});

	it("formats ICU plural messages", async () => {
		setEnglishCatalog({
			...englishCatalog,
			app: {
				...englishCatalog.app,
				iconCount: "{count, plural, one {# icon} other {# icons}}",
			},
		});
		const { getTranslator } = await import("./translator");
		const translate = getTranslator("en") as (
			key: string,
			values?: { count: number },
		) => string;

		expect(translate("app.iconCount", { count: 1 })).toBe("1 icon");
		expect(translate("app.iconCount", { count: 3 })).toBe("3 icons");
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
