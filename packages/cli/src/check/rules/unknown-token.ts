import { isProjectClass } from "../project-css";
import { locateClasses, splitVariants } from "../tailwind";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";
import { isForbiddenUtility } from "./forbidden-utilities";

type Namespace = keyof CheckContext["manifest"]["tokens"];

export function checkUnknownTokens(
	classes: { value: string; offset: number }[],
	file: string,
	context: CheckContext,
	projectClasses = context.projectClasses,
): FindingInput[] {
	if (isExcepted("unknown-token", file, context)) return [];
	const findings: FindingInput[] = [];
	for (const occurrence of classes) {
		for (const { value: className, offset } of locateClasses(occurrence)) {
			if (isForbiddenUtility(className, context)) continue;
			const { utility } = splitVariants(className);
			if (isProjectClass(utility, projectClasses)) continue;
			if (utility.startsWith("--")) continue;
			const candidate = utility
				.replace(/\/\[[^\]]+\]$/, "")
				.replace(/\[[^\]]+\]/g, "");
			let candidates: readonly unknown[];
			let generated: string | null | undefined;
			try {
				candidates = context.tailwindDesignSystem.parseCandidate(candidate);
				generated = context.tailwindDesignSystem.candidatesToCss([
					candidate,
				])[0];
			} catch {
				continue;
			}
			const hasKnownRoot = candidates.some((candidate) => {
				if (
					typeof candidate !== "object" ||
					candidate === null ||
					!("root" in candidate)
				)
					return false;
				const root = (candidate as { root?: unknown }).root;
				return (
					typeof root === "string" &&
					(context.tailwindDesignSystem.utilities.has(root, "functional") ||
						context.tailwindDesignSystem.utilities.has(root, "static"))
				);
			});
			if (!hasKnownRoot || (generated !== null && generated !== undefined))
				continue;
			const namespaces = namespacesForUtility(utility, context);
			const value = tokenValue(utility);
			const tokens = [
				...new Set(
					namespaces.flatMap((namespace) =>
						Object.keys(context.manifest.tokens[namespace]),
					),
				),
			];
			const closest = /^rounded(?:-|$)/.test(utility)
				? tokens.slice(0, 2)
				: closestTokens(value, tokens).slice(0, 2);
			const utilityBase = utility.split("/")[0] ?? utility;
			const utilityPrefix = utilityBase.slice(
				0,
				utilityBase.length - value.length,
			);
			findings.push({
				rule: "unknown-token",
				offset,
				message: `Tailwind recognizes "${className}", but it generates no CSS with the ${context.manifest.title} theme.`,
				suggestion: closest.length
					? `Use ${closest.map((token) => `${utilityPrefix}${token}`).join(" / ")}.`
					: `Use a token from the ${namespaces.join(" or ")} namespace.`,
			});
		}
	}
	return findings;
}

function namespacesForUtility(
	utility: string,
	context: CheckContext,
): Namespace[] {
	if (
		/^(?:bg|fill|stroke|from|to|via|decoration|accent|caret|placeholder)-/.test(
			utility,
		)
	)
		return ["color"];
	if (utility.startsWith("text-")) {
		const value = utility.slice(5).split("/")[0] ?? "";
		const colors = Object.keys(context.manifest.tokens.color);
		if (colors.includes(value) || /^(?:[a-z]+-)?\d{2,3}$/.test(value))
			return ["color"];
		return ["text"];
	}
	if (/^rounded(?:-|$)/.test(utility)) return ["radius"];
	if (
		/^(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|w|h|min-[wh]|max-[wh]|size)-/.test(
			utility,
		)
	)
		return ["spacing"];
	if (utility.startsWith("font-")) return ["font"];
	if (/^shadow(?:-|$)/.test(utility)) return ["shadow"];
	return ["color", "radius", "spacing", "font", "shadow", "text"];
}

function tokenValue(utility: string): string {
	const rounded = /^rounded-(?:t|r|b|l|s|e|tl|tr|bl|br|ss|se|es|ee)-(.+)$/.exec(
		utility,
	);
	if (rounded?.[1]) return rounded[1].split("/")[0] ?? rounded[1];
	const match = /^(?:[a-z]+(?:-[xy])?|min-[wh]|max-[wh])-/.exec(utility);
	const value = match
		? utility.slice(match[0].length)
		: utility.replace(/^[^-]+-/, "");
	return value.split("/")[0] ?? value;
}

function closestTokens(value: string, tokens: string[]): string[] {
	return tokens
		.map((token) => ({ token, distance: editDistance(value, token) }))
		.sort(
			(left, right) =>
				left.distance - right.distance || left.token.localeCompare(right.token),
		)
		.map(({ token }) => token);
}

function editDistance(left: string, right: string): number {
	const row = Array.from({ length: right.length + 1 }, (_, index) => index);
	for (let i = 1; i <= left.length; i++) {
		let previous = row[0];
		row[0] = i;
		for (let j = 1; j <= right.length; j++) {
			const old = row[j];
			row[j] = Math.min(
				(row[j] ?? 0) + 1,
				(row[j - 1] ?? 0) + 1,
				(previous ?? 0) + (left[i - 1] === right[j - 1] ? 0 : 1),
			);
			previous = old ?? 0;
		}
	}
	return row[right.length] ?? 0;
}
