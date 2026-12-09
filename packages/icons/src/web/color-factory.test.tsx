import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { ColorIconSource } from "../geometry";
import { createColorIcon } from "./factory";

const source: ColorIconSource = {
	geometry: {
		viewBox: "0 0 24 24",
		shapes: [
			{
				tag: "rect",
				x: "0",
				y: "0",
				width: "12",
				height: "24",
				fill: "#ff0000",
			},
			{
				tag: "rect",
				x: "12",
				y: "0",
				width: "12",
				height: "24",
				fill: "#0000ff",
				opacity: 0.5,
			},
		],
	},
};

describe("createColorIcon en web", () => {
	it("renderiza los rellenos fijos y expone etiqueta y tamaño accesibles", () => {
		const BrandColor = createColorIcon("BrandColor", source);
		const element = BrandColor({
			size: 32,
			label: "Marca",
			className: "logo",
		}) as ReactElement<Record<string, unknown>>;
		expect(element.props).toMatchObject({
			viewBox: "0 0 24 24",
			width: 32,
			height: 32,
			role: "img",
			"aria-label": "Marca",
			className: "logo",
		});
		const children = element.props.children as ReactElement<
			Record<string, string>
		>[];
		expect(children.map((child) => child.props.fill)).toEqual([
			"#ff0000",
			"#0000ff",
		]);
		expect(children[1]?.props.opacity).toBe(0.5);
	});
});
