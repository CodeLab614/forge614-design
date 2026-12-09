import type { LogosIndex, SimpleIconsIndex } from "./sources.ts";

export interface BatchEntry {
	readonly name: string;
	readonly slug?: string;
	readonly simpleIcons: string | null;
	readonly logos: string | null;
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
		.map((word) => {
			const capitalized = (word[0]?.toUpperCase() ?? "") + word.slice(1);
			return capitalized.replace(
				/[A-Z]{2,}/g,
				(acronym) => acronym[0] + acronym.slice(1).toLowerCase(),
			);
		})
		.join("");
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
	return query.map((name) => {
		const lookup = key(name);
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
		return {
			name: pascalName(name),
			slug:
				logo?.shortname.replace(/-icon$/, "") ??
				simple?.slug.replace(/dot/g, "") ??
				lookup,
			simpleIcons: simple?.slug ?? null,
			logos: logo?.shortname ?? null,
		};
	});
}
