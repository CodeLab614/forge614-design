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
	tokens: {
		color: { canvas: "#101010", foreground: "#ffffff" },
		radius: { control: "0.5rem" },
		spacing: { compact: "0.5rem" },
		font: { body: "Inter" },
		shadow: {},
		text: { body: "1rem" },
	},
	rules: {
		forbidUtilities: ["border", "shadow"],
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

	it("rejects a component without replaces array", () => {
		const manifest = structuredClone(lienzoManifest);
		const component = manifest.components[0];
		if (component === undefined) {
			throw new Error("Expected the fixture to contain a component.");
		}
		Reflect.deleteProperty(component, "replaces");

		expect(ThemeManifestSchema.safeParse(manifest).success).toBe(false);
	});

	it("assertSharedContracts throws when two themes disagree on button props", () => {
		const other = structuredClone(lienzoManifest);
		other.name = "lienzo-noche";
		const component = other.components[0];
		if (component === undefined) {
			throw new Error("Expected the fixture to contain a component.");
		}
		component.props.variant = { type: "number", required: false };

		expect(() => assertSharedContracts([lienzoManifest, other])).toThrow(
			/button.*lienzo.*lienzo-noche/,
		);
	});
});
