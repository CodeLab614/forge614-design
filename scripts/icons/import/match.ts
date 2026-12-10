import { normalizeIconName } from "../naming.ts";
import type { LogosIndex, SimpleIconsIndex } from "./sources.ts";

export interface BatchEntry {
	readonly name: string;
	readonly slug?: string;
	readonly simpleIcons: string | null;
	readonly logos: string | null;
	readonly needsName?: boolean;
	readonly reviewReason?: string;
}

function key(value: string): string {
	return value
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]/g, "");
}

function pascalName(value: string): string {
	const trimmed = value.trim();
	return trimmed
		.split(/[^A-Za-z0-9]+/)
		.filter(Boolean)
		.map((word) => (word[0]?.toUpperCase() ?? "") + word.slice(1))
		.join("");
}

function isVariantSuffix(name: string): boolean {
	return ["Fill", "Outline", "DuoTone", "DuoToneOutline", "Mono", "Color"]
		.sort((a, b) => b.length - a.length)
		.some((suffix) => name.toLowerCase().endsWith(suffix.toLowerCase()));
}

function aliases(icon: SimpleIconsIndex[number]): string[] {
	const collect = (value: unknown): string[] => {
		if (typeof value === "string") return [value];
		if (Array.isArray(value)) return value.flatMap(collect);
		if (typeof value !== "object" || value === null) return [];
		const title =
			"title" in value && typeof value.title === "string" ? [value.title] : [];
		return [...title, ...Object.values(value).flatMap(collect)];
	};
	return Object.values(icon.aliases ?? {}).flatMap(collect);
}

export function suggestBatch(
	query: readonly string[],
	si: SimpleIconsIndex,
	logos: LogosIndex,
): BatchEntry[] {
	return query.map((title) => {
		const lookup = key(title);
		const simple = si.find((icon) =>
			[icon.title, icon.slug, ...aliases(icon)].some(
				(item) => key(item) === lookup,
			),
		);
		const logoLookup = new Set([
			lookup,
			...(simple ? [key(simple.title), key(simple.slug)] : []),
		]);
		const logo = logos.find((item) =>
			[item.name, item.shortname].some((candidate) =>
				logoLookup.has(key(candidate)),
			),
		);
		const withoutDescription = title.replace(/\s*\([^)]*\)/g, "").trim();
		const startsWithDot = withoutDescription.startsWith(".");
		const nameSource = startsWithDot
			? withoutDescription.slice(1)
			: withoutDescription;
		const parsedName = pascalName(nameSource);
		const dotName = /^[A-Z]+$/.test(nameSource.trim())
			? parsedName[0]?.toUpperCase() + parsedName.slice(1).toLowerCase()
			: parsedName;
		const proposedName = startsWithDot ? `Dot${dotName}` : parsedName;
		const needsName =
			!/^[A-Za-z]/.test(proposedName) ||
			isVariantSuffix(proposedName) ||
			normalizeIconName(proposedName).kind === "error";
		const slug =
			logo?.shortname.replace(/-icon$/, "") ??
			simple?.slug.replace(/dotjs$/, "js") ??
			lookup;
		const validSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
		return {
			name: needsName ? "" : proposedName,
			slug,
			simpleIcons: simple?.slug ?? null,
			logos: logo?.shortname ?? null,
			...(needsName
				? { needsName: true, reviewReason: "nombre por revisar" }
				: {}),
			...(!validSlug ? { reviewReason: "slug por revisar" } : {}),
		};
	});
}

export function validateBatch(
	entries: readonly BatchEntry[],
	registered: readonly { readonly name: string; readonly slug: string }[],
): BatchEntry[] {
	const existingOwners = new Map(
		registered.map((icon) => [icon.slug, icon.name]),
	);
	const existingSlugs = new Map(
		registered.map((icon) => [icon.name, icon.slug]),
	);
	const batchOwners = new Map<string, string>();
	const batchSlugs = new Map<string, string>();
	return entries.map((entry) => {
		const {
			needsName: needsManualName,
			reviewReason: _reviewReason,
			...candidate
		} = entry;
		if (needsManualName && candidate.name.trim() === "")
			return {
				...candidate,
				needsName: true,
				reviewReason: "nombre por revisar",
			};
		const normalized = normalizeIconName(candidate.name);
		if (normalized.kind === "error")
			return { ...candidate, reviewReason: normalized.problem };
		const slug = candidate.slug ?? normalized.slug;
		if (slug === undefined)
			return {
				...candidate,
				reviewReason: `"${normalized.name}" lleva mayúsculas seguidas; indica --slug explícitamente`,
			};
		if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
			return {
				...candidate,
				reviewReason: `"${slug}" no es válido: se espera kebab-case en minúsculas`,
			};
		const existingOwner = existingOwners.get(slug);
		if (existingOwner && existingOwner !== normalized.name)
			return {
				...candidate,
				reviewReason: `slug ocupado por ${existingOwner}`,
			};
		const existingSlug = existingSlugs.get(normalized.name);
		if (existingSlug && existingSlug !== slug)
			return {
				...candidate,
				reviewReason: `el slug debe coincidir con el ya registrado: ${existingSlug}`,
			};
		const batchOwner = batchOwners.get(slug);
		if (batchOwner)
			return {
				...entry,
				reviewReason: `slug ocupado por ${batchOwner}`,
			};
		const batchSlug = batchSlugs.get(normalized.name);
		if (batchSlug && batchSlug !== slug)
			return {
				...entry,
				reviewReason: `el nombre ya aparece en la tanda con slug ${batchSlug}`,
			};
		batchOwners.set(slug, normalized.name);
		batchSlugs.set(normalized.name, slug);
		return candidate;
	});
}
