import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { IconAttribution } from "./attribution.ts";
import { parseAttribution, serializeAttribution } from "./attribution.ts";
import {
	type IconCategory,
	parseIconMetadata,
	serializeIconMetadata,
} from "./category.ts";
import {
	ICON_VARIANTS,
	ICONS_SOURCE_DIR,
	type IconVariant,
	VARIANT_BY_SLUG,
	VARIANT_SLUGS,
} from "./contract.ts";
import { nameFromSlug } from "./naming.ts";

export interface RegistryProblem {
	readonly scope: string;
	readonly message: string;
}
export type RegisteredIconAttribution = IconAttribution;
export interface RegisteredAttribution {
	readonly name: string;
	readonly slug: string;
	readonly attribution: IconAttribution;
	readonly category: IconCategory;
}
export interface RegisteredIcon {
	readonly name: string;
	readonly slug: string;
	readonly variant: IconVariant;
	readonly sourcePath: string;
	readonly svg: string;
	readonly attribution: IconAttribution;
	readonly category: IconCategory;
}
export interface RegistryResult {
	readonly icons: readonly RegisteredIcon[];
	readonly attributions: readonly RegisteredAttribution[];
	readonly problems: readonly RegistryProblem[];
}

function sortedEntries(directory: string): string[] {
	return readdirSync(directory).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function discoverIcons(root = "."): RegistryResult {
	const base = join(root, ICONS_SOURCE_DIR);
	const icons: RegisteredIcon[] = [];
	const attributions: RegisteredAttribution[] = [];
	const problems: RegistryProblem[] = [];
	if (!existsSync(base)) return { icons, attributions, problems };
	for (const slug of sortedEntries(base)) {
		const directory = join(base, slug);
		if (!statSync(directory).isDirectory()) {
			problems.push({
				scope: `${ICONS_SOURCE_DIR}/${slug}`,
				message: "el registro solo admite directorios por icono",
			});
			continue;
		}
		const scope = `${ICONS_SOURCE_DIR}/${slug}`;
		const named = nameFromSlug(slug);
		if (named.kind === "error") {
			problems.push({ scope, message: named.problem });
			continue;
		}
		const files = sortedEntries(directory);
		const attributionPath = join(directory, "attribution.json");
		const metadataPath = join(directory, "meta.json");
		let category: IconCategory | undefined;
		if (!files.includes("meta.json")) {
			problems.push({
				scope: `${scope}/meta.json`,
				message: "falta la categoría del icono",
			});
		} else {
			const content = readFileSync(metadataPath, "utf8");
			const parsed = parseIconMetadata(content);
			if ("problem" in parsed)
				problems.push({
					scope: `${scope}/meta.json`,
					message: parsed.problem,
				});
			else if (content !== serializeIconMetadata(parsed.category))
				problems.push({
					scope: `${scope}/meta.json`,
					message:
						"los metadatos no están en forma canónica: vuelve a registrar o normalízalos",
				});
			else category = parsed.category;
		}
		let attribution: IconAttribution | undefined;
		if (!files.includes("attribution.json")) {
			problems.push({
				scope: `${scope}/attribution.json`,
				message: "falta la atribución del icono",
			});
		} else {
			const content = readFileSync(attributionPath, "utf8");
			const parsed = parseAttribution(content);
			if ("problem" in parsed)
				problems.push({
					scope: `${scope}/attribution.json`,
					message: parsed.problem,
				});
			else if (content !== serializeAttribution(parsed.attribution))
				problems.push({
					scope: `${scope}/attribution.json`,
					message:
						"la atribución no está en forma canónica: vuelve a registrarla o normalízala",
				});
			else {
				attribution = parsed.attribution;
				if (category !== undefined)
					attributions.push({ name: named.name, slug, attribution, category });
			}
		}
		const variants = files.filter(
			(file) => file !== "attribution.json" && file !== "meta.json",
		);
		for (const file of variants) {
			const variant = file.endsWith(".svg")
				? VARIANT_BY_SLUG.get(file.slice(0, -4))
				: undefined;
			if (variant === undefined) {
				problems.push({
					scope: `${scope}/${file}`,
					message: `archivo inesperado; variantes admitidas: ${Object.values(VARIANT_SLUGS).join(", ")}`,
				});
				continue;
			}
			if (attribution !== undefined && category !== undefined)
				icons.push({
					name: named.name,
					slug,
					variant,
					sourcePath: `${scope}/${file}`,
					svg: readFileSync(join(directory, file), "utf8"),
					attribution,
					category,
				});
		}
	}
	icons.sort((a, b) =>
		a.slug === b.slug
			? ICON_VARIANTS.indexOf(a.variant) - ICON_VARIANTS.indexOf(b.variant)
			: a.slug < b.slug
				? -1
				: 1,
	);
	return { icons, attributions, problems };
}
