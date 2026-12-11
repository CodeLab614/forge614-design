import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSpecimenMotion } from "./use-specimen-motion";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	useRef: vi.fn((current: unknown) => ({ current })),
	useCallback: vi.fn((callback: unknown) => callback),
	useSyncExternalStore: vi.fn(() => false),
	reduced: false,
	context: vi.fn(),
	set: vi.fn(),
	timeline: vi.fn(),
	to: vi.fn(),
	from: vi.fn(),
	observer: undefined as IntersectionObserver | undefined,
	observe: vi.fn(),
	disconnect: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useLayoutEffect: mocks.effect,
	useRef: mocks.useRef,
	useCallback: mocks.useCallback,
	useSyncExternalStore: mocks.useSyncExternalStore,
}));

vi.mock("gsap", () => ({
	gsap: {
		set: mocks.set,
		from: mocks.from,
		context: mocks.context,
		timeline: mocks.timeline,
	},
}));

function makeShape({
	length = 72,
	strokeWidth = "1.4",
	fill = "currentColor",
}: {
	length?: number;
	strokeWidth?: string | null;
	fill?: string | null;
} = {}) {
	return {
		style: {} as CSSStyleDeclaration,
		getAttribute: (name: string) =>
			name === "stroke-width" ? strokeWidth : name === "fill" ? fill : null,
		getTotalLength: () => length,
	};
}

