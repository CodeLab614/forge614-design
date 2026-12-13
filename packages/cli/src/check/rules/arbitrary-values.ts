import { locateClasses, splitVariants } from "../tailwind";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";

export function checkArbitraryValues(
	file: string,
	classes: { value: string; offset: number }[],
	context: CheckContext,
): FindingInput[] {
	if (isExcepted("arbitrary-values", file, context)) return [];
	const findings: FindingInput[] = [];
	for (const occurrence of classes) {
		for (const { value: className, offset } of locateClasses(occurrence)) {
			const { utility } = splitVariants(className);
			if (
				!/^[\w!/-]+-(?:\[[^\]]+\]|\([^()]+\))/.test(utility) &&
				!/^[\w!/-]+-[\w-]+\/\[[^\]]+\]$/.test(utility)
			)
				continue;
			const color =
				/^(?:bg|text|fill|stroke|from|to|via|decoration|accent|caret|placeholder)-\[(.+)\]/.exec(
					utility,
				)?.[1];
			const colorVariable =
				/^(bg|text|fill|stroke|from|to|via|decoration|accent|caret|placeholder)-\(--(?:color-)?([\w-]+)\)$/.exec(
					utility,
				);
			const colorTokens = Object.keys(context.manifest.tokens.color);
			const allTokens = Object.values(context.manifest.tokens).flatMap(
				(space) => Object.keys(space),
			);
			findings.push({
				rule: "arbitrary-values",
				offset,
				message: `Arbitrary utility "${className}" is outside the ${context.manifest.title} theme.`,
				suggestion: colorVariable
					? `Use ${colorVariable[1]}-${colorVariable[2]}.`
					: color
						? `Use a color token such as ${colorTokens.join(", ")}.`
						: `Use a named theme token such as ${allTokens.slice(0, 12).join(", ")}.`,
			});
		}
	}
	return findings;
}
