import { normalizeIconName } from "../naming.ts";
import { applyRegistration, planRegistration } from "../register.ts";
import { discoverIcons } from "../registry.ts";
import type { PreparedBrand } from "./prepare.ts";

export interface ApplyBatchResult {
	readonly registered: readonly string[];
	readonly skipped: readonly string[];
	readonly problems: readonly string[];
}

export function applyBatch(
	brands: readonly PreparedBrand[],
	root = ".",
): ApplyBatchResult {
	const registered: string[] = [];
	const skipped: string[] = [];
	const problems: string[] = [];
	for (const brand of brands) {
		if (brand.needsName || brand.reviewReason) continue;
		for (const [status, variant] of [
			[brand.mono, "Mono"],
			[brand.color, "Color"],
		] as const) {
			if (status.status !== "ok") continue;
			const current = discoverIcons(root);
			if (current.problems.length) {
				problems.push(
					...current.problems.map(
						({ scope, message }) => `${scope}: ${message}`,
					),
				);
				return { registered, skipped, problems };
			}
			const normalizedName = normalizeIconName(brand.name);
			if (normalizedName.kind === "error") {
				problems.push(normalizedName.problem);
				return { registered, skipped, problems };
			}
			const slug = brand.slug ?? normalizedName.slug;
			if (slug === undefined) {
				problems.push(
					`"${normalizedName.name}" lleva mayúsculas seguidas; la entrada de importación requiere un slug explícito`,
				);
				continue;
			}
			const present = current.icons.some(
				(icon) => icon.slug === slug && icon.variant === variant,
			);
			if (present) {
				skipped.push(`${brand.name}${variant}`);
				continue;
			}
			const plan = planRegistration(
				{
					name: brand.name,
					slug,
					variant,
					svg: status.svg,
					attribution: status.attribution,
					category: "brands",
				},
				root,
			);
			if (plan.kind === "error") {
				problems.push(
					...plan.problems.map(({ scope, message }) => `${scope}: ${message}`),
				);
				return { registered, skipped, problems };
			}
			const result = applyRegistration(plan.plan, root);
			if (result.kind === "error") {
				problems.push(
					...result.problems.map(
						({ scope, message }) => `${scope}: ${message}`,
					),
				);
				return { registered, skipped, problems };
			}
			registered.push(`${brand.name}${variant}`);
		}
	}
	return { registered, skipped, problems };
}
