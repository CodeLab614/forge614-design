import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: [
			"scripts/**/*.test.ts",
			"packages/*/src/**/*.test.{ts,tsx}",
			"packages/*/e2e/**/*.test.ts",
			"apps/*/src/**/*.test.{ts,tsx}",
		],
		environment: "node",
		testTimeout: 30_000,
	},
});
