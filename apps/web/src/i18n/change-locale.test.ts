import { describe, expect, it, vi } from "vitest";
import { changeLocale } from "./change-locale";

describe("changeLocale", () => {
	it("does not report an error when the action resolves", async () => {
		const onError = vi.fn();

		await changeLocale("en", {
			action: async () => {},
			onError,
		});

		expect(onError).not.toHaveBeenCalled();
	});

	it("reports a rejected action and resolves without rethrowing", async () => {
		const onError = vi.fn();
		const action = async () => {
			throw new Error("failed");
		};

		await expect(
			changeLocale("en", { action, onError }),
		).resolves.toBeUndefined();
		expect(onError).toHaveBeenCalledTimes(1);
	});
});