describe("useSpecimenMotion", () => {
	let cleanup: (() => void) | undefined;
	let observerCallback: IntersectionObserverCallback | undefined;
	let draw: { querySelectorAll: () => ReturnType<typeof makeShape>[] };
	let filled: object;
	let name: object;
	type MockFn = ReturnType<typeof vi.fn>;
	let timeline: {
		to: MockFn;
		from: MockFn;
		pause: MockFn;
		resume: MockFn;
	};
	let panel: HTMLButtonElement;
	let revert: MockFn;

	function runEffectOnce() {
		const effectCallback = mocks.effect.mock.calls.at(-1)?.[0] as
			| (() => () => void)
			| undefined;
		if (!effectCallback) throw new Error("Effect was not registered");
		cleanup = effectCallback();
	}

	function completeLatestTimeline() {
		const vars = mocks.timeline.mock.calls.at(-1)?.[0] as
			| { onComplete?: () => void }
			| undefined;
		if (!vars?.onComplete)
			throw new Error("Timeline has no completion callback");
		vars.onComplete();
	}

	beforeEach(() => {
		vi.clearAllMocks();
		mocks.reduced = false;
		mocks.useSyncExternalStore.mockImplementation(() => mocks.reduced);
		draw = { querySelectorAll: vi.fn(() => [makeShape(), makeShape()]) };
		filled = {};
		name = {};
		panel = {
			querySelector: vi.fn((selector: string) =>
				selector === "[data-specimen-draw]"
					? draw
					: selector === "[data-specimen-filled]"
						? filled
						: name,
			),
		} as unknown as HTMLButtonElement;
		timeline = {
			to: vi.fn(),
			from: vi.fn(),
			pause: vi.fn(),
			resume: vi.fn(),
		};
		timeline.to.mockReturnValue(timeline);
		timeline.from.mockReturnValue(timeline);
		revert = vi.fn();
		mocks.context.mockImplementation((callback: () => void) => {
			callback();
			return { revert };
		});
		mocks.timeline.mockReturnValue(timeline);
		class ObserverStub {
			constructor(callback: IntersectionObserverCallback) {
				observerCallback = callback;
				mocks.observer = this as unknown as IntersectionObserver;
			}
			observe = mocks.observe;
			disconnect = mocks.disconnect;
		}
		vi.stubGlobal("IntersectionObserver", ObserverStub);
	});

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
		vi.unstubAllGlobals();
	});

	it("builds the drawing timeline with specified literal values and observes once", () => {
		useSpecimenMotion({ current: panel }, true, true, () => {}, true, 0);
		runEffectOnce();

		expect(mocks.effect).toHaveBeenCalledOnce();
		expect(mocks.observe).toHaveBeenCalledOnce();
		expect(mocks.set).toHaveBeenNthCalledWith(
			1,
			expect.any(Object),
			expect.objectContaining({
				stroke: "currentColor",
				strokeWidth: "1.4",
				strokeDasharray: 72,
				strokeDashoffset: 72,
				fillOpacity: 0,
			}),
		);
		expect(mocks.set).toHaveBeenNthCalledWith(
			2,
			expect.any(Object),
			expect.objectContaining({ fillOpacity: 0 }),
		);
		expect(mocks.set).toHaveBeenLastCalledWith(filled, {
			opacity: 0,
			scale: 0.92,
			transformOrigin: "50% 50%",
		});
		expect(timeline.to).toHaveBeenNthCalledWith(1, expect.any(Array), {
			strokeDashoffset: 0,
			duration: 1.1,
			ease: "power2.inOut",
			stagger: 0.12,
		});
		expect(timeline.to).toHaveBeenNthCalledWith(
			2,
			expect.any(Array),
			{ fillOpacity: 1, duration: 0.3 },
			"-=0.2",
		);
		expect(timeline.to).toHaveBeenNthCalledWith(
			3,
			expect.any(Object),
			{ opacity: 0, duration: 0.35, ease: "power2.out" },
			"+=0.15",
		);
		expect(timeline.to).toHaveBeenNthCalledWith(
			4,
			filled,
			{ opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.8)" },
			"<",
		);
		expect(timeline.from).toHaveBeenCalledWith(
			name,
			{ yPercent: 60, opacity: 0, duration: 0.4, ease: "power3.out" },
			0,
		);
		expect(timeline.to).toHaveBeenLastCalledWith(
			filled,
			{ opacity: 0, scale: 1.06, duration: 0.35, ease: "power2.in" },
			"+=1.4",
		);
		const observer = mocks.observer;
		if (!observer) throw new Error("IntersectionObserver was not created");
		observerCallback?.(
			[{ isIntersecting: false } as IntersectionObserverEntry],
			observer,
		);
		expect(timeline.pause).toHaveBeenCalledOnce();
		observerCallback?.(
			[{ isIntersecting: true } as IntersectionObserverEntry],
			observer,
		);
		expect(timeline.resume).toHaveBeenCalledOnce();
	});

	it("prepares paths with fallback length and stroke width only for currentColor fill", () => {
		const missingWidth = makeShape({
			length: 0,
			strokeWidth: null,
			fill: "none",
		});
		missingWidth.getTotalLength = undefined as unknown as () => number;
		const coloredFill = makeShape({ fill: "#fff" });
		draw = { querySelectorAll: () => [missingWidth, coloredFill] };
		useSpecimenMotion({ current: panel }, true, true, () => {});
		runEffectOnce();
		expect(mocks.set).toHaveBeenNthCalledWith(1, missingWidth, {
			stroke: "currentColor",
			strokeWidth: "1.2",
			strokeDasharray: 60,
			strokeDashoffset: 60,
		});
		expect(mocks.set).toHaveBeenNthCalledWith(
			2,
			coloredFill,
			expect.not.objectContaining({ fillOpacity: 0 }),
		);
	});

	it("does not pass an empty shape list to GSAP", () => {
		draw = { querySelectorAll: () => [] };
		useSpecimenMotion({ current: panel }, true, true, () => {});
		runEffectOnce();

		expect(
			timeline.to.mock.calls.some(
				([target]) => Array.isArray(target) && target.length === 0,
			),
		).toBe(false);
	});

	it("pauses for pointer and focus and resumes only when both clear and in view", () => {
		const handlers = useSpecimenMotion(
			{ current: panel },
			true,
			true,
			() => {},
		);
		runEffectOnce();
		const observer = mocks.observer;
		if (!observer) throw new Error("IntersectionObserver was not created");
		handlers.onPointerEnter();
		handlers.onFocus(true);
		handlers.onPointerLeave();
		expect(timeline.pause).toHaveBeenCalledTimes(3);
		expect(timeline.resume).not.toHaveBeenCalled();
		handlers.onBlur();
		expect(timeline.resume).toHaveBeenCalledOnce();
		handlers.onPointerEnter();
		observerCallback?.(
			[{ isIntersecting: false } as IntersectionObserverEntry],
			observer,
		);
		handlers.onPointerLeave();
		expect(timeline.resume).toHaveBeenCalledOnce();
		observerCallback?.(
			[{ isIntersecting: true } as IntersectionObserverEntry],
			observer,
		);
		expect(timeline.resume).toHaveBeenCalledTimes(2);
	});

	it("does not pause on mouse focus", () => {
		const handlers = useSpecimenMotion(
			{ current: panel },
			true,
			true,
			() => {},
		);
		runEffectOnce();
		handlers.onFocus(false);
		expect(timeline.pause).not.toHaveBeenCalled();
		expect(timeline.resume).toHaveBeenCalledOnce();
	});

	it("uses a single-outline fade branch", () => {
		useSpecimenMotion({ current: panel }, true, false, () => {});
		runEffectOnce();
		expect(timeline.to).toHaveBeenLastCalledWith(
			draw,
			{ opacity: 0, duration: 0.35, ease: "power2.in" },
			"+=1.4",
		);
	});

	it("keeps a single DuoTone variant visible without drawing", () => {
		useSpecimenMotion({ current: panel }, false, true, () => {});
		runEffectOnce();
		expect(mocks.set).toHaveBeenCalledWith(filled, {
			opacity: 1,
			scale: 1,
			transformOrigin: "50% 50%",
		});
		expect(timeline.to).toHaveBeenCalledWith(filled, {
			opacity: 1,
			duration: 0,
		});
	});

	it("creates no animation for reduced motion", () => {
		mocks.reduced = true;
		useSpecimenMotion({ current: panel }, true, true, () => {});
		runEffectOnce();
		expect(mocks.timeline).not.toHaveBeenCalled();
		expect(mocks.context).not.toHaveBeenCalled();
		expect(mocks.observe).not.toHaveBeenCalled();
	});

	it("stages the specimen on transition arrival", () => {
		vi.stubGlobal("document", {
			documentElement: {
				dataset: { pageTransitionDirection: "forward" },
				hasAttribute: () => true,
			},
		});
		useSpecimenMotion({ current: panel }, true, true, () => {});
		runEffectOnce();
		expect(mocks.from).toHaveBeenCalledWith(
			panel,
			expect.objectContaining({
				duration: 0.45,
				delay: 0.15,
				ease: "power3.out",
			}),
		);
		expect(mocks.timeline).toHaveBeenCalledWith(
			expect.objectContaining({ delay: 0.15 }),
		);
	});

	it("reverts the context and disconnects the observer on cleanup", () => {
		useSpecimenMotion({ current: panel }, true, true, () => {});
		runEffectOnce();
		cleanup?.();
		cleanup = undefined;
		expect(revert).toHaveBeenCalledOnce();
		expect(mocks.disconnect).toHaveBeenCalledOnce();
	});

	it("creates a fresh timeline for every monotonic cycle, including a one-item order", () => {
		let cycle = 0;
		const advance = () => {
			cycle += 1;
		};
		const ref = { current: panel };
		const renderCycle = (orderLength: number) => {
			cleanup?.();
			const index = cycle % orderLength;
			useSpecimenMotion(ref, true, true, advance, true, cycle);
			runEffectOnce();
			return index;
		};

		expect(renderCycle(1)).toBe(0);
		const firstTimelineCount = mocks.timeline.mock.calls.length;
		completeLatestTimeline();
		expect(cycle).toBe(1);
		expect(renderCycle(1)).toBe(0);
		expect(mocks.timeline).toHaveBeenCalledTimes(firstTimelineCount + 1);

		cycle = 0;
		expect(renderCycle(2)).toBe(0);
		completeLatestTimeline();
		expect(renderCycle(2)).toBe(1);
		completeLatestTimeline();
		expect(renderCycle(2)).toBe(0);
	});
});
