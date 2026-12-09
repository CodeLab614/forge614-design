import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-svg", () => ({
	Circle: "circle",
	Ellipse: "ellipse",
	Line: "line",
	Path: "path",
	Polygon: "polygon",
	Polyline: "polyline",
	Rect: "rect",
	Svg: "svg",
}));

import type { ColorIconSource } from "../geometry";
import { createColorIcon } from "./factory";

const source: ColorIconSource = {
	geometry: {
		viewBox: "0 0 24 24",
		shapes: [{ tag: "path", d: "M0 0h1v1z", fill: "#ff0000", opacity: 0.25 }],
	},
};

describe("createColorIcon en React Native", () => {
	it("aplica opacidad fija a la forma", () => {
		const BrandColor = createColorIcon("BrandColor", source);
		const element = BrandColor({}) as ReactElement<{
			children: ReactElement<{ opacity: number }>[];
		}>;
		expect(element.props.children[0]?.props.opacity).toBe(0.25);
	});
});
