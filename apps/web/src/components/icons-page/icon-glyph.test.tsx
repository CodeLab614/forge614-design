import * as generatedIcons from "@forge614-design/icons";
import { ICON_CATALOG } from "@forge614-design/icons/catalog";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ICON_DATA } from "../../../../../packages/icons/src/generated/icon-data";
import type { ColorIconSource } from "../../../../../packages/icons/src/geometry";
import { IconGlyph } from "./icon-glyph";

describe("IconGlyph", () => {
	it("matches generated SVG components for every registered variant and color props", () => {
		for (const entry of ICON_CATALOG) {
			for (const variant of entry.variants) {
				const id = `${entry.slug}-${variant.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/^-/, "")}`;
				const source = ICON_DATA[id as keyof typeof ICON_DATA];
				const Generated = (
					generatedIcons as unknown as Record<
						string,
						React.ComponentType<Record<string, unknown>> | undefined
					>
				)[`${entry.name}${variant}`];
				expect(source, `${id} geometry`).toBeDefined();
				expect(Generated, `${entry.name}${variant} component`).toBeDefined();
				if (!source || !Generated) continue;

				for (const props of [
					{},
					{
						size: 32,
						label: "Accessible icon",
						className: "glyph-test",
						color: "#d12a87",
						secondaryColor: "#2a87d1",
					},
				]) {
					const expected = renderToStaticMarkup(<Generated {...props} />);
					const actual = renderToStaticMarkup(
						<IconGlyph source={source} variant={variant} {...props} />,
					);
					expect(actual, `${id} ${JSON.stringify(props)}`).toBe(expected);
				}
			}
		}
	});

	it("gives each instance unique, internally consistent gradient ids", () => {
		const source: ColorIconSource = {
			geometry: {
				viewBox: "0 0 24 24",
				gradients: [
					{
						id: "brand-gradient",
						type: "linear",
						units: "objectBoundingBox",
						stops: [
							{ offset: "0%", color: "#123456" },
							{ offset: "100%", color: "#abcdef" },
						],
					},
				],
				shapes: [
					{
						tag: "path",
						d: "M0 0h24v24H0z",
						fill: { gradient: "brand-gradient" },
					},
				],
			},
		};
		const markup = renderToStaticMarkup(
			<>
				<IconGlyph source={source} variant="Color" />
				<IconGlyph source={source} variant="Color" />
			</>,
		);
		const ids = [...markup.matchAll(/<linearGradient[^>]*id="([^"]+)"/g)].map(
			([, id]) => id,
		);
		const references = [...markup.matchAll(/fill="url\(#([^)]+)\)"/g)].map(
			([, id]) => id,
		);

		expect(ids).toHaveLength(2);
		expect(new Set(ids).size).toBe(2);
		expect(references).toEqual(ids);
	});
});
