import { I18nProvider } from "@forge614-design/i18n/react";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { IconResolver } from "../icon-tile";
import { IconSheet } from "./icon-sheet";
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
	attribution: {
		source: "Example Icons",
		author: "Forge614",
		license: "CC-BY-4.0",
		url: "https://example.com/icons",
	},
};

const resolveIcon: IconResolver = () => TestIcon as never;

describe("IconSheet", () => {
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
});
