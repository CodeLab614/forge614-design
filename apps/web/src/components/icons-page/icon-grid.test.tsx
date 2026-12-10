import { I18nProvider } from "@forge614-design/i18n/react";
import type { AnyIconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	createDuoToneIcon,
	createFillIcon,
	createOutlineIcon,
} from "../../../../../packages/icons/src/web/factory";
import { IconGrid } from "./icon-grid";
import { IconsStudio } from "./icons-studio";

const virtualizerOptions = vi.hoisted(
	() => [] as Array<Record<string, unknown>>,
);
const virtualizers = vi.hoisted(() => [] as unknown[]);

vi.mock("@tanstack/react-virtual", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@tanstack/react-virtual")>();
	return {
		...actual,
		useWindowVirtualizer: (options: Record<string, unknown>) => {
			virtualizerOptions.push(options);
			const virtualizer = actual.useWindowVirtualizer(options as never);
			virtualizers.push(virtualizer);
			return virtualizer;
		},
	};
});

const geometry = {
	viewBox: "0 0 24 24",
	shapes: [
		{
			tag: "circle",
			cx: "12",
			cy: "12",
			r: "9",
			paint: { fill: "primary", stroke: "none" },
		},
	],
} as const;
const FillIcon = createFillIcon("FillIcon", { geometry, color: "#000000" });
const OutlineIcon = createOutlineIcon("OutlineIcon", {
	geometry,
	color: "#000000",
	strokeWidth: 1.5,
});
const DuoToneIcon = createDuoToneIcon("DuoToneIcon", {
	geometry,
	primaryColor: "#000000",
	secondaryColor: "#aaaaaa",
});
const catalog = [
	{
		slug: "first",
		name: "First",
		variants: ["Fill", "Outline", "DuoTone"],
		attribution: {},
	},
	{ slug: "second", name: "Second", variants: ["Fill"], attribution: {} },
] as unknown as readonly IconCatalogEntry[];
const resolve = (name: string, variant: AnyIconVariant) => {
	if (name === "First")
		return { Fill: FillIcon, Outline: OutlineIcon, DuoTone: DuoToneIcon }[
			variant as "Fill" | "Outline" | "DuoTone"
		];
	if (name === "Second" && variant === "Fill") return FillIcon;
	return undefined;
};

afterEach(() => {
	vi.unstubAllGlobals();
});

function render() {
	return renderToStaticMarkup(
		<I18nProvider locale="es">
			<IconsStudio
				catalog={catalog}
				publishedItems={[]}
				resolveIcon={resolve}
			/>
		</I18nProvider>,
	);
}

describe("IconsStudio", () => {
	it("renders only tiles with the selected variant and one roving tab stop", () => {
		const html = render();
		expect(html).toContain('data-slug="first"');
		expect(html).toContain('role="list"');
		expect(html).not.toContain('role="grid"');
		expect(html).not.toContain('aria-disabled="true"');
		expect(html).not.toContain("Este icono no tiene esta variante.");
		expect(html).not.toContain('role="row"');
		expect(html).not.toContain('role="gridcell"');
		expect(
			(
				html.match(
					/<button(?=[^>]*data-tile-button)(?=[^>]*tabindex="0")[^>]*>/g,
				) ?? []
			).length,
		).toBe(1);
		expect((html.match(/data-tile-button=""/g) ?? []).length).toBe(1);
		expect(html).not.toContain('data-slug="second"');
		expect((html.match(/1 \/ 2/g) ?? []).length).toBe(2);
		expect(html).toContain("visibility:hidden");
	});

	it("shows the empty results state when no icon has the selected variant", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="es">
				<IconGrid
					catalog={catalog}
					query=""
					variant="DuoToneOutline"
					category="all"
					size={28}
					resolveIcon={resolve}
					onOpen={() => {}}
					onBeforeFilter={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain("Ningún icono tiene la variante DuoToneOutline.");
		expect(html).toContain('<ul role="list" hidden=""');
	});

	it("shows the translated no-results status for an unmatched query", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="es">
				<IconGrid
					catalog={catalog}
					query="x"
					variant="Outline"
					category="all"
					size={28}
					resolveIcon={resolve}
					onOpen={() => {}}
					onBeforeFilter={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain("No hay ningún icono que coincida con «x».");
		expect((html.match(/data-icon-tile=""/g) ?? []).length).toBe(0);
		expect(html).toContain('hidden=""');
	});
});

