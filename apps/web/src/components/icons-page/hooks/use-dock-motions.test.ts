import type * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	gsap: {
		from: vi.fn(),
		to: vi.fn(),
		fromTo: vi.fn(),
		set: vi.fn(),
		context: vi.fn(),
		killTweensOf: vi.fn(),
	},
	cleanups: [] as Array<() => void>,
	context: { revert: vi.fn(), add: vi.fn() },
	tween: { kill: vi.fn(), duration: () => 0.45, time: () => 0.2 },
	hookRefs: [] as Array<{ current: unknown }>,
	refCursor: 0,
}));

vi.mock("gsap", () => ({ gsap: mocks.gsap, default: mocks.gsap }));
vi.mock("react", async (importOriginal) => {
	const actual = await importOriginal<typeof React>();
	return {
		...actual,
		useRef: (initial: unknown) => {
			const index = mocks.refCursor++;
			mocks.hookRefs[index] ??= { current: initial };
			return mocks.hookRefs[index];
		},
		useCallback: (callback: (...args: never[]) => unknown) => callback,
		useLayoutEffect: (effect: () => undefined | (() => void)) => {
			const cleanup = effect();
			if (cleanup) mocks.cleanups.push(cleanup);
		},
		useEffect: (effect: () => undefined | (() => void)) => {
			const cleanup = effect();
			if (cleanup) mocks.cleanups.push(cleanup);
		},
	};
});

import {
	useDockEntranceMotion,
	useDockSearchMotion,
	useDockSizeMotion,
	useDockVariantMotion,
} from "./use-dock-motions";

