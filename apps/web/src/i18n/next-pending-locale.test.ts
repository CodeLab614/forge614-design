import { describe, expect, it } from "vitest";
import { nextPendingLocale } from "./next-pending-locale";

describe("nextPendingLocale", () => {
	it("sets the requested locale", () => {
		expect(nextPendingLocale(null, { type: "request", locale: "en" })).toBe(
			"en",
		);
	});

	it("clears the pending locale when the action fails", () => {
		expect(nextPendingLocale("en", { type: "failed" })).toBeNull();
	});

	it("clears the pending locale after the matching locale renders", () => {
		expect(
			nextPendingLocale("en", { type: "rendered", locale: "en" }),
		).toBeNull();
	});

	it("keeps the pending locale until the target locale renders", () => {
		expect(nextPendingLocale("en", { type: "rendered", locale: "es" })).toBe(
			"en",
		);
	});

	it("keeps the pending locale when the settled locale matches", () => {
		expect(nextPendingLocale("en", { type: "settled", locale: "en" })).toBe(
			"en",
		);
	});

	it("clears the pending locale when settling without rendering the target", () => {
		expect(
			nextPendingLocale("en", { type: "settled", locale: "es" }),
		).toBeNull();
	});

	it("keeps a null state when settling", () => {
		expect(
			nextPendingLocale(null, { type: "settled", locale: "es" }),
		).toBeNull();
	});
});
