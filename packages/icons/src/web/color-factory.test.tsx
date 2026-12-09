import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

const mockIds = vi.hoisted(() => ({ next: 0 }));
vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof import("react")>()),
	useId: () => `:r${mockIds.next++}:`,
}));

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
				fill: { gradient: "brand" },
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
		gradients: [
			{
				id: "brand",
				type: "linear",
				units: "objectBoundingBox",
				x1: "0",
				y1: "0",
				x2: "1",
				y2: "0",
				stops: [
					{ offset: "0", color: "#ff0000" },
					{ offset: "1", color: "#0000ff", opacity: 0.5 },
				],
			},
		],
	},
};

describe("createColorIcon en web", () => {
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
		const children = descendants(element).filter(
			(child) => child.props.fill !== undefined,
		);
		expect(children.map((child) => child.props.fill)).toEqual([
			expect.stringMatching(/^url\(#.+-brand\)$/),
			"#0000ff",
		]);
		expect(children[1]?.props.opacity).toBe(0.5);
	});

	it("asigna IDs distintos a cada instancia y enlaza cada forma con sus defs", () => {
		mockIds.next = 0;
		const BrandColor = createColorIcon("BrandColor", source);
		const first = BrandColor({}) as ReactElement<{ children: ReactElement[] }>;
		const second = BrandColor({}) as ReactElement<{ children: ReactElement[] }>;
		expect(mockIds.next).toBe(2);
		const ids = [first, second].map(
			(root) =>
				descendants(root).find((child) => child.type === "linearGradient")
					?.props.id,
		);
		expect(descendants(first).map((child) => child.type)).toContain(
			"linearGradient",
		);
		const fills = [first, second].map(
			(root) =>
				descendants(root).find(
					(child) =>
						typeof child.props.fill === "string" &&
						child.props.fill.startsWith("url("),
				)?.props.fill,
		);
		expect(ids).toHaveLength(2);
		expect(ids).toEqual([":r0:-brand", ":r1:-brand"]);
		expect(new Set(ids).size).toBe(2);
		expect(fills).toEqual(ids.map((gradientId) => `url(#${gradientId})`));
	});
});
