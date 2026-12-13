import { createRequire } from "node:module";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getIndicatorRect as lienzoIndicator } from "../../../themes/lienzo/components/get-indicator-rect";
import { getRevealWidths as lienzoWidths } from "../../../themes/lienzo/components/get-reveal-widths";
import { createSegmentedMotionHook as lienzoMotion } from "../../../themes/lienzo/components/segmented-motion";
import { getIndicatorRect as altIndicator } from "../../fixtures/themes/lienzo-alt/components/get-indicator-rect";
import { getRevealWidths as altWidths } from "../../fixtures/themes/lienzo-alt/components/get-reveal-widths";
import { createSegmentedMotionHook as altMotion } from "../../fixtures/themes/lienzo-alt/components/segmented-motion";

const mocks = vi.hoisted(() => ({
	cleanups: [] as Array<() => void>,
	state: {
		previousValue: null as string | null,
		context: null as {
			add: (fn: () => void) => void;
			revert: () => void;
		} | null,
		resizeObserver: null,
		display: "reveal" as "reveal" | "full",
		axis: "x" as "x" | "both",
	},
	gsap: { set: vi.fn(), to: vi.fn(), killTweensOf: vi.fn(), context: vi.fn() },
	context: { add: vi.fn((fn: () => void) => fn()), revert: vi.fn() },
}));
const React = createRequire(
	new URL("../../../themes/lienzo/package.json", import.meta.url),
)("react") as {
	__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: {
		H: unknown;
	};
};

vi.mock("gsap", () => ({ gsap: mocks.gsap, default: mocks.gsap }));
const observer = { observe: vi.fn(), disconnect: vi.fn() };
let resize: (() => void) | undefined;
let reduced = false;
let mediaChange: (() => void) | undefined;
function item(left: number, width: number, selected: boolean) {
	return {
		offsetLeft: left,
		offsetWidth: width,
		offsetTop: 0,
		offsetHeight: 40,
		selected,
		querySelector: () => null,
	};
}
function setup(motion: ReturnType<typeof lienzoMotion>) {
	const items = [item(4, 40, false), item(44, 112, true)];
	const root = {
		clientWidth: 200,
		querySelectorAll: () => items,
		querySelector: () => items.find((entry) => entry.selected) ?? null,
	};
	const indicator = {};
	const rootRef = { current: root } as never;
	const indicatorRef = { current: indicator } as never;
	motion({ rootRef, indicatorRef, value: "b", display: "reveal" });
	return { items, root, indicator };
}

describe.each([
	["lienzo", lienzoIndicator, lienzoWidths, lienzoMotion],
	["lienzo-alt", altIndicator, altWidths, altMotion],
] as const)("%s segmented motion", (_name, getRect, getWidths, makeMotion) => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.cleanups.length = 0;
		resize = undefined;
		reduced = false;
		mediaChange = undefined;
		mocks.state.previousValue = null;
		mocks.state.context = null;
		mocks.context.add.mockImplementation((fn) => fn());
		mocks.gsap.context.mockReturnValue(mocks.context);
		React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE.H = {
			useRef: (initial: unknown) => ({
				current:
					typeof initial === "object" &&
					initial !== null &&
					"previousValue" in initial
						? mocks.state
						: initial,
			}),
			useLayoutEffect: (effect: () => undefined | (() => void)) => {
				const cleanup = effect();
				if (cleanup) mocks.cleanups.push(cleanup);
			},
		};
		vi.stubGlobal(
			"ResizeObserver",
			class {
				constructor(callback: ResizeObserverCallback) {
					resize = () => callback([], this as unknown as ResizeObserver);
				}
				observe = observer.observe;
				disconnect = observer.disconnect;
			},
		);
		vi.stubGlobal("window", {
			matchMedia: () => ({
				matches: reduced,
				addEventListener: (_event: string, callback: () => void) => {
					mediaChange = callback;
				},
				removeEventListener: vi.fn(),
			}),
		});
	});

	it("measures indicator and reveal widths", () => {
		expect(getRect({ offsetLeft: 44, offsetWidth: 112 })).toEqual({
			x: 44,
			width: 112,
		});
		expect(
			getRect(
				{ offsetLeft: 4, offsetWidth: 100, offsetTop: 90, offsetHeight: 80 },
				"both",
			),
		).toEqual({ x: 4, y: 90, width: 100, height: 80 });
		expect(getWidths(232, 3, 2)).toEqual([40, 40, 144]);
		expect(() => getWidths(232, 3, 3)).toThrow(RangeError);
	});

	it("repositions after a resize and skips tweening when reduced motion is enabled", () => {
		const motion = makeMotion(mocks.gsap as never);
		const { root, indicator, items } = setup(motion);
		root.clientWidth = 300;
		resize?.();
		expect(mocks.gsap.set).toHaveBeenCalledWith(items[1], { width: 252 });
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
			opacity: 1,
		});
		mocks.gsap.to.mockClear();
		reduced = true;
		mediaChange?.();
		mocks.state.previousValue = "a";
		motion({
			rootRef: { current: root } as never,
			indicatorRef: { current: indicator } as never,
			value: "b",
			display: "reveal",
		});
		expect(mocks.gsap.to).not.toHaveBeenCalled();
	});

	it("paints initial position, animates a changed selection, and reverts only on unmount", () => {
		const motion = makeMotion(mocks.gsap as never);
		const { items, indicator } = setup(motion);
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
			opacity: 1,
		});
		mocks.state.previousValue = "a";
		const first = items[0];
		const second = items[1];
		if (!first || !second) throw new Error("Expected two segmented options.");
		first.selected = false;
		second.selected = true;
		motion({
			rootRef: {
				current: {
					clientWidth: 200,
					querySelectorAll: () => items,
					querySelector: () => items[1],
				},
			} as never,
			indicatorRef: { current: indicator } as never,
			value: "b",
			display: "reveal",
		});
		expect(mocks.gsap.to).toHaveBeenCalledWith(
			second,
			expect.objectContaining({
				width: 152,
				duration: 0.45,
				ease: "power3.out",
			}),
		);
		const activeTween = mocks.gsap.to.mock.calls.find(
			([target]) => target === second,
		)?.[1];
		activeTween?.onUpdate();
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
		});
		expect(mocks.context.revert).not.toHaveBeenCalled();
		for (const cleanup of mocks.cleanups) cleanup();
		expect(mocks.context.revert).toHaveBeenCalled();
	});
});
