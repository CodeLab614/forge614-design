import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-svg", () => ({
	Circle: "circle",
	Defs: "defs",
	Ellipse: "ellipse",
	LinearGradient: "linearGradient",
	Line: "line",
	Path: "path",
	Polygon: "polygon",
	Polyline: "polyline",
	Rect: "rect",
	RadialGradient: "radialGradient",
	Stop: "stop",
	Svg: "svg",
}));

import type { ColorIconSource } from "../geometry";
import { createColorIcon } from "./factory";

const source: ColorIconSource = {
	geometry: {
		viewBox: "0 0 24 24",
		shapes: [
			{ tag: "path", d: "M0 0h1v1z", fill: { gradient: "g" }, opacity: 0.25 },
		],
		gradients: [
			{
				id: "g",
				type: "radial",
				units: "userSpaceOnUse",
				cx: "12",
				cy: "12",
				r: "10",
				stops: [
					{ offset: "0", color: "#ff0000" },
					{ offset: "1", color: "#0000ff", opacity: 0.5 },
				],
			},
		],
	},
};

describe("createColorIcon en React Native", () => {
	const descendants = (
		value: unknown,
	): ReactElement<Record<string, unknown>>[] => {
		if (Array.isArray(value)) return value.flatMap(descendants);
		if (!value || typeof value !== "object" || !("props" in value)) return [];
		const element = value as ReactElement<
			Record<string, unknown> & { children?: unknown }
		>;
		return [element, ...descendants(element.props.children)];
	};
	it("aplica opacidad fija a la forma", () => {
		const BrandColor = createColorIcon("BrandColor", source);
		const element = BrandColor({}) as ReactElement<{
			children: ReactElement<{ opacity?: number; children?: ReactElement[] }>[];
		}>;
		expect(element.props.children[0]?.type).toBe("defs");
		const children = descendants(element);
		const defsElement = children.find((child) => child.type === "defs");
		const defs = descendants(defsElement?.props.children);
		expect(defs[0]?.type).toBe("radialGradient");
		expect(
			descendants(defs[0]?.props.children).map((stop) => stop.type),
		).toEqual(["stop", "stop"]);
		const path = children.find((child) => child.type === "path");
		expect(path?.props.opacity).toBe(0.25);
		expect(path?.props.fill).toBe("url(#g)");
	});
});
