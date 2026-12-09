import { I18nProvider } from "@forge614-design/i18n/react";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	createDuoToneIcon,
	createOutlineIcon,
} from "../../../../../packages/icons/src/web/factory";
import { IconSpecimen } from "./icon-specimen";

const catalog = [
	{
		slug: "users",
		name: "Users",
		variants: ["Outline", "DuoTone"],
		attribution: {},
	},
	{
		slug: "user",
		name: "User",
		variants: ["Outline", "DuoTone"],
		attribution: {},
	},
] as unknown as readonly IconCatalogEntry[];
const fillOnly = [
	{
		slug: "fill-only",
		name: "Fill only",
		variants: ["Fill"],
		attribution: {},
	},
] as unknown as readonly IconCatalogEntry[];
const iconGeometry = { viewBox: "0 0 24 24", shapes: [] } as const;
const Outline = createOutlineIcon("Outline", {
	geometry: iconGeometry,
	color: "#000000",
	strokeWidth: 1.5,
});
const DuoTone = createDuoToneIcon("DuoTone", {
	geometry: iconGeometry,
	primaryColor: "#000000",
	secondaryColor: "#aaaaaa",
});

const resolve = (name: string, variant: "Outline" | "DuoTone") =>
	name === "Users" ? (variant === "Outline" ? Outline : DuoTone) : undefined;

describe("IconSpecimen", () => {
	it("walks the full specimen catalog independently of the dock variant", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="es">
				<IconSpecimen
					catalog={[...catalog, ...fillOnly]}
					resolveIcon={resolve as never}
					onOpen={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain("Users");
		expect(html).toContain("1 / 2");
		expect(html).not.toContain("Fill only");
	});

	it("includes the visible icon name in the open label and renders the first counter", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="es">
				<IconSpecimen
					catalog={catalog}
					resolveIcon={resolve as never}
					primary="#123456"
					secondary="#abcdef"
					onOpen={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain('aria-label="Abrir la ficha de Users"');
		expect(html).toContain("1 / 2");
		expect(html).toContain(
			'aria-hidden="true" class="text-dim font-mono text-[12px]"',
		);
		expect(html).toContain("Users");
		expect(html).toContain("--icon-primary:#123456");
		expect(html).toContain("--icon-secondary:#abcdef");
	});
});
