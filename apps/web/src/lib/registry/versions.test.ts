import { describe, expect, it } from "vitest";
import { compareVersions, isRegistryVersion, latestVersion } from "./versions";

describe("registry versions", () => {
	it("accepts only complete stable versions without leading zeroes", () => {
		expect(isRegistryVersion("0.1.0")).toBe(true);
		for (const value of ["v0.1.0", "0.1", "0.1.0-beta", "01.0.0"]) {
			expect(isRegistryVersion(value)).toBe(false);
		}
	});

	it("compares numeric version parts", () => {
		expect(compareVersions("0.10.0", "0.9.1")).toBeGreaterThan(0);
	});

	it("returns the highest valid version and ignores other names", () => {
		expect(latestVersion(["0.2.0", "0.10.0", "0.9.1", "notes"])).toBe("0.10.0");
		expect(latestVersion([])).toBeNull();
	});
});
