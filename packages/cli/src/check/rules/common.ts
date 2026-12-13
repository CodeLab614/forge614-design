import * as pathModule from "node:path";
import { locationAt } from "../tailwind";
import type { CheckContext, RuleId, Violation } from "../types";

export type FindingInput = {
	rule: RuleId;
	offset: number;
	message: string;
	suggestion: string;
};

export function toViolation(
	file: string,
	source: string,
	finding: FindingInput,
): Violation {
	const location = locationAt(source, finding.offset);
	return { ...finding, file, ...location };
}

export function isExcepted(
	rule: RuleId,
	file: string,
	context: CheckContext,
): boolean {
	const normalized = file.replaceAll("\\", "/");
	return context.exceptions.some((exception) => {
		if (exception.rule !== rule) return false;
		return matchesGlob(normalized, exception.path.replaceAll("\\", "/"));
	});
}

function matchesGlob(value: string, pattern: string): boolean {
	return pathModule.matchesGlob
		? pathModule.matchesGlob(value, pattern)
		: fallbackGlob(value, pattern);
}

function fallbackGlob(value: string, pattern: string): boolean {
	const escaped = pattern
		.replace(/[.+^${}()|[\]\\]/g, "\\$&")
		.replace(/\*\*/g, "FORGE614_DOUBLESTAR")
		.replace(/\*/g, "[^/]*")
		.replace(/FORGE614_DOUBLESTAR/g, ".*")
		.replace(/\?/g, "[^/]");
	return new RegExp(`^${escaped}$`).test(value);
}