describe("IconGrid color variables", () => {
	function renderGrid(primary?: string, secondary?: string) {
		return renderToStaticMarkup(
			<I18nProvider locale="es">
				<IconGrid
					catalog={catalog.slice(0, 1)}
					query=""
					variant="DuoTone"
					category="all"
					size={28}
					primary={primary}
					secondary={secondary}
					resolveIcon={resolve}
					onOpen={() => {}}
					onBeforeFilter={() => {}}
				/>
			</I18nProvider>,
		);
	}

	it("sets custom properties on the grid only for chosen colors", () => {
		const html = renderGrid("#aabbcc", "#112233");
		expect(html).toContain(
			"visibility:hidden;--icon-primary:#aabbcc;--icon-secondary:#112233",
		);
		expect(html).toContain('style="color:var(--icon-primary, currentColor)"');
		expect(renderGrid()).not.toContain("--icon-primary:#");
		expect(renderGrid()).not.toContain("--icon-secondary:#");
	});
});

describe("IconGrid virtualization", () => {
	it("mounts only virtual rows and filters the full catalog", () => {
		const largeCatalog = Array.from({ length: 2000 }, (_, index) => ({
			slug: `sample-${index}`,
			name: `Sample ${index}`,
			variants: ["Outline", "Fill"],
			category: index % 2 === 0 ? "actions" : "brands",
			attribution: {},
		})) as unknown as readonly IconCatalogEntry[];
		const renderLarge = (query: string, category: "all" | "actions" = "all") =>
			renderToStaticMarkup(
				<I18nProvider locale="en">
					<IconGrid
						catalog={largeCatalog}
						query={query}
						variant="Outline"
						category={category}
						size={28}
						resolveIcon={() => undefined}
						onOpen={() => {}}
						onBeforeFilter={() => {}}
					/>
				</I18nProvider>,
			);
		const all = renderLarge("");
		const filtered = renderLarge("Sample 1998", "actions");

		expect((all.match(/data-icon-tile=""/g) ?? []).length).toBeLessThan(80);
		expect(all).toContain('data-index="0"');
		expect(all).toContain("2000 / 2000");
		expect(filtered).toContain("1 / 2000");
		expect((filtered.match(/data-icon-tile=""/g) ?? []).length).toBe(1);
	});

	it("matches the server before hydration and preserves a restored scroll offset", () => {
		const largeCatalog = Array.from({ length: 2000 }, (_, index) => ({
			slug: `sample-${index}`,
			name: `Sample ${index}`,
			variants: ["Outline"],
			attribution: {},
		})) as unknown as readonly IconCatalogEntry[];
		const renderLarge = () =>
			renderToStaticMarkup(
				<I18nProvider locale="en">
					<IconGrid
						catalog={largeCatalog}
						query=""
						variant="Outline"
						category="all"
						size={28}
						resolveIcon={() => undefined}
						onOpen={() => {}}
						onBeforeFilter={() => {}}
					/>
				</I18nProvider>,
			);
		const serverHtml = renderLarge();
		virtualizerOptions.length = 0;
		virtualizers.length = 0;
		vi.stubGlobal("window", { scrollY: 9000, scrollX: 0 });
		vi.stubGlobal("document", {});
		const clientHtml = renderLarge();

		const rowIndexes = (html: string) =>
			[...html.matchAll(/data-index="(\d+)"/g)].map(([, index]) => index);
		const listHeight = (html: string) =>
			html.match(/height:(\d+(?:\.\d+)?)px/)?.[1];
		expect(rowIndexes(clientHtml)).toEqual(rowIndexes(serverHtml));
		expect(listHeight(clientHtml)).toBe(listHeight(serverHtml));
		expect(virtualizerOptions.at(-1)).not.toHaveProperty("initialOffset");

		const virtualizer = virtualizers.at(-1) as {
			options: Record<string, unknown>;
			setOptions: (options: Record<string, unknown>) => void;
			_willUpdate: () => void;
		};
		const scrollTo = vi.fn();
		const restoredWindow = {
			scrollY: 9000,
			scrollX: 0,
			innerHeight: 900,
			document: {
				documentElement: {
					scrollHeight: 50_000,
					scrollWidth: 1280,
					clientHeight: 900,
					clientWidth: 1280,
				},
			},
		};
		Object.assign(restoredWindow, { window: restoredWindow });
		virtualizer.setOptions({
			...virtualizer.options,
			getScrollElement: () => restoredWindow,
			observeElementRect: () => () => {},
			observeElementOffset: () => () => {},
			scrollToFn: scrollTo,
		});
		virtualizer._willUpdate();
		expect(scrollTo.mock.calls.map(([offset]) => offset)).toEqual([9000]);
	});
});
