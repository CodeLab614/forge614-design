import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	useRef: vi.fn(() => ({ current: null })),
	gsapSet: vi.fn(),
	gsapTo: vi.fn(),
	gsapFrom: vi.fn(),
	gsapKillTweensOf: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useEffect: mocks.effect,
	useRef: mocks.useRef,
}));
vi.mock("gsap", () => ({
	gsap: {
		set: mocks.gsapSet,
		to: mocks.gsapTo,
		from: mocks.gsapFrom,
		killTweensOf: mocks.gsapKillTweensOf,
		context: (callback: () => void) => {
			callback();
			return { add: (fn: () => void) => fn(), revert: vi.fn() };
		},
	},
}));

import { SHEET_MOTION } from "../constants";
import { useSheetMotion } from "./use-sheet-motion";

describe("useSheetMotion", () => {
	let cleanup: (() => void) | undefined;

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
		vi.clearAllMocks();
	});

	function render(
		phase: "closed" | "opening" | "open" | "closing",
		reducedMotion: boolean,
		panel: HTMLElement | null,
		onOpenComplete = vi.fn(),
		onCloseComplete = vi.fn(),
		stage: HTMLElement | null = null,
	) {
		const scrim = {} as HTMLElement;
		const dock = {} as HTMLElement;
		mocks.effect.mockImplementation(
			(callback: () => undefined | (() => void)) => {
				cleanup = callback() || undefined;
			},
		);
		// biome-ignore lint/correctness/useHookAtTopLevel: Tests mock hook effects to inspect node arrival timing without a DOM renderer.
		useSheetMotion({
			phase,
			reducedMotion,
			panel,
			scrim,
			dock,
			stage,
			onOpenComplete,
			onCloseComplete,
		});
		return { scrim, dock, onOpenComplete, onCloseComplete };
	}

	function panelNode() {
		return { dataset: {} } as HTMLElement;
	}

	it("animates opening with the approved timings", () => {
		const panel = panelNode();
		const { scrim, dock } = render("opening", false, panel);
		const panelTween = mocks.gsapTo.mock.calls.find(
			([node]) => node === panel,
		)?.[1];
		expect(panelTween).toMatchObject({
			...SHEET_MOTION.openPanel,
			overwrite: "auto",
		});
		expect(panelTween).toHaveProperty("onComplete");
		expect(mocks.gsapTo).toHaveBeenCalledWith(scrim, SHEET_MOTION.openScrim);
		expect(mocks.gsapTo).toHaveBeenCalledWith(dock, SHEET_MOTION.dockOut);
		expect(mocks.gsapKillTweensOf).toHaveBeenCalledWith(dock, "y");
		const svg = {} as SVGSVGElement;
		const content = { children: [] } as unknown as HTMLElement;
		const stage = { querySelector: vi.fn(() => svg) } as unknown as HTMLElement;
		mocks.gsapFrom.mockClear();
		mocks.effect.mockImplementation(
			(callback: () => undefined | (() => void)) => {
				cleanup = callback() || undefined;
			},
		);
		useSheetMotion({
			phase: "opening",
			reducedMotion: false,
			panel,
			scrim: {} as HTMLElement,
			dock: {} as HTMLElement,
			content,
			stage,
			onOpenComplete: vi.fn(),
			onCloseComplete: vi.fn(),
		});
		expect(mocks.gsapFrom).toHaveBeenCalledWith(
			content.children,
			expect.objectContaining({ clearProps: "transform,opacity" }),
		);
		expect(mocks.gsapFrom).toHaveBeenCalledWith(
			svg,
			expect.objectContaining({ clearProps: "transform" }),
		);
		expect(stage.querySelector).toHaveBeenCalledWith("[data-base-icon]");
	});

	it("animates closing with the approved timings", () => {
		const panel = panelNode();
		const { scrim, dock, onCloseComplete } = render("closing", false, panel);
		const panelTween = mocks.gsapTo.mock.calls.find(
			([node]) => node === panel,
		)?.[1] as {
			onComplete: () => void;
		};
		expect(panelTween).toMatchObject({
			...SHEET_MOTION.closePanel,
			overwrite: "auto",
		});
		panelTween.onComplete();
		expect(onCloseComplete).toHaveBeenCalledOnce();
		expect(mocks.gsapTo).toHaveBeenCalledWith(scrim, SHEET_MOTION.closeScrim);
		expect(mocks.gsapTo).toHaveBeenCalledWith(dock, SHEET_MOTION.dockIn);
	});

	it("sets state directly when reduced motion is requested", () => {
		const panel = panelNode();
		const { onOpenComplete } = render("opening", true, panel);
		expect(mocks.gsapSet).toHaveBeenCalledWith(panel, { x: 0 });
		expect(mocks.gsapTo).not.toHaveBeenCalled();
		expect(onOpenComplete).toHaveBeenCalledOnce();
	});

	it("finishes reduced-motion closing immediately", () => {
		const panel = panelNode();
		const { onCloseComplete } = render("closing", true, panel);
		expect(mocks.gsapTo).not.toHaveBeenCalled();
		expect(onCloseComplete).toHaveBeenCalledOnce();
	});

	it("waits for the portal panel node when it appears after the first render", () => {
		render("opening", false, null);
		mocks.gsapTo.mockClear();
		render("opening", false, panelNode());
		expect(mocks.gsapTo).toHaveBeenCalledTimes(3);
	});
});
