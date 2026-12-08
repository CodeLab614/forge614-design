import type * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCategorySelectMotion } from "./use-category-select-motion";

const mocks = vi.hoisted(() => ({
	effects: [] as Array<() => undefined | (() => void)>,
	contextRef: {
		current: null as null | { add: (fn: () => void) => void },
	},
	context: vi.fn(),
	fromTo: vi.fn(),
	set: vi.fn(),
	to: vi.fn(),
	revert: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useLayoutEffect: (callback: () => undefined | (() => void)) => {
		mocks.effects.push(callback);
	},
	useRef: () => mocks.contextRef,
}));

vi.mock("gsap", () => ({
	gsap: {
		context: (callback: () => void) => {
			callback();
			return { add: (fn: () => void) => fn(), revert: mocks.revert };
		},
		fromTo: mocks.fromTo,
		set: mocks.set,
		to: mocks.to,
	},
}));

describe("useCategorySelectMotion", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.effects = [];
		mocks.contextRef.current = null;
	});

	it("animates the popup when its node mounts after the select opens", () => {
		const trigger = {
			current: { querySelector: () => ({}) } as unknown as HTMLElement,
		};
		useCategorySelectMotion(trigger, null, true, false);
		for (const effect of mocks.effects) effect();

		const popup = {} as HTMLElement;
		mocks.effects = [];
		useCategorySelectMotion(trigger, popup, true, false);
		for (const effect of mocks.effects.slice(2)) effect();

		expect(mocks.fromTo).toHaveBeenCalledWith(
			popup,
			{ autoAlpha: 0, y: 6 },
			expect.objectContaining({ autoAlpha: 1, y: 0, duration: 0.2 }),
		);
	});

	it("animates the chevron closed without reverting the open rotation", () => {
		const trigger = {
			current: { querySelector: () => ({}) } as unknown as HTMLElement,
		};
		useCategorySelectMotion(trigger, null, true, false);
		for (const effect of mocks.effects) effect();
		mocks.effects = [];

		useCategorySelectMotion(trigger, null, false, false);
		for (const effect of mocks.effects.slice(1, 2)) effect();

		expect(mocks.to).toHaveBeenLastCalledWith(
			expect.any(Object),
			expect.objectContaining({
				rotate: 0,
				duration: 0.25,
				ease: "power2.out",
			}),
		);
		expect(mocks.to).toHaveBeenCalledTimes(2);
		expect(mocks.revert).not.toHaveBeenCalled();
	});
});
