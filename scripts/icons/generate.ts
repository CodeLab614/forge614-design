import type {
	IconCatalogEntry,
	IconCategory,
} from "../../packages/icons/src/catalog.ts";
import { attributionComment, type IconAttribution } from "./attribution.ts";
import {
	componentName,
	GENERATED_BANNER,
	ICON_VARIANTS,
	ICONS_PACKAGE_DIR,
	type IconVariant,
	VARIANT_SLUGS,
} from "./contract.ts";
import type { NormalizedIcon } from "./normalize.ts";

export interface GeneratedIcon {
	readonly name: string;
	readonly slug: string;
	readonly variant: IconVariant;
	readonly icon: NormalizedIcon;
	readonly attribution: IconAttribution;
	readonly category: IconCategory;
}
export interface GeneratedArtifact {
	readonly path: string;
	readonly content: string;
}

const BINDINGS: Readonly<
	Record<IconVariant, { factory: string; type: string }>
> = {
	Fill: { factory: "createFillIcon", type: "FillIconSource" },
	Outline: { factory: "createOutlineIcon", type: "StrokedOutlineIconSource" },
	DuoTone: { factory: "createDuoToneIcon", type: "DuoToneIconSource" },
	DuoToneOutline: { factory: "createDuoToneIcon", type: "DuoToneIconSource" },
};

function variantSlug(icon: GeneratedIcon): string {
	return `${icon.slug}-${VARIANT_SLUGS[icon.variant]}`;
}
function sourceType(entry: GeneratedIcon): string {
	return entry.variant === "Outline" && !("strokeWidth" in entry.icon)
		? "ExpandedOutlineIconSource"
		: BINDINGS[entry.variant].type;
}
function sourceLiteral(icon: NormalizedIcon): string {
	if (icon.variant === "Fill")
		return JSON.stringify(
			{ geometry: icon.geometry, color: icon.color },
			null,
			2,
		);
	if (icon.variant === "Outline")
		return JSON.stringify(
			{
				geometry: icon.geometry,
				color: icon.color,
				...("strokeWidth" in icon ? { strokeWidth: icon.strokeWidth } : {}),
			},
			null,
			2,
		);
	return JSON.stringify(
		{
			geometry: icon.geometry,
			primaryColor: icon.primaryColor,
			secondaryColor: icon.secondaryColor,
		},
		null,
		2,
	);
}
function renderVariant(
	entry: GeneratedIcon,
	platform: "web" | "native",
): string {
	const component = componentName(entry.name, entry.variant);
	const type = sourceType(entry);
	const factory = BINDINGS[entry.variant].factory;
	const json = sourceLiteral(entry.icon);
	return `${GENERATED_BANNER}${attributionComment(entry.name, entry.attribution)}\nimport { ${factory} } from "../../${platform}/factory";\nimport type { ${type} } from "../../geometry";\nconst ${component}Source: ${type} = ${json};\nexport const ${component} = ${factory}("${component}", ${component}Source);\n`;
}
function binarySort(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

function renderCatalog(icons: readonly GeneratedIcon[]): string {
	const bySlug = new Map<string, GeneratedIcon[]>();
	for (const icon of icons) {
		const entries = bySlug.get(icon.slug) ?? [];
		entries.push(icon);
		bySlug.set(icon.slug, entries);
	}
	const catalog: IconCatalogEntry[] = [...bySlug.entries()]
		.sort(([a], [b]) => binarySort(a, b))
		.map(([slug, entries]) => {
			const first = entries[0];
			if (!first) throw new Error(`No generated icon for ${slug}`);
			const variants = ICON_VARIANTS.filter((variant) =>
				entries.some((entry) => entry.variant === variant),
			);
			return {
				slug,
				name: first.name,
				variants,
				category: first.category,
				attribution: {
					source: first.attribution.source,
					author: first.attribution.author,
					license: first.attribution.license,
					url: first.attribution.url,
					...(first.attribution.original === undefined
						? {}
						: { original: first.attribution.original }),
				},
			};
		});
	return `${GENERATED_BANNER}import type { IconCatalogEntry } from "../catalog";\nexport const ICON_CATALOG: readonly IconCatalogEntry[] = ${JSON.stringify(catalog, null, 2)};\n`;
}

export function generateArtifacts(
	icons: readonly GeneratedIcon[],
): GeneratedArtifact[] {
	const artifacts: GeneratedArtifact[] = [];
	const sorted = [...icons].sort((a, b) =>
		binarySort(variantSlug(a), variantSlug(b)),
	);
	for (const platform of ["web", "native"] as const) {
		const files: string[] = [];
		for (const icon of sorted) {
			const filename = `${variantSlug(icon)}.ts`;
			files.push(filename);
			artifacts.push({
				path: `${ICONS_PACKAGE_DIR}/src/generated/${platform}/${filename}`,
				content: renderVariant(icon, platform),
			});
		}
		const index = `${GENERATED_BANNER}${files.length === 0 ? "export {};\n" : files.map((file) => `export * from "./${file.slice(0, -3)}";\n`).join("")}`;
		artifacts.push({
			path: `${ICONS_PACKAGE_DIR}/src/generated/${platform}/index.ts`,
			content: index,
		});
	}
	artifacts.push({
		path: `${ICONS_PACKAGE_DIR}/src/generated/catalog.ts`,
		content: renderCatalog(sorted),
	});
	return artifacts;
}
