import { describe, expect, it } from "vitest";
import { installCommand } from "./commands";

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

	it("installs both packages for a React Native monorepo", () => {
		expect(installCommand("bun", "react-native", "users", "Fill", true)).toBe(
			"bunx --bun shadcn@latest add @forge614-design/icon/users-fill @forge614-design/icon-native/users-fill",
		);
	});
});
