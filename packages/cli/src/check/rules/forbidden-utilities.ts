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
				suggestion: `Use a theme component such as ${context.manifest.components
					.map(({ name }) => name)
					.slice(0, 3)
					.join(", ")}.`,
			});
		}
	}
	return findings;
}

function isRemovalUtility(utility: string): boolean {
	return /^(?:border(?:-[xytrblse]{1,2})?-0|outline-(?:none|hidden)|shadow-none|ring-0|divide-none)$/.test(
		utility,
	);
}
