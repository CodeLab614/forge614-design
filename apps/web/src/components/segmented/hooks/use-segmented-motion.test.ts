import type * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSegmentedMotion } from "./use-segmented-motion";

// Shared mocks: effects run synchronously and their cleanups are kept for the unmount test.
const mocks = vi.hoisted(() => ({
	reduced: false,
	cleanups: [] as (() => void)[],
	state: {
		previousValue: null as string | null,
		value: "",
		display: "reveal",
		hidden: false,
		sliding: false,
		slideTween: null,
	},
	gsap: {
		set: vi.fn(),
		to: vi.fn(),
		fromTo: vi.fn(),
		killTweensOf: vi.fn(),
		isTweening: vi.fn(),
		context: vi.fn(),
	},
	ctx: { kill: vi.fn(), revert: vi.fn() },
}));

vi.mock("gsap", () => ({ gsap: mocks.gsap, default: mocks.gsap }));
vi.mock("../../../hooks/use-reduced-motion", () => ({
	useReducedMotion: () => mocks.reduced,
}));
vi.mock("react", async (importOriginal) => {
	const actual = await importOriginal<typeof React>();
	const run = (effect: () => undefined | (() => void)) => {
		const cleanup = effect();
		if (cleanup) {
			mocks.cleanups.push(cleanup);
		}
	};
	return {
		...actual,
		useLayoutEffect: run,
		useEffect: run,
		useRef: () => ({ current: mocks.state }),
	};
});

/** Builds a fake option with the two child wrappers the hook animates. */
function makeItem(
	offsetLeft: number,
	offsetWidth: number,
	on: boolean,
	offsetTop = 0,
	offsetHeight = 0,
) {
	const label = { name: "label" };
	const icon = { name: "icon" };
	return {
		offsetLeft,
		offsetWidth,
		offsetTop,
		offsetHeight,
		on,
		label,
		icon,
		querySelector: (selector: string) =>
			selector === "[data-segmented-label]" ? label : icon,
	};
}

// Fake option as built by `makeItem`.
type Item = ReturnType<typeof makeItem>;

/** Builds a fake root holding the items. */
function makeRoot(items: Item[]) {
	return {
		clientWidth: 200,
		querySelectorAll: () => items,
		querySelector: (selector: string) =>
			selector === "[data-segmented-selected]"
				? (items.find((item) => item.on) ?? null)
				: null,
	};
}

const observer = { observe: vi.fn(), disconnect: vi.fn() };
// Callback the hook gave to the fake ResizeObserver.
let observerCallback: (() => void) | undefined;

/** Calls the hook through a component-shaped function. */
function useHarness(
	items: Item[],
	value: string,
	display: "reveal" | "full",
	indicator: object | null = { name: "indicator" },
	root = makeRoot(items),
	axis?: "x" | "both",
) {
	const rootRef = {
		current: root,
	} as unknown as React.RefObject<HTMLDivElement>;
	const indicatorRef = {
		current: indicator,
	} as unknown as React.RefObject<HTMLSpanElement>;
	useSegmentedMotion({ rootRef, indicatorRef, value, display, axis });
	return indicator;
}

