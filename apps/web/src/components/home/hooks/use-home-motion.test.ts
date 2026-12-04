import type * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HOME_MOTION } from "../constants";
import { useHomeMotion } from "./use-home-motion";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	add: vi.fn(),
	revert: vi.fn(),
	from: vi.fn(),
	motionAllowed: true,
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useLayoutEffect: mocks.effect,
}));

vi.mock("gsap", () => ({
	gsap: {
		matchMedia: () => ({ add: mocks.add, revert: mocks.revert }),
		timeline: () => ({ from: mocks.from }),
	},
	default: {},
}));

describe("useHomeMotion", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.motionAllowed = true;
		mocks.from.mockReturnValue({ from: mocks.from });
		mocks.add.mockImplementation((query: string, callback: () => void) => {
			if (
				query === "(prefers-reduced-motion: no-preference)" &&
				mocks.motionAllowed
			) {
				callback();
			}
		});
	});

	it("animates the header, headline and copy inside the motion preference", () => {
		const header = {};
		const headlines = [{ name: "first headline" }, { name: "second headline" }];
		const copy = [{ name: "lead" }, { name: "command" }];
		const root = {
			querySelector: vi.fn(() => header),
			querySelectorAll: vi.fn((selector: string) =>
				selector === "[data-home-headline]" ? headlines : copy,
			),
		} as unknown as HTMLElement;

		useHomeMotion({ current: root });
		const cleanup = mocks.effect.mock.calls[0][0]();

		expect(mocks.add).toHaveBeenCalledWith(
			"(prefers-reduced-motion: no-preference)",
			expect.any(Function),
			root,
		);
		expect(root.querySelector).toHaveBeenCalledWith("[data-site-header]");
		expect(mocks.from).toHaveBeenNthCalledWith(
			1,
			header,
			HOME_MOTION.header,
			0,
		);
		expect(mocks.from).toHaveBeenNthCalledWith(
			2,
			headlines,
			HOME_MOTION.headline,
			0,
		);
		expect(mocks.from).toHaveBeenNthCalledWith(3, copy, HOME_MOTION.copy, 0.27);
		cleanup();
		expect(mocks.revert).toHaveBeenCalledOnce();
	});

	it("does not create entrance animations when motion is reduced", () => {
		mocks.motionAllowed = false;
		const root = {
			querySelector: vi.fn(),
			querySelectorAll: vi.fn(),
		} as unknown as HTMLElement;

		useHomeMotion({ current: root });
		const cleanup = mocks.effect.mock.calls[0][0]();

		expect(mocks.add).toHaveBeenCalledWith(
			"(prefers-reduced-motion: no-preference)",
			expect.any(Function),
			root,
		);
		expect(mocks.from).not.toHaveBeenCalled();
		cleanup();
		expect(mocks.revert).toHaveBeenCalledOnce();
	});

	it("skips setup when there is no home root", () => {
		useHomeMotion({ current: null });
		expect(mocks.effect.mock.calls[0][0]()).toBeUndefined();
		expect(mocks.add).not.toHaveBeenCalled();
	});
});
