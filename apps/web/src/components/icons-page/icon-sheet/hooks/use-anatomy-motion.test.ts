import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	refs: [{ current: false }, { current: null }],
	refIndex: 0,
	gsapFrom: vi.fn(),
	gsapFromTo: vi.fn(),
	gsapSet: vi.fn(),
	context: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useEffect: mocks.effect,
	useRef: () => mocks.refs[mocks.refIndex++],
}));
vi.mock("gsap", () => ({
	gsap: {
		from: mocks.gsapFrom,
		fromTo: mocks.gsapFromTo,
		set: mocks.gsapSet,
		context: (callback: () => void, scope: HTMLElement) => {
			mocks.context(scope);
			callback();
			return { revert: vi.fn() };
		},
	},
}));

import { useAnatomyMotion } from "./use-anatomy-motion";

describe("useAnatomyMotion", () => {
	afterEach(() => {
		mocks.refs[0].current = false;
		mocks.refs[1].current = null;
		mocks.refIndex = 0;
		vi.clearAllMocks();
	});

	function render(
		grid: HTMLDivElement | null,
		reducedMotion = false,
		enabled = true,
	) {
		mocks.refIndex = 0;
		mocks.effect.mockImplementation(
			(callback: () => undefined | (() => void)) => {
				callback();
			},
		);
		// biome-ignore lint/correctness/useHookAtTopLevel: Tests mock hook effects to verify a late-mounted node.
		useAnatomyMotion({ enabled, reducedMotion, grid });
	}

	it("does not animate when the mounted node arrives after the first render", () => {
		const pixels = [{}, {}];
		const grid = {
			querySelectorAll: vi.fn(() => pixels),
			querySelector: vi.fn(() => ({})),
		} as unknown as HTMLDivElement;
		render(null);
		expect(mocks.gsapFrom).not.toHaveBeenCalled();
		render(grid);
		expect(mocks.context).not.toHaveBeenCalled();
		expect(mocks.gsapFrom).not.toHaveBeenCalled();
		expect(mocks.gsapFromTo).not.toHaveBeenCalled();
	});

	it("fades between the base icon and anatomy when the switch changes", () => {
		const base = {};
		const anatomy = {};
		const grid = {
			querySelector: vi
				.fn()
				.mockReturnValueOnce(base)
				.mockReturnValueOnce(anatomy),
			querySelectorAll: vi.fn(() => []),
		} as unknown as HTMLDivElement;
		mocks.refs[0].current = true;
		render(grid, false, false);

		expect(mocks.gsapFromTo).toHaveBeenCalledWith(
			base,
			{ opacity: 0 },
			expect.objectContaining({ opacity: 1, duration: 0.22 }),
		);
		expect(mocks.gsapFromTo).toHaveBeenCalledWith(
			anatomy,
			{ opacity: 1 },
			expect.objectContaining({ opacity: 0, duration: 0.22 }),
		);
	});

	it("sets both layers immediately when reduced motion is enabled", () => {
		const base = {};
		const anatomy = {};
		const grid = {
			querySelector: vi
				.fn()
				.mockReturnValueOnce(base)
				.mockReturnValueOnce(anatomy),
			querySelectorAll: vi.fn(() => []),
		} as unknown as HTMLDivElement;
		render(grid, true);

		expect(mocks.gsapFrom).not.toHaveBeenCalled();
		expect(mocks.gsapFromTo).not.toHaveBeenCalled();
		expect(mocks.gsapSet).not.toHaveBeenCalled();
		expect(mocks.gsapFromTo).not.toHaveBeenCalled();
	});
});
