import type { Lock } from "../lock";
import type { ThemeManifest } from "../theme/manifest";
import type { ThemeDesignSystem } from "./tailwind-design-system";

export const ruleIds = [
	"arbitrary-values",
	"literal-colors",
	"forbidden-utilities",
	"unknown-token",
	"inline-style",
	"native-elements",
	"foreign-ui",
	"foreign-theme",
] as const;

export type RuleId = (typeof ruleIds)[number];

export type Violation = {
	rule: RuleId;
	file: string;
	line: number;
	column: number;
	message: string;
	suggestion: string;
};

export type ThemeException = {
	rule: RuleId;
	path: string;
	reason: string;
};

export type CheckContext = {
	cwd: string;
	manifest: ThemeManifest;
	lock: Lock;
	tsconfigPaths: Record<string, string[]>;
	exceptions: ThemeException[];
	projectFiles: Set<string>;
	projectClasses: Set<string>;
	tailwindDesignSystem: ThemeDesignSystem;
};
