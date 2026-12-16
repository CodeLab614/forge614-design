import { locateClasses, splitVariants } from "../tailwind";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";

export function checkForbiddenUtilities(
	classes: { value: string; offset: number }[],
	file: string,
	context: CheckContext,
): FindingInput[] {
	if (isExcepted("forbidden-utilities", file, context)) return [];
	const findings: FindingInput[] = [];
	for (const occurrence of classes) {
		for (const { value: className, offset } of locateClasses(occurrence)) {
			const { variants } = splitVariants(className);
			const parsed = context.tailwindDesignSystem.parseCandidate(className);
			const roots = parsed.flatMap((candidate) => {
				if (
					typeof candidate !== "object" ||
					candidate === null ||
					!("root" in candidate)
				)
					return [];
				const root = (candidate as { root?: unknown }).root;
				return typeof root === "string" ? [root] : [];
			});
			const forbidden = context.manifest.rules.forbidUtilities.find((prefix) =>
				roots.some((root) => root === prefix || root.startsWith(`${prefix}-`)),
			);
			if (
				!forbidden ||
				isRemovalUtility(splitVariants(className).utility) ||
				variants.some((variant) =>
					context.manifest.rules.allowForbiddenUnder.includes(variant),
				)
			)
				continue;
			findings.push({
				rule: "forbidden-utilities",
				offset,
				message: `Utility "${className}" is forbidden by the ${context.manifest.title} theme.`,
				suggestion: separationSuggestion(context),
			});
		}
	}
	return findings;
}

export function isForbiddenUtility(
	className: string,
	context: CheckContext,
): boolean {
	const { utility, variants } = splitVariants(className);
	if (
		isRemovalUtility(utility) ||
		variants.some((variant) =>
			context.manifest.rules.allowForbiddenUnder.includes(variant),
		)
	)
		return false;
	return context.tailwindDesignSystem
		.parseCandidate(className)
		.some(
			(candidate) =>
				typeof candidate === "object" &&
				candidate !== null &&
				isForbiddenRoot(candidate, context),
		);
}

function isForbiddenRoot(candidate: object, context: CheckContext): boolean {
	if (!("root" in candidate)) return false;
	const root = (candidate as { root?: unknown }).root;
	return (
		typeof root === "string" &&
		context.manifest.rules.forbidUtilities.some(
			(prefix) => root === prefix || root.startsWith(`${prefix}-`),
		)
	);
}

function separationSuggestion(context: CheckContext): string {
	const guide = context.manifest.guide
		.trim()
		.split(/(?<=[.!?])\s+/)
		.find((sentence) =>
			/separat|contrast|spacing|space|surface/i.test(sentence),
		);
	const colors = Object.keys(context.manifest.tokens.color);
	const spacing = Object.keys(context.manifest.tokens.spacing);
	const surfaceTokens =
		context.manifest.separationTokens?.surfaces.filter(
			(token) => token in context.manifest.tokens.color,
		) ?? colors.slice(0, 2);
	const spacingTokens =
		context.manifest.separationTokens?.spacing.filter(
			(token) => token in context.manifest.tokens.spacing,
		) ?? spacing.slice(0, 2);
	const use = [
		surfaceTokens.length
			? surfaceTokens.map((token) => `bg-${token}`).join(" or ")
			: null,
		spacingTokens.length
			? `gap-${spacingTokens[0]} or p-${spacingTokens[1] ?? spacingTokens[0]}`
			: null,
	].filter((value): value is string => value !== null);
	return `${guide ? `${guide} ` : "Separate surfaces with background contrast and spacing. "}${use.length ? `Use ${use.join(" and ")}.` : "Use the theme's surface and spacing tokens."}`;
}

function isRemovalUtility(utility: string): boolean {
	return /^(?:border(?:-[xytrblse]{1,2})?-0|outline-(?:none|hidden)|shadow-none|ring-0|divide-none)$/.test(
		utility,
	);
}