describe("dock GSAP motion hooks", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.cleanups.length = 0;
		mocks.hookRefs.length = 0;
		mocks.refCursor = 0;
		mocks.context.add.mockImplementation((callback: () => void) => callback());
		mocks.gsap.context.mockImplementation((callback: () => void) => {
			callback();
			return mocks.context;
		});
	});

	it("enters from the server-hidden dock position and clears it on completion", () => {
		const dock = {
			removeAttribute: vi.fn(),
		} as unknown as HTMLElement;
		useDockEntranceMotion({ current: dock }, false);
		expect(mocks.gsap.from).not.toHaveBeenCalled();
		expect(mocks.gsap.to).toHaveBeenCalledWith(dock, {
			y: 0,
			duration: 0.7,
			ease: "back.out(1.4)",
			delay: 0.7,
			overwrite: "auto",
			onComplete: expect.any(Function),
			onInterrupt: expect.any(Function),
		});
		const tween = mocks.gsap.to.mock.calls[0]?.[1] as {
			onComplete: () => void;
		};
		tween.onComplete();
		expect(dock.removeAttribute).toHaveBeenCalledWith("data-dock-enter");
		mocks.cleanups[0]?.();
		expect(mocks.context.revert).toHaveBeenCalledOnce();
	});

	it("removes the entrance offset without a tween for reduced motion", () => {
		const dock = {
			removeAttribute: vi.fn(),
		} as unknown as HTMLElement;
		useDockEntranceMotion({ current: dock }, true);
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.from).not.toHaveBeenCalled();
		expect(dock.removeAttribute).toHaveBeenCalledWith("data-dock-enter");
	});

	it("skips the dock entrance when dock is the shared transition element", () => {
		const dock = { removeAttribute: vi.fn() } as unknown as HTMLElement;
		useDockEntranceMotion({ current: dock }, false, true);
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(dock.removeAttribute).toHaveBeenCalledWith("data-dock-enter");
	});

	it("expands and collapses desktop search with the approved tween", () => {
		const label = {} as HTMLElement;
		mocks.refCursor = 0;
		useDockSearchMotion({ current: label }, true, "", false, true);
		expect(mocks.gsap.to).toHaveBeenCalledWith(label, {
			width: 360,
			duration: 0.4,
			ease: "power3.out",
			overwrite: "auto",
		});
		mocks.gsap.to.mockClear();
		mocks.refCursor = 0;
		useDockSearchMotion({ current: label }, false, "", false, true);
		expect(mocks.gsap.to).toHaveBeenCalledWith(label, {
			width: 280,
			duration: 0.4,
			ease: "power3.out",
			overwrite: "auto",
		});
	});

	it("clears mobile search width, skips reduced motion and reverts on unmount", () => {
		const label = {} as HTMLElement;
		mocks.refCursor = 0;
		useDockSearchMotion({ current: label }, true, "", false, false);
		expect(mocks.gsap.set).toHaveBeenCalledWith(label, { clearProps: "width" });
		mocks.gsap.to.mockClear();
		mocks.refCursor = 0;
		useDockSearchMotion({ current: label }, true, "", true, true);
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.set).toHaveBeenCalledWith(label, { width: 360 });
		mocks.cleanups.at(-1)?.();
		expect(mocks.context.revert).toHaveBeenCalled();
	});

	it("slides the variant indicator to the active button and sets it initially", () => {
		const buttonA = {
			offsetLeft: 0,
			offsetTop: 3,
			offsetWidth: 44,
			offsetHeight: 40,
		};
		const buttonB = {
			offsetLeft: 46,
			offsetTop: 3,
			offsetWidth: 44,
			offsetHeight: 40,
		};
		const root = {
			querySelectorAll: () => [buttonA, buttonB],
			querySelector: () => buttonB,
			setAttribute: vi.fn(),
		} as unknown as HTMLElement;
		const indicator = {} as HTMLSpanElement;
		const rootRef = { current: root };
		const indicatorRef = { current: indicator };
		mocks.refCursor = 0;
		useDockVariantMotion(rootRef, indicatorRef, "Fill", false);
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 46,
			y: 3,
			width: 44,
			height: 40,
			opacity: 1,
		});
		expect(root.setAttribute).toHaveBeenCalledWith("data-indicator-ready", "");
		mocks.gsap.to.mockClear();
		mocks.gsap.set.mockClear();
		mocks.refCursor = 0;
		useDockVariantMotion(rootRef, indicatorRef, "Outline", false);
		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({
				x: 46,
				y: 3,
				width: 44,
				height: 40,
				opacity: 1,
				duration: 0.45,
				ease: "power3.out",
				overwrite: "auto",
				onComplete: expect.any(Function),
			}),
		);
		expect(mocks.gsap.set).not.toHaveBeenCalled();
		const tween = mocks.gsap.to.mock.calls.at(-1)?.[1] as {
			onComplete: () => void;
		};
		tween.onComplete();
		expect(mocks.gsap.set).toHaveBeenLastCalledWith(indicator, {
			x: 46,
			y: 3,
			width: 44,
			height: 40,
		});
		mocks.gsap.set.mockClear();
		mocks.gsap.to.mockClear();
		mocks.refCursor = 0;
		useDockVariantMotion(rootRef, indicatorRef, "Outline", true);
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 46,
			y: 3,
			width: 44,
			height: 40,
			opacity: 1,
		});
		mocks.cleanups.at(-1)?.();
		expect(mocks.context.revert).toHaveBeenCalled();
	});

	it("animates discrete size changes in the chosen direction", () => {
		const value = {} as HTMLElement;
		mocks.refCursor = 0;
		const animate = useDockSizeMotion({ current: value }, false);
		animate(1);
		expect(mocks.gsap.fromTo).toHaveBeenCalledWith(
			value,
			{ y: 6, opacity: 0 },
			{
				y: 0,
				opacity: 1,
				duration: 0.2,
				ease: "power2.out",
				clearProps: "transform,opacity",
				overwrite: "auto",
			},
		);
		mocks.gsap.fromTo.mockClear();
		mocks.refCursor = 0;
		useDockSizeMotion({ current: value }, true)(-1);
		expect(mocks.gsap.fromTo).not.toHaveBeenCalled();
		mocks.cleanups.at(-1)?.();
		expect(mocks.context.revert).toHaveBeenCalled();
	});

	it("kills a sliding indicator before placing it immediately for reduced motion", () => {
		const buttonA = {
			offsetLeft: 0,
			offsetTop: 3,
			offsetWidth: 44,
			offsetHeight: 40,
		};
		const buttonB = {
			offsetLeft: 46,
			offsetTop: 3,
			offsetWidth: 44,
			offsetHeight: 40,
		};
		let active = buttonA;
		const root = {
			querySelector: () => active,
			setAttribute: vi.fn(),
		} as unknown as HTMLElement;
		const indicator = {} as HTMLSpanElement;
		const refs = { current: root };
		const indicatorRef = { current: indicator };
		mocks.gsap.to.mockReturnValue(mocks.tween as never);
		useDockVariantMotion(refs, indicatorRef, "Fill", false);
		active = buttonB;
		mocks.refCursor = 0;
		useDockVariantMotion(refs, indicatorRef, "Outline", false);
		expect(mocks.gsap.to).toHaveBeenCalled();
		mocks.gsap.set.mockClear();
		mocks.refCursor = 0;
		useDockVariantMotion(refs, indicatorRef, "Outline", true);
		expect(mocks.tween.kill).toHaveBeenCalledOnce();
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 46,
			y: 3,
			width: 44,
			height: 40,
			opacity: 1,
		});
	});
});
