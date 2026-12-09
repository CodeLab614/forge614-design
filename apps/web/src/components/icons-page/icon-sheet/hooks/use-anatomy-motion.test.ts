import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	gsapFrom: vi.fn(),
	context: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useEffect: mocks.effect,
}));
vi.mock("gsap", () => ({
	gsap: {
		from: mocks.gsapFrom,
		context: (callback: () => void, scope: HTMLElement) => {
			mocks.context(scope);
			callback();
			return { revert: vi.fn() };
		},
	},
}));

import { useAnatomyMotion } from "./use-anatomy-motion";

describe("useAnatomyMotion", () => {
	afterEach(() => vi.clearAllMocks());

	function render(grid: HTMLDivElement | null) {
		mocks.effect.mockImplementation(
			(callback: () => undefined | (() => void)) => {
				callback();
			},
		);
		// biome-ignore lint/correctness/useHookAtTopLevel: Tests mock hook effects to verify a late portal node.
		useAnatomyMotion({ enabled: true, reducedMotion: false, grid });
	}

	it("attaches the pixel reveal when the portal node arrives after the first render", () => {
		const pixels = [{}, {}];
		const grid = {
			querySelectorAll: vi.fn(() => pixels),
		} as unknown as HTMLDivElement;
		render(null);
		expect(mocks.gsapFrom).not.toHaveBeenCalled();
		render(grid);
		expect(mocks.context).toHaveBeenCalledWith(grid);
		expect(mocks.gsapFrom).toHaveBeenCalledWith(pixels, {
			opacity: 0,
			duration: 0.5,
			stagger: 0.006,
			ease: "power1.out",
		});
	});
});
