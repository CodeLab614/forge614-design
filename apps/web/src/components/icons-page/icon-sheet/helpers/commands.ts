import type { AnyIconVariant } from "@forge614-design/icons";

export type PackageManager = "bun" | "pnpm" | "npm" | "yarn";
export type IconPlatform = "web" | "react-native";

const RUNNERS: Record<PackageManager, string> = {
	bun: "bunx --bun shadcn@latest add",
	pnpm: "pnpm dlx shadcn@latest add",
	npm: "npx shadcn@latest add",
	yarn: "yarn shadcn@latest add",
};

const VARIANT_SLUGS: Record<AnyIconVariant, string> = {
	Fill: "fill",
	Outline: "outline",
	DuoTone: "duo-tone",
	DuoToneOutline: "duo-tone-outline",
	Mono: "mono",
	Color: "color",
};

export function variantSlug(variant: AnyIconVariant): string {
	return VARIANT_SLUGS[variant];
}

export function registryItemName(
	platform: IconPlatform,
	slug: string,
	variant: AnyIconVariant,
): string {
	const namespace = platform === "web" ? "icon" : "icon-native";
	return `${namespace}/${slug}-${variantSlug(variant)}`;
}

export function installCommand(
	pm: PackageManager,
	platform: IconPlatform,
	slug: string,
	variant: AnyIconVariant,
): string {
	const packageName = `@forge614-design/${registryItemName(platform, slug, variant)}`;
	return `${RUNNERS[pm]} ${packageName}`;
}
