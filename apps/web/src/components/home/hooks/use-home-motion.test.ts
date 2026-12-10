import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
	afterEach(() => vi.unstubAllGlobals());

	it("animates the header, headline and copy inside the motion preference", () => {
		const header = {};
		const headlines = [{ name: "first headline" }, { name: "second headline" }];
		const copy = [{ name: "lead" }, { name: "command" }];
		const root = {
			ownerDocument: { querySelector: vi.fn(() => header) },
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
		expect(root.ownerDocument.querySelector).toHaveBeenCalledWith(
			"[data-site-header]",
		);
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

	it("runs a staggered arrival without moving the shared dock", () => {
		vi.stubGlobal("document", {
			documentElement: {
				dataset: { pageTransitionDirection: "forward" },
				hasAttribute: () => true,
			},
		});
		const dock = {};
		const copyExtra = {};
		const lead = {};
		const headline = {};
		const root = {
			ownerDocument: { querySelector: vi.fn(() => dock) },
			querySelectorAll: vi.fn((selector: string) =>
				selector === "[data-home-headline]" ? [headline] : [lead, copyExtra],
			),
		} as unknown as HTMLElement;
		useHomeMotion({ current: root });
		mocks.effect.mock.calls[0][0]();
		expect(mocks.from).toHaveBeenNthCalledWith(
			1,
			[headline],
			expect.objectContaining({ duration: 0.48, stagger: 0.05 }),
			0.15,
		);
		expect(mocks.from).toHaveBeenNthCalledWith(
			2,
			[lead, copyExtra],
			expect.objectContaining({ duration: 0.34, stagger: 0.04 }),
			0.28,
		);
		expect(mocks.from).toHaveBeenCalledTimes(2);
		expect(mocks.from).not.toHaveBeenCalledWith(
			dock,
			expect.anything(),
			expect.anything(),
		);
		expect(root.ownerDocument.querySelector).not.toHaveBeenCalled();
	});

	it("skips setup when there is no home root", () => {
		useHomeMotion({ current: null });
		expect(mocks.effect.mock.calls[0][0]()).toBeUndefined();
		expect(mocks.add).not.toHaveBeenCalled();
	});
});
