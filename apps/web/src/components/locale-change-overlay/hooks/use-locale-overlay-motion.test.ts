import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCALE_OVERLAY_MOTION } from "../constants";
import { useLocaleOverlayMotion as runLocaleOverlayMotion } from "./use-locale-overlay-motion";

const mocks = vi.hoisted(() => ({
	effects: [] as Array<{
		callback: () => undefined | (() => void);
		deps: readonly unknown[];
		cleanup?: () => void;
	}>,
	previous: [] as Array<readonly unknown[]>,
	refValues: [] as Array<{ current: unknown }>,
	refCursor: 0,
	stateValue: false,
	setState: vi.fn((value: boolean) => {
		mocks.stateValue = value;
	}),
	context: vi.fn(),
	add: vi.fn(),
	fromTo: vi.fn(),
	to: vi.fn(),
	set: vi.fn(),
	revert: vi.fn(),
	kill: vi.fn(),
	reducedMotion: false,
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useLayoutEffect: (
		callback: () => undefined | (() => void),
		deps: readonly unknown[],
	) => {
		mocks.effects.push({ callback, deps });
	},
	useState: (initial: boolean) => [mocks.stateValue || initial, mocks.setState],
	useRef: (initial: unknown) => {
		const index = mocks.refCursor++;
		if (!mocks.refValues[index]) mocks.refValues[index] = { current: initial };
		return mocks.refValues[index];
	},
}));

vi.mock("gsap", () => ({
	gsap: {
		context: mocks.context,
		fromTo: mocks.fromTo,
		to: mocks.to,
		set: mocks.set,
	},
	default: {},
}));

vi.mock("../../../hooks/use-reduced-motion", () => ({
	useReducedMotion: () => mocks.reducedMotion,
}));

function createHarness(initialActive: boolean) {
	const root = {} as HTMLDivElement;
	const card = {} as HTMLElement;
	const spinner = {} as SVGSVGElement;
	const refs = {
		root: { current: root },
		card: { current: card },
		spinner: { current: spinner },
	};
	let mounted = false;
	let previousEffects: Array<{
		deps: readonly unknown[];
		cleanup?: () => void;
	}> = [];

	function render(active: boolean) {
		mocks.effects = [];
		mocks.refCursor = 0;
		runLocaleOverlayMotion(refs.root, active, {
			card: refs.card,
			spinner: refs.spinner,
		});
		const effects = mocks.effects;
		for (let index = 0; index < effects.length; index += 1) {
			const effect = effects[index];
			const previous = previousEffects[index];
			const changed =
				!mounted ||
				previous.deps.length !== effect.deps.length ||
				effect.deps.some(
					(dep, depIndex) => !Object.is(dep, previous.deps[depIndex]),
				);
			if (changed) {
				previous?.cleanup?.();
				effect.cleanup = effect.callback() || undefined;
			} else {
				effect.cleanup = previous.cleanup;
			}
		}
		previousEffects = effects.map(({ deps, cleanup }) => ({ deps, cleanup }));
		mounted = true;
		return effects;
	}

	function unmount() {
		for (const effect of previousEffects) effect.cleanup?.();
	}

	return { refs, render, unmount, initialActive };
}

describe("useLocaleOverlayMotion", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(0);
		vi.clearAllMocks();
		mocks.effects = [];
		mocks.previous = [];
		mocks.refValues = [];
		mocks.refCursor = 0;
		mocks.stateValue = false;
		mocks.reducedMotion = false;
		mocks.context.mockImplementation(() => ({
			add: mocks.add,
			revert: mocks.revert,
		}));
		mocks.add.mockImplementation(
			(_name: string, callback: () => void) => callback,
		);
		mocks.to.mockReturnValue({ kill: mocks.kill });
	});

	afterEach(() => vi.useRealTimers());

	it("animates the veil, card and rotation with the specified values", () => {
		const harness = createHarness(true);
		harness.render(true);
		const { root, card, spinner } = harness.refs;

		expect(mocks.fromTo).toHaveBeenNthCalledWith(
			1,
			root.current,
			{ opacity: 0 },
			LOCALE_OVERLAY_MOTION.veilIn,
		);
		expect(mocks.fromTo).toHaveBeenNthCalledWith(
			2,
			card.current,
			LOCALE_OVERLAY_MOTION.cardIn.from,
			LOCALE_OVERLAY_MOTION.cardIn.to,
		);
		expect(mocks.to).toHaveBeenCalledWith(
			spinner.current,
			LOCALE_OVERLAY_MOTION.spinner,
		);
	});

	it("starts fading out at 450 ms when it becomes inactive at 100 ms", () => {
		const harness = createHarness(true);
		harness.render(true);
		vi.advanceTimersByTime(100);
		harness.render(false);
		vi.advanceTimersByTime(349);
		expect(mocks.add).not.toHaveBeenCalledWith("exit", expect.any(Function));
		vi.advanceTimersByTime(1);
		expect(mocks.add).toHaveBeenCalledWith("exit", expect.any(Function));
		expect(mocks.to).toHaveBeenLastCalledWith(
			harness.refs.root.current,
			expect.objectContaining(LOCALE_OVERLAY_MOTION.veilOut),
		);
	});

	it("cancels the scheduled exit when activity resumes", () => {
		const harness = createHarness(true);
		harness.render(true);
		vi.advanceTimersByTime(100);
		harness.render(false);
		vi.advanceTimersByTime(200);
		harness.render(true);
		vi.advanceTimersByTime(500);
		expect(mocks.add).not.toHaveBeenCalledWith("exit", expect.any(Function));
		expect(mocks.to).toHaveBeenCalledWith(
			harness.refs.spinner.current,
			LOCALE_OVERLAY_MOTION.spinner,
		);
	});

	it("kills an exit fade when activity resumes during the fade", () => {
		const harness = createHarness(true);
		harness.render(true);
		vi.advanceTimersByTime(450);
		harness.render(false);
		vi.advanceTimersByTime(0);
		expect(mocks.to).toHaveBeenLastCalledWith(
			harness.refs.root.current,
			expect.objectContaining(LOCALE_OVERLAY_MOTION.veilOut),
		);
		harness.render(true);
		expect(mocks.kill).toHaveBeenCalled();
		expect(mocks.setState).toHaveBeenCalledWith(true);
	});

	it("reverts its single context and kills rotation when unmounted", () => {
		const harness = createHarness(true);
		harness.render(true);
		harness.unmount();
		expect(mocks.context).toHaveBeenCalledTimes(1);
		expect(mocks.revert).toHaveBeenCalledOnce();
		expect(mocks.kill).toHaveBeenCalledOnce();
	});

	it("uses fixed states without rotation when motion is reduced", () => {
		mocks.reducedMotion = true;
		const harness = createHarness(true);
		harness.render(true);
		expect(mocks.set).toHaveBeenCalledWith(harness.refs.root.current, {
			opacity: 1,
		});
		expect(mocks.set).toHaveBeenCalledWith(harness.refs.card.current, {
			y: 0,
			scale: 1,
			opacity: 1,
		});
		expect(mocks.to).not.toHaveBeenCalled();
		expect(mocks.fromTo).not.toHaveBeenCalled();
	});
});