describe("useSegmentedMotion", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.gsap.isTweening.mockReturnValue(false);
		mocks.reduced = false;
		mocks.cleanups.length = 0;
		mocks.state.previousValue = null;
		mocks.state.hidden = false;
		mocks.state.sliding = false;
		mocks.state.slideTween = null;
		mocks.gsap.context.mockImplementation((fn: () => void) => {
			fn();
			return mocks.ctx;
		});
		vi.stubGlobal(
			"ResizeObserver",
			class {
				constructor(callback: () => void) {
					observerCallback = callback;
				}

				observe = observer.observe;

				disconnect = observer.disconnect;
			},
		);
	});

	it("paints the first render with gsap.set only", () => {
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		const indicator = useHarness(items, "b", "reveal");

		expect(mocks.gsap.set).toHaveBeenCalledWith(items[0], { width: 40 });
		expect(mocks.gsap.set).toHaveBeenCalledWith(items[1], { width: 152 });
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
			opacity: 1,
		});
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.fromTo).not.toHaveBeenCalled();
		expect(mocks.state.previousValue).toBe("b");
	});

	it("animates widths, indicator, label and icon when the value changes in reveal mode", () => {
		mocks.state.previousValue = "a";
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		const indicator = useHarness(items, "b", "reveal");

		expect(mocks.gsap.to).toHaveBeenCalledWith(
			items[1],
			expect.objectContaining({
				width: 152,
				duration: 0.45,
				ease: "power3.out",
			}),
		);
		expect(mocks.gsap.to).toHaveBeenCalledWith(
			items[0],
			expect.objectContaining({ width: 40, duration: 0.45 }),
		);
		const activeTween = mocks.gsap.to.mock.calls.find(
			([target]) => target === items[1],
		);
		activeTween?.[1].onUpdate();
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
		});

		expect(mocks.gsap.fromTo).toHaveBeenCalledWith(
			items[1].label,
			expect.anything(),
			expect.objectContaining({
				clearProps: "transform",
				duration: 0.35,
				delay: 0.08,
				ease: "power2.out",
			}),
		);
		expect(mocks.gsap.fromTo).toHaveBeenCalledWith(
			items[1].icon,
			expect.objectContaining({ rotate: -60, scale: 0.7 }),
			expect.objectContaining({
				clearProps: expect.any(String),
				ease: "back.out(2)",
			}),
		);
		expect(mocks.gsap.killTweensOf).toHaveBeenCalled();
	});

	it("repositions the indicator from the active option's latest rect during reveal", () => {
		mocks.state.previousValue = "a";
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		const indicator = useHarness(items, "b", "reveal");
		const activeTween = mocks.gsap.to.mock.calls.find(
			([target]) => target === items[1],
		);

		items[1].offsetLeft = 56;
		items[1].offsetWidth = 168;
		activeTween?.[1].onUpdate();
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 56,
			width: 168,
		});

		items[1].offsetLeft = 68;
		items[1].offsetWidth = 180;
		activeTween?.[1].onComplete();
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 68,
			width: 180,
		});
	});

	it("only slides the indicator with display full", () => {
		mocks.state.previousValue = "a";
		const items = [makeItem(4, 60, false), makeItem(64, 80, true)];
		const indicator = useHarness(items, "b", "full");

		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({
				x: 64,
				width: 80,
				duration: 0.45,
				ease: "power3.out",
			}),
		);
		expect(mocks.gsap.to).not.toHaveBeenCalledWith(items[0], expect.anything());
		expect(mocks.gsap.set).not.toHaveBeenCalledWith(
			items[0],
			expect.anything(),
		);
	});

	it("tweens the full active item box when a value changes without unmounting", () => {
		const items = [
			makeItem(2, 44, true, 2, 28),
			makeItem(46, 88, false, 2, 28),
		];
		const root = makeRoot(items);
		const indicator = { name: "indicator" };
		const rootRef = {
			current: root,
		} as unknown as React.RefObject<HTMLElement>;
		const indicatorRef = {
			current: indicator,
		} as unknown as React.RefObject<HTMLSpanElement>;
		useSegmentedMotion({
			rootRef,
			indicatorRef,
			value: "web",
			display: "full",
			axis: "both",
		});

		mocks.gsap.set.mockClear();
		mocks.gsap.to.mockClear();
		items[0].on = false;
		items[1].on = true;
		useSegmentedMotion({
			rootRef,
			indicatorRef,
			value: "react-native",
			display: "full",
			axis: "both",
		});

		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({
				x: 46,
				y: 2,
				width: 88,
				height: 28,
				duration: 0.45,
				ease: "power3.out",
			}),
		);
		expect(mocks.gsap.set).not.toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ x: 46, y: 2, width: 88, height: 28 }),
		);
	});

	it("repaints reveal widths and indicator when resizing during the initial fade", () => {
		mocks.state.previousValue = "empty";
		mocks.state.hidden = true;
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		const root = makeRoot(items);
		const indicator = { name: "indicator" };
		useHarness(items, "b", "reveal", indicator, root);
		observerCallback?.();

		mocks.gsap.set.mockClear();
		mocks.gsap.isTweening.mockReturnValue(true);
		items[1].offsetLeft = 52;
		items[1].offsetWidth = 120;
		observerCallback?.();

		expect(mocks.gsap.set).toHaveBeenCalledWith(items[1], { width: 152 });
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 52,
			width: 120,
			opacity: 1,
		});
	});

	it("redirects the active full slide to the resized box with its remaining duration", () => {
		const items = [
			makeItem(2, 44, true, 2, 28),
			makeItem(46, 88, false, 2, 28),
		];
		const root = makeRoot(items);
		const indicator = { name: "indicator" };
		useHarness(items, "web", "full", indicator, root, "both");
		const resize = observerCallback;
		resize?.();

		mocks.gsap.to.mockReturnValue({ duration: () => 0.45, time: () => 0.2 });
		items[0].on = false;
		items[1].on = true;
		useHarness(items, "react-native", "full", indicator, root, "both");
		const slideCount = mocks.gsap.to.mock.calls.length;
		mocks.gsap.set.mockClear();
		items[1].offsetLeft = 48;
		items[1].offsetWidth = 91;
		mocks.gsap.isTweening.mockReturnValue(true);
		resize?.();

		expect(mocks.gsap.to).toHaveBeenCalledTimes(slideCount + 1);
		expect(mocks.gsap.to).toHaveBeenLastCalledWith(
			indicator,
			expect.objectContaining({
				x: 48,
				y: 2,
				width: 91,
				height: 28,
				duration: 0.25,
				ease: "power3.out",
				overwrite: "auto",
			}),
		);
		expect(mocks.gsap.set).not.toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ x: 48, y: 2, width: 91, height: 28 }),
		);
	});

	it("clears inline widths left by reveal when display is full", () => {
		mocks.state.previousValue = "a";
		const items = [makeItem(4, 60, false), makeItem(64, 80, true)];
		useHarness(items, "b", "full");
		expect(mocks.gsap.set).toHaveBeenCalledWith(items, { clearProps: "width" });

		mocks.gsap.set.mockClear();
		mocks.state.previousValue = "b";
		useHarness(items, "b", "full");
		expect(mocks.gsap.set).toHaveBeenCalledWith(items, { clearProps: "width" });
	});

	it("useSegmentedMotion measures links marked as segmented items", () => {
		const items = [
			makeItem(4, 100, false, 4, 80),
			makeItem(104, 100, true, 4, 80),
		];
		const root = makeRoot(items);
		const querySelectorAll = vi.spyOn(root, "querySelectorAll");
		const indicator = useHarness(
			items,
			"b",
			"full",
			{ name: "indicator" },
			root,
			"both",
		);

		expect(querySelectorAll).toHaveBeenCalledWith("[data-segmented-item]");
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 104,
			y: 4,
			width: 100,
			height: 80,
			opacity: 1,
		});
	});

	it("slides the background in both directions when the grid has several rows", () => {
		mocks.state.previousValue = "a";
		const items = [
			makeItem(4, 100, false, 4, 80),
			makeItem(4, 100, true, 90, 80),
		];
		const indicator = useHarness(
			items,
			"b",
			"full",
			{ name: "indicator" },
			undefined,
			"both",
		);

		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({
				x: 4,
				y: 90,
				width: 100,
				height: 80,
				duration: 0.45,
			}),
		);
	});

	it("uses only gsap.set with reduced motion", () => {
		mocks.reduced = true;
		mocks.state.previousValue = "a";
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		useHarness(items, "b", "reveal");

		expect(mocks.gsap.set).toHaveBeenCalled();
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.fromTo).not.toHaveBeenCalled();
	});

	it("places and reveals the indicator without sliding when selection returns from empty", () => {
		mocks.state.previousValue = "";
		mocks.state.hidden = true;
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		const indicator = useHarness(items, "dark", "reveal");

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
		});
		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ opacity: 1 }),
		);
		expect(mocks.gsap.to).not.toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ x: expect.anything() }),
		);
		expect(mocks.gsap.to).not.toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ width: expect.anything() }),
		);
	});

	it("uses only gsap.set when reduced motion is enabled for a value change", () => {
		mocks.reduced = true;
		mocks.state.previousValue = "light";
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		const indicator = useHarness(items, "dark", "reveal");

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
			opacity: 1,
		});
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.fromTo).not.toHaveBeenCalled();
	});

	it("ignores the first observer callback so it never snaps a running animation", () => {
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		useHarness(items, "b", "reveal");
		mocks.gsap.set.mockClear();
		mocks.gsap.killTweensOf.mockClear();

		observerCallback?.();

		expect(mocks.gsap.set).not.toHaveBeenCalled();
		expect(mocks.gsap.killTweensOf).not.toHaveBeenCalled();
	});

	it("on a real resize recomputes the widths, kills the tweens and sets the final state", () => {
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		const root = makeRoot(items);
		const indicator = useHarness(
			items,
			"b",
			"reveal",
			{ name: "indicator" },
			root,
		);
		observerCallback?.();
		mocks.gsap.set.mockClear();
		root.clientWidth = 300;

		observerCallback?.();

		expect(mocks.gsap.killTweensOf).toHaveBeenCalledWith([indicator, ...items]);
		expect(mocks.gsap.set).toHaveBeenCalledWith(items[1], { width: 252 });
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 44,
			width: 112,
			opacity: 1,
		});
	});

	it("on a resize with display full only repositions the background", () => {
		const items = [makeItem(4, 60, false), makeItem(64, 80, true)];
		useHarness(items, "b", "full");
		observerCallback?.();
		mocks.gsap.set.mockClear();
		observerCallback?.();

		expect(mocks.gsap.set).toHaveBeenCalledTimes(2);
		expect(mocks.gsap.set).toHaveBeenCalledWith(items, { clearProps: "width" });
		expect(mocks.gsap.set).toHaveBeenCalledWith(expect.anything(), {
			x: 64,
			width: 80,
			opacity: 1,
		});
	});

	it("does not replay label and icon when only the display changes", () => {
		mocks.state.previousValue = "b";
		const items = [makeItem(4, 40, false), makeItem(44, 112, true)];
		useHarness(items, "b", "reveal");

		expect(mocks.gsap.fromTo).not.toHaveBeenCalled();
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.set).toHaveBeenCalledWith(items[1], { width: 152 });
	});

	it("ignores resizes when no option is active", () => {
		useHarness([makeItem(4, 40, false)], "a", "reveal");
		mocks.gsap.set.mockClear();
		observerCallback?.();
		observerCallback?.();

		expect(mocks.gsap.set).not.toHaveBeenCalled();
	});

	it("on unmount disconnects the observer and kills without reverting", () => {
		useHarness([makeItem(4, 60, false), makeItem(64, 80, true)], "b", "full");
		expect(observer.observe).toHaveBeenCalled();

		mocks.cleanups.forEach((cleanup) => {
			cleanup();
		});
		expect(observer.disconnect).toHaveBeenCalled();
		expect(mocks.ctx.kill).toHaveBeenCalled();
		expect(mocks.ctx.revert).not.toHaveBeenCalled();
	});

	it("does nothing when the refs are empty or no option is active", () => {
		useHarness([makeItem(4, 40, false)], "a", "reveal", null);

		expect(mocks.gsap.set).not.toHaveBeenCalled();
		expect(mocks.gsap.context).not.toHaveBeenCalled();
	});

	it("hides the background on the first paint when no option is chosen", () => {
		const indicator = useHarness([makeItem(4, 40, false)], "custom", "reveal");

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, { opacity: 0 });
		expect(mocks.gsap.to).not.toHaveBeenCalled();
		expect(mocks.gsap.fromTo).not.toHaveBeenCalled();
	});

	it("fades the background out when the chosen option goes away", () => {
		mocks.state.previousValue = "7d";
		const indicator = useHarness([makeItem(4, 40, false)], "custom", "reveal");

		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ opacity: 0, duration: 0.2 }),
		);
	});

	it("hides the background at once with reduced motion", () => {
		mocks.reduced = true;
		mocks.state.previousValue = "7d";
		const indicator = useHarness([makeItem(4, 40, false)], "custom", "reveal");

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, { opacity: 0 });
		expect(mocks.gsap.to).not.toHaveBeenCalled();
	});

	it("brings the background back in place when an option is chosen again", () => {
		mocks.state.previousValue = "custom";
		mocks.state.hidden = true;
		const items = [makeItem(4, 60, false), makeItem(80, 60, true)];
		const indicator = useHarness(items, "30d", "full");

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, {
			x: 80,
			width: 60,
		});
		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ opacity: 1 }),
		);
		expect(mocks.gsap.to).not.toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ x: expect.anything() }),
		);
		expect(mocks.state.hidden).toBe(false);
	});

	it("keeps the background hidden on resize with no option chosen", () => {
		useHarness([makeItem(4, 40, false)], "custom", "reveal");
		mocks.gsap.set.mockClear();
		observerCallback?.();
		observerCallback?.();

		expect(mocks.gsap.set).not.toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ x: expect.anything() }),
		);
	});

	it("does not hide the background twice", () => {
		mocks.state.hidden = true;
		mocks.state.previousValue = "custom";
		const indicator = useHarness([makeItem(4, 40, false)], "other", "reveal");

		expect(mocks.gsap.set).toHaveBeenCalledTimes(1);
		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, { opacity: 0 });
		expect(mocks.gsap.to).not.toHaveBeenCalled();
	});

	it("brings the background back at once with reduced motion", () => {
		mocks.reduced = true;
		mocks.state.previousValue = "custom";
		mocks.state.hidden = true;
		const indicator = useHarness([makeItem(4, 60, true)], "a", "full");

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, { opacity: 1 });
		expect(mocks.gsap.to).not.toHaveBeenCalled();
	});

	it("restores full opacity when an animation follows an interrupted fade", () => {
		mocks.state.previousValue = "30d";
		const items = [makeItem(4, 60, false), makeItem(64, 80, true)];
		const indicator = useHarness(items, "7d", "full");

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, { opacity: 1 });
		expect(mocks.gsap.to).toHaveBeenCalledWith(
			indicator,
			expect.objectContaining({ x: 64, opacity: 1 }),
		);
	});

	it("restores full opacity before the reveal animation too", () => {
		mocks.state.previousValue = "a";
		const indicator = useHarness(
			[makeItem(4, 40, false), makeItem(44, 112, true)],
			"b",
			"reveal",
		);

		expect(mocks.gsap.set).toHaveBeenCalledWith(indicator, { opacity: 1 });
	});
});
