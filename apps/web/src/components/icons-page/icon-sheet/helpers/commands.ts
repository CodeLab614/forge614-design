import type { IconVariant } from "@forge614-design/icons";

export type PackageManager = "bun" | "pnpm" | "npm" | "yarn";
export type IconPlatform = "web" | "react-native";

const RUNNERS: Record<PackageManager, string> = {
	bun: "bunx --bun shadcn@latest add",
	pnpm: "pnpm dlx shadcn@latest add",
	npm: "npx shadcn@latest add",
	yarn: "yarn shadcn@latest add",
};

const VARIANT_SLUGS: Record<IconVariant, string> = {
	Fill: "fill",
	Outline: "outline",
	DuoTone: "duo-tone",
	DuoToneOutline: "duo-tone-outline",
};

export function variantSlug(variant: IconVariant): string {
	return VARIANT_SLUGS[variant];
}

export function installCommand(
	pm: PackageManager,
	platform: IconPlatform,
	slug: string,
	variant: IconVariant,
	includeWebPackage = false,
): string {
	const suffix = `${slug}-${variantSlug(variant)}`;
	const packageName =
		platform === "web"
			? `@forge614-design/icon/${suffix}`
			: `@forge614-design/icon-native/${suffix}`;
	const packages =
		platform === "react-native" && includeWebPackage
			? `@forge614-design/icon/${suffix} ${packageName}`
			: packageName;
	return `${RUNNERS[pm]} ${packages}`;
}
