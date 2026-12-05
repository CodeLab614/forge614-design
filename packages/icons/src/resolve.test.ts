import { describe, expect, it } from "vitest";

import type {
	DuoToneIconSource,
	FillIconSource,
	StrokedOutlineIconSource,
} from "./geometry";
import {
	resolveDuoToneIcon,
	resolveFillIcon,
	resolveOutlineIcon,
} from "./resolve";

const fillSource: FillIconSource = {
	color: "#111111",
	geometry: {
		viewBox: "0 0 24 24",
		shapes: [
			{
				tag: "path",
				d: "M0 0h24v24H0z",
				paint: { fill: "primary", stroke: "none" },
			},
		],
	},
};

const duoToneSource: DuoToneIconSource = {
	primaryColor: "#111111",
	secondaryColor: "#aaaaaa",
	geometry: {
		viewBox: "0 0 24 24",
		shapes: [
			{
				tag: "path",
				d: "M0 0h12v12H0z",
				paint: { fill: "primary", stroke: "none" },
			},
			{
				tag: "path",
				d: "M12 12h12v12H12z",
				paint: { fill: "secondary", stroke: "none" },
			},
		],
	},
};

const outlineSource: StrokedOutlineIconSource = {
	color: "#111111",
	strokeWidth: 2,
	geometry: {
		viewBox: "0 0 24 24",
		shapes: [
			{
				tag: "path",
				d: "M2 2h20v20H2z",
				paint: { fill: "none", stroke: "primary" },
			},
		],
	},
};

describe("icon resolvers", () => {
	it("uses platform defaults for fill color and SVG colors without defaults", () => {
		const webDefault = resolveFillIcon(
			fillSource,
			{},
			{ color: "currentColor" },
		);
		const svgDefault = resolveFillIcon(fillSource, {});

		expect(webDefault.shapes[0]?.paint.fill).toBe("currentColor");
		expect(svgDefault.shapes[0]?.paint.fill).toBe("#111111");
	});

	it("uses platform defaults for both DuoTone colors", () => {
		const webDefault = resolveDuoToneIcon(
			duoToneSource,
			{},
			{
				color: "currentColor",
				secondaryColor:
					"var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))",
			},
		);
		const svgDefault = resolveDuoToneIcon(duoToneSource, {});

		expect(webDefault.shapes.map((shape) => shape.paint.fill)).toEqual([
			"currentColor",
			"var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))",
		]);
		expect(svgDefault.shapes.map((shape) => shape.paint.fill)).toEqual([
			"#111111",
			"#aaaaaa",
		]);
	});

	it("lets explicit DuoTone colors override platform defaults and SVG colors", () => {
		const resolved = resolveDuoToneIcon(
			duoToneSource,
			{
				color: "#ff0000",
				secondaryColor: "#00ff00",
			},
			{
				color: "currentColor",
				secondaryColor:
					"var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))",
			},
		);

		expect(resolved.shapes.map((shape) => shape.paint.fill)).toEqual([
			"#ff0000",
			"#00ff00",
		]);
	});

	it("uses non-blank labels for accessible names", () => {
		expect(
			resolveFillIcon(fillSource, { label: "Usuarios" }).accessibility,
		).toEqual({
			kind: "labelled",
			label: "Usuarios",
		});
		expect(resolveFillIcon(fillSource, { label: "  " }).accessibility).toEqual({
			kind: "decorative",
		});
		expect(resolveFillIcon(fillSource, {}).accessibility).toEqual({
			kind: "decorative",
		});
	});

	it("uses the default size when size is zero", () => {
		expect(resolveFillIcon(fillSource, { size: 0 }).size).toBe(24);
	});

	it("uses the default size when size is NaN", () => {
		expect(resolveFillIcon(fillSource, { size: Number.NaN }).size).toBe(24);
	});

	it("uses an explicit color for Outline", () => {
		const resolved = resolveOutlineIcon(outlineSource, { color: "#ff0000" });

		expect(resolved.shapes[0]?.paint.stroke).toBe("#ff0000");
	});

	it("uses an explicit stroke width for stroked Outline", () => {
		const resolved = resolveOutlineIcon(outlineSource, { strokeWidth: 4 });

		expect(resolved.shapes[0]?.paint.strokeWidth).toBe(4);
	});
});
