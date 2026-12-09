import { describe, expect, it } from "vitest";
import { generateArtifacts } from "../generate";
import { normalizeRegistry } from "../register";

describe("generated icon data artifact", () => {
	it("contains source geometry keyed by stable slug and variant ids", () => {
		const icons = normalizeRegistry(process.cwd()).icons;
		const artifacts = generateArtifacts(icons);
		const artifact = artifacts.find(
			({ path }) => path === "packages/icons/src/generated/icon-data.ts",
		);
		const version = artifacts.find(
			({ path }) =>
				path === "packages/icons/src/generated/icon-data-version.ts",
		);

		expect(artifact).toBeDefined();
		expect(artifact?.content).toContain('"users-fill"');
		expect(artifact?.content).toContain('"viewBox": "0 0 24 24"');
		expect(artifact?.content).toContain('"react-color"');
		expect(artifact?.content).not.toContain('"react-color": "');
		expect(version?.content).toMatch(/ICON_DATA_VERSION = "[a-f0-9]{16}"/);
	});
});
