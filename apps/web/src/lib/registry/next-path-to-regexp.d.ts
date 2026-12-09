declare module "next/dist/compiled/path-to-regexp" {
	export interface MatchResult {
		params: Record<string, string | string[]>;
	}

	export function match(path: string): (input: string) => MatchResult | false;

	export function compile(
		path: string,
	): (params: Record<string, string | string[]>) => string;
}
