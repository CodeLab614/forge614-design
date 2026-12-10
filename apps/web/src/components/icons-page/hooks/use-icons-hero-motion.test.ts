import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useIconsHeroMotion } from "./use-icons-hero-motion";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	add: vi.fn(),
	revert: vi.fn(),
	timeline: vi.fn(),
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
		timeline: mocks.timeline,
	},
	default: {},
}));

describe("useIconsHeroMotion", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.motionAllowed = true;
		mocks.timeline.mockReturnValue({ from: mocks.from });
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

	it("animates the header, title and lead only when motion is allowed", () => {
		const header = {};
		const headline = {};
		const lead = {};
		const root = {
			querySelector: vi.fn((selector: string) => {
				if (selector === "[data-site-header]") return header;
				if (selector === "[data-icons-headline]") return headline;
				return lead;
			}),
		} as unknown as HTMLElement;

		useIconsHeroMotion({ current: root });
		const cleanup = mocks.effect.mock.calls[0][0]();

		expect(mocks.add).toHaveBeenCalledWith(
			"(prefers-reduced-motion: no-preference)",
			expect.any(Function),
			root,
		);
		expect(mocks.from).toHaveBeenNthCalledWith(
			1,
			header,
			{ y: -8, opacity: 0, duration: 0.35 },
			0,
		);
		expect(mocks.from).toHaveBeenNthCalledWith(
			2,
			headline,
			{ yPercent: 114, duration: 0.73 },
			0.05,
		);
		expect(mocks.from).toHaveBeenNthCalledWith(
			3,
			lead,
			{ y: 12, opacity: 0, duration: 0.48 },
			0.27,
		);
		cleanup();
		expect(mocks.revert).toHaveBeenCalledOnce();
	});

	it("does not animate when motion is reduced", () => {
		mocks.motionAllowed = false;
		useIconsHeroMotion({
			current: { querySelector: vi.fn() } as unknown as HTMLElement,
		});
		const cleanup = mocks.effect.mock.calls[0][0]();

		expect(mocks.from).not.toHaveBeenCalled();
		cleanup();
		expect(mocks.revert).toHaveBeenCalledOnce();
	});

	it("animates the incoming title and lead without moving the shared header", () => {
		vi.stubGlobal("document", {
			documentElement: {
				dataset: { pageTransitionDirection: "forward" },
				hasAttribute: () => true,
			},
		});
		const headline = {};
		const lead = {};
		const root = {
			querySelector: vi.fn(),
		} as unknown as HTMLElement;
		vi.spyOn(root, "querySelector").mockImplementation((selector: string) => {
			if (selector === "[data-site-header]") return {} as Element;
			if (selector === "[data-icons-headline]") return headline as Element;
			return lead as Element;
		});

		useIconsHeroMotion({ current: root });
		mocks.effect.mock.calls[0][0]();

		expect(mocks.from).toHaveBeenNthCalledWith(
			1,
			headline,
			expect.objectContaining({ duration: 0.48 }),
			0.15,
		);
		expect(mocks.from).toHaveBeenNthCalledWith(
			2,
			lead,
			expect.objectContaining({ duration: 0.34 }),
			0.28,
		);
		expect(mocks.from).toHaveBeenCalledTimes(2);
	});
});
