import { describe, expect, it } from "vitest";
import { installCommand, registryItemName } from "./commands";

describe("installCommand", () => {
	const runners = {
		bun: "bunx --bun shadcn@latest add",
		pnpm: "pnpm dlx shadcn@latest add",
		npm: "npx shadcn@latest add",
		yarn: "yarn shadcn@latest add",
	};

	for (const [pm, runner] of Object.entries(runners) as [
		keyof typeof runners,
		string,
	][]) {
		for (const [platform, packageName] of [
			["web", "icon"],
			["react-native", "icon-native"],
		] as const) {
			it(`creates the ${pm} ${platform} command with the variant slug`, () => {
				expect(installCommand(pm, platform, "users", "DuoToneOutline")).toBe(
					`${runner} @forge614-design/${packageName}/users-duo-tone-outline`,
				);
			});
		}
	}
});

describe("registryItemName", () => {
	it("uses the native registry namespace and variant slug", () => {
		expect(registryItemName("react-native", "users", "DuoToneOutline")).toBe(
			"icon-native/users-duo-tone-outline",
		);
	});
});
