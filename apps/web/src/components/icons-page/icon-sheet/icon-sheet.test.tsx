import { I18nProvider } from "@forge614-design/i18n/react";
import type { IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { nextVisibleSlug } from "../helpers/next-visible-slug";
import { tileVariant } from "../helpers/tile-variant";
import type { IconResolver } from "../icon-tile";
import { IconSheet } from "./icon-sheet";
import { SheetInstall } from "./sheet-install";
import { SheetUsage } from "./sheet-usage";
import { SheetVariants } from "./sheet-variants";

vi.mock("@base-ui/react/dialog", async () => {
	const React = await import("react");
	const Part = ({
		children,
		...props
	}: { children?: ReactNode } & Record<string, unknown>) =>
		React.createElement("div", props, children);
	return {
		Dialog: {
			Root: Part,
			Portal: Part,
			Backdrop: Part,
			Popup: Part,
			Title: Part,
			Close: Part,
		},
	};
});

function TestIcon({ size = 24 }: { readonly size?: number }) {
	return (
		<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
			<path fill="currentColor" d="M0 0h24v24z" />
		</svg>
	);
}

const entry: IconCatalogEntry = {
	slug: "users",
	name: "Users",
	variants: ["Fill", "Outline", "DuoTone"],
	category: "people",
	attribution: {
		source: "Example Icons",
		author: "Forge614",
		license: "CC-BY-4.0",
		url: "https://example.com/icons",
	},
};

const resolveIcon: IconResolver = () => TestIcon as never;
const brandEntry: IconCatalogEntry = {
	slug: "google",
	name: "Google",
	category: "brands",
	variants: ["Mono", "Color"],
	variantAttributions: {
		Color: {
			source: "gilbarbara/logos",
			author: "Gil Barbara",
			license: "CC0-1.0",
			url: "https://example.com/logos",
		},
	},
	attribution: {
		source: "Simple Icons",
		author: "Simple Icons",
		license: "CC0-1.0",
		url: "https://example.com/simple-icons",
	},
};

describe("IconSheet", () => {
	it("lists and selects the available brand variants", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetVariants
					entry={brandEntry}
					variant="Color"
					resolveIcon={resolveIcon}
					onChange={() => {}}
				/>
			</I18nProvider>,
		);
		const buttons =
			html.match(/<button\b[^>]*aria-pressed="(?:true|false)"[^>]*>/g) ?? [];
		expect(buttons).toHaveLength(2);
		expect(buttons[0]).toContain('aria-pressed="false"');
		expect(buttons[1]).toContain('aria-pressed="true"');
		expect(html).toContain("Variants");
	});

	it("lists brand variants and chooses Mono when the dock variant does not apply", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconSheet
					entry={brandEntry}
					variant="Outline"
					size={28}
					primary="#ff0000"
					secondary="#00ff00"
					open
					catalog={[brandEntry]}
					publishedItems={[]}
					resolveIcon={resolveIcon}
					dock={null}
					returnFocusTarget={null}
					onClose={() => {}}
					onPrev={() => {}}
					onNext={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain(">Mono</span>");
		expect(html).toContain(">Color</span>");
		expect(html).toContain("Variants");
		expect(html).toContain("icon/google-mono");
		expect(html).toContain("@/components/icons/google-mono");
	});

	it("opens a brand with reversed variant order in Mono", () => {
		const reversedBrand: IconCatalogEntry = {
			...brandEntry,
			variants: ["Color", "Mono"],
		};
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconSheet
					entry={reversedBrand}
					variant="DuoTone"
					size={28}
					open
					catalog={[reversedBrand]}
					publishedItems={[]}
					resolveIcon={resolveIcon}
					dock={null}
					returnFocusTarget={null}
					onClose={() => {}}
					onPrev={() => {}}
					onNext={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain("icon/google-mono");
		expect(html).not.toContain("icon/google-color");
	});

	it("keeps a valid variant while arrow navigation crosses brand entries", () => {
		const visible = [entry.slug, brandEntry.slug];
		const brandSlug = nextVisibleSlug(visible, entry.slug, 1);
		const brand = [entry, brandEntry].find(({ slug }) => slug === brandSlug);
		const drawingSlug = nextVisibleSlug(visible, brandEntry.slug, 1);
		const drawing = [entry, brandEntry].find(
			({ slug }) => slug === drawingSlug,
		);

		expect(brand && tileVariant(brand, "DuoTone")).toBe("Mono");
		expect(drawing && tileVariant(drawing, "DuoTone")).toBe("DuoTone");
		expect(drawing?.variants).toContain("DuoTone");
	});

	it("renders Color usage, install command, and its variant-specific source", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconSheet
					entry={brandEntry}
					variant={"Color" as IconVariant}
					size={28}
					primary="#ff0000"
					secondary="#00ff00"
					open
					catalog={[brandEntry]}
					publishedItems={["icon/google-color"]}
					resolveIcon={resolveIcon}
					dock={null}
					returnFocusTarget={null}
					onClose={() => {}}
					onPrev={() => {}}
					onNext={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain("icon/google-color");
		expect(html).toContain(
			"bunx --bun shadcn@latest add @forge614-design/icon/google-color",
		);
		expect(html).toContain("GoogleColor");
		expect(html).not.toContain("color=");
		expect(html).not.toContain("secondaryColor=");
		expect(html).toContain("Props:");
		expect(html).toContain("size");
		expect(html).toContain("label");
		expect(html).toContain("gilbarbara/logos");
		expect(html).not.toContain('fill="#ff0000"');
		expect(html).not.toContain('fill="#00ff00"');
	});

	it("renders the platform selector with accessible labels before publication", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetInstall slug="users" variant="Fill" publishedItems={[]} />
			</I18nProvider>,
		);
		const indicators =
			html.match(
				/<span aria-hidden="true" class="[^"]*bg-raised[^"]*rounded-\[8px\][^"]*"/g,
			) ?? [];
		const invisibleLabels =
			html.match(/<span aria-hidden="true" class="invisible[^"]*"/g) ?? [];
		const items = html.match(/<button\b[^>]*data-segmented-item[^>]*>/g) ?? [];

		expect(html.match(/data-slot="segmented"/g)).toHaveLength(1);
		expect(html).toContain('aria-label="Your platform"');
		expect(html).not.toContain('aria-label="Package manager"');
		expect(indicators).toHaveLength(1);
		expect(invisibleLabels).toHaveLength(2);
		expect(items).toHaveLength(2);
		expect(html).toContain("[&amp;_[data-segmented-item]]:rounded-[8px]");
		expect(items.slice(2).every((item) => item.includes("rounded-[8px]"))).toBe(
			true,
		);
		expect(html).not.toMatch(/rounded-(?:full|lg)/);
	});

	it("uses at most two columns on mobile for four existing variants", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetVariants
					entry={{ ...entry, variants: [...entry.variants, "DuoToneOutline"] }}
					variant="Fill"
					resolveIcon={resolveIcon}
					onChange={() => {}}
				/>
			</I18nProvider>,
		);
		const buttons = html.match(/<button\b[^>]*>/g) ?? [];
		expect(buttons).toHaveLength(4);
		expect(buttons.every((button) => !button.includes("disabled"))).toBe(true);
		expect(html).toContain("grid-cols-[repeat(var(--columns),minmax(0,1fr))]");
		expect(html).toContain(
			"max-[480px]:grid-cols-[repeat(var(--mobile-columns)",
		);
		expect(html).toContain("--columns:4;--mobile-columns:2");
		expect(html).not.toContain("grid-template-columns:");
	});

	it("does not create a zero-column grid for an icon without variants", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetVariants
					entry={{ ...entry, variants: [] }}
					variant="Fill"
					resolveIcon={resolveIcon}
					onChange={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).not.toContain("repeat(0,");
	});

	it("highlights complete string props without changing the JSX text", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetUsage
					name="Users"
					slug="users"
					variant="Fill"
					size={28}
					primary="#9a92ef"
				/>
			</I18nProvider>,
		);
		const code = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)?.[1];
		if (!code) throw new Error("Usage code block was not rendered");
		const decode = (value: string) =>
			value
				.replace(/<[^>]+>/g, "")
				.replaceAll("&lt;", "<")
				.replaceAll("&gt;", ">")
				.replaceAll("&quot;", '"');
		expect(decode(code)).toBe(
			'import { UsersFill } from "@/components/icons/users-fill";\n\n<UsersFill size={28} color="#9a92ef" label="Users" />',
		);
		const strings = [
			...code.matchAll(/<span class="text-code-str">([\s\S]*?)<\/span>/g),
		].map(([, value]) => decode(value ?? ""));
		expect(strings).toContain('"#9a92ef"');
		expect(strings).toContain('"Users"');
		expect(html).toContain("text-code-attr");
		expect(html).toContain("text-code-num");
	});

	it("gives each sheet variant the selected icon color and one active background", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetVariants
					entry={entry}
					variant="Fill"
					resolveIcon={resolveIcon}
					onChange={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain("var(--icon-primary, var(--fg))");
		expect(html).toContain(
			"bg-[color-mix(in_srgb,var(--indigo)_16%,var(--surface))]",
		);
	});

	it("renders the variant package, install command, usage import and license link", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconSheet
					entry={entry}
					variant="Fill"
					size={28}
					primary="#9a92ef"
					secondary="#5b8def"
					open
					catalog={[entry]}
					publishedItems={["icon/users-fill"]}
					resolveIcon={resolveIcon}
					dock={null}
					returnFocusTarget={null}
					onClose={() => {}}
					onPrev={() => {}}
					onNext={() => {}}
				/>
			</I18nProvider>,
		);
		expect(html).toContain(
			'style="--icon-primary:#9a92ef;--icon-secondary:#5b8def"',
		);
		expect(html).toContain("icon/users-fill");
		expect(html).toContain(
			"bunx --bun shadcn@latest add @forge614-design/icon/users-fill",
		);
		expect(html).toContain("@/components/icons/users-fill");
		expect(html).toContain(
			'href="https://creativecommons.org/licenses/by/4.0/"',
		);
	});

	it("constrains the sheet and its scroll area to one grid column", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconSheet
					entry={entry}
					variant="Fill"
					size={28}
					open
					catalog={[entry]}
					publishedItems={[]}
					resolveIcon={resolveIcon}
					dock={null}
					returnFocusTarget={null}
					onClose={() => {}}
					onPrev={() => {}}
					onNext={() => {}}
				/>
			</I18nProvider>,
		);
		const sheet = html.match(
			/<div\b(?=[^>]*aria-label="Icon details")[^>]*>/,
		)?.[0];
		const scrollArea = html.match(
			/<div\b(?=[^>]*data-sheet-body="")[^>]*>/,
		)?.[0];

		expect(sheet).toContain("grid-cols-[minmax(0,1fr)]");
		expect(scrollArea).toContain("grid-cols-[minmax(0,1fr)]");
	});
});
