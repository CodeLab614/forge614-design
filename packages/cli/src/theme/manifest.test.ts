import { describe, expect, it } from "vitest";
import {
	assertSharedContracts,
	type ThemeManifest,
	ThemeManifestSchema,
} from "./manifest";

const lienzoManifest: ThemeManifest = {
	name: "lienzo",
	version: "1.0.0",
	title: "Lienzo",
	description: "A minimal interface theme.",
	dependencies: {},
	tokens: {
		color: {
			canvas: { light: "#f6f6f6", dark: "#101010" },
			foreground: { light: "#232325", dark: "#ffffff" },
		},
		radius: { control: "0.5rem" },
		spacing: { compact: "0.5rem" },
		font: { body: "Inter" },
		shadow: {},
		text: { body: "1rem" },
	},
	rules: {
		forbidUtilities: ["border", "shadow"],
		allowForbiddenUnder: [],
		allowInlineStyleVars: true,
	},
	components: [
		{
			slug: "button",
			name: "Button",
			props: {
				variant: { type: "string", required: false },
				disabled: { type: "boolean", required: false },
			},
			variants: { variant: ["primary", "secondary"] },
			replaces: ["button"],
			intent: "Triggers an action.",
			files: ["components/button.tsx"],
			example: "<Button>Save</Button>",
		},
	],
	motion: {
		durations: [120, 240],
		curves: ["ease-out", "linear"],
		respectReducedMotion: true,
	},
	guide: "Use the theme components and tokens.",
};

describe("ThemeManifestSchema", () => {
	it("accepts the lienzo-shaped manifest", () => {
		expect(ThemeManifestSchema.parse(lienzoManifest)).toEqual(lienzoManifest);
	});

	it("accepts optional React peer requirements", () => {
		const manifest = {
			...lienzoManifest,
			peerDependencies: { react: ">=19" },
		};

		expect(ThemeManifestSchema.parse(manifest).peerDependencies).toEqual({
			react: ">=19",
		});
	});

	it("rejects a component without replaces array", () => {
		const manifest = structuredClone(lienzoManifest);
		const component = manifest.components[0];
		if (component === undefined) {
			throw new Error("Expected the fixture to contain a component.");
		}
		Reflect.deleteProperty(component, "replaces");

		expect(ThemeManifestSchema.safeParse(manifest).success).toBe(false);
	});

	it("defaults allowed forbidden utility variants to an empty array", () => {
		const manifest = structuredClone(lienzoManifest);
		Reflect.deleteProperty(manifest.rules, "allowForbiddenUnder");

		expect(
			ThemeManifestSchema.parse(manifest).rules.allowForbiddenUnder,
		).toEqual([]);
	});

	it("requires light and dark values for color tokens", () => {
		const manifest = structuredClone(lienzoManifest);
		(manifest.tokens.color as Record<string, unknown>).canvas = "#101010";

		expect(ThemeManifestSchema.safeParse(manifest).success).toBe(false);
	});

	it("assertSharedContracts throws when two themes disagree on button props", () => {
		const other = structuredClone(lienzoManifest);
		other.name = "lienzo-alt";
		const component = other.components[0];
		if (component === undefined) {
			throw new Error("Expected the fixture to contain a component.");
		}
		component.props.variant = { type: "number", required: false };

		expect(() => assertSharedContracts([lienzoManifest, other])).toThrow(
			/button.*lienzo.*lienzo-alt/,
		);
	});
});
