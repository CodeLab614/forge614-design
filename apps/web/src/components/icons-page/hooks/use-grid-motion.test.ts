import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGridMotion } from "./use-grid-motion";

const mocks = vi.hoisted(() => ({
	layoutEffect: vi.fn(),
	useRef: vi.fn((current: unknown) => ({ current })),
	useCallback: vi.fn((callback: unknown) => callback),
	reduced: false,
	getState: vi.fn(() => "snapshot"),
	flipFrom: vi.fn(),
	killFlipsOf: vi.fn(),
	from: vi.fn(),
	revert: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useLayoutEffect: mocks.layoutEffect,
	useRef: mocks.useRef,
	useCallback: mocks.useCallback,
	useSyncExternalStore: () => mocks.reduced,
}));

vi.mock("gsap", () => ({
	gsap: {
		registerPlugin: vi.fn(),
		from: mocks.from,
		context: (callback: () => void) => {
			callback();
			return { revert: mocks.revert };
		},
	},
}));

vi.mock("gsap/Flip", () => ({
	Flip: {
		getState: mocks.getState,
		from: mocks.flipFrom,
		killFlipsOf: mocks.killFlipsOf,
	},
}));

describe("useGridMotion", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.reduced = false;
		mocks.layoutEffect.mockImplementation(() => {});
	});
	afterEach(() => vi.unstubAllGlobals());

	it("captures and animates a filtered layout with Flip", () => {
		const tiles = [{}, {}] as Element[];
		const grid = { querySelectorAll: () => tiles } as unknown as HTMLDivElement;
		const beginFilter = useGridMotion({ current: grid }, "users");
		beginFilter(tiles);
		const cleanup = mocks.layoutEffect.mock.calls[0][0]();
		expect(mocks.killFlipsOf).toHaveBeenCalledWith(tiles);
		expect(mocks.getState).toHaveBeenCalledWith(tiles);
		expect(mocks.flipFrom).toHaveBeenCalledWith(
			"snapshot",
			expect.objectContaining({
				duration: 0.45,
				ease: "power3.inOut",
				absolute: true,
			}),
		);
		cleanup();
		expect(mocks.revert).toHaveBeenCalledOnce();
	});

	it("skips Flip when reduced motion is enabled", () => {
		mocks.reduced = true;
		const tiles = [{}] as Element[];
		const grid = { querySelectorAll: () => tiles } as unknown as HTMLDivElement;
		const beginFilter = useGridMotion({ current: grid }, "users");
		beginFilter(tiles);
		mocks.layoutEffect.mock.calls[0][0]();
		expect(mocks.getState).not.toHaveBeenCalled();
		expect(mocks.flipFrom).not.toHaveBeenCalled();
	});

	it("stagger animates newly mounted rows on transition arrival", () => {
		vi.stubGlobal("document", {
			documentElement: {
				dataset: { pageTransitionDirection: "forward" },
				hasAttribute: () => true,
			},
		});
		const tiles = [
			{ hasAttribute: () => false },
			{ hasAttribute: () => false },
		];
		const grid = { querySelectorAll: () => tiles } as unknown as HTMLDivElement;
		useGridMotion({ current: grid }, "users");
		mocks.layoutEffect.mock.calls[0][0]();
		expect(mocks.from).toHaveBeenCalledWith(
			tiles,
			expect.objectContaining({
				duration: 0.3,
				delay: 0.15,
				stagger: { amount: 0.008 },
			}),
		);
	});
});
