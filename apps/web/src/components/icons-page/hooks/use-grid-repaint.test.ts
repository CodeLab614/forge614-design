import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	useRef: vi.fn((current: unknown) => ({ current })),
	reduced: false,
	from: vi.fn(),
	context: vi.fn(),
	revert: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useLayoutEffect: mocks.effect,
	useRef: mocks.useRef,
	useSyncExternalStore: () => mocks.reduced,
}));

vi.mock("gsap", () => ({
	gsap: {
		from: mocks.from,
		context: (callback: () => void) => {
			callback();
			return { revert: mocks.revert };
		},
	},
}));

import { useGridRepaint } from "./use-grid-repaint";

describe("useGridRepaint", () => {
	let cleanup: (() => void) | undefined;
	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
		mocks.reduced = false;
		vi.clearAllMocks();
	});

	function useGridRepaintHook(
		ref: { current: HTMLDivElement | null },
		variant: "Fill" | "Outline",
	) {
		mocks.effect.mockImplementation(
			(callback: () => (() => void) | undefined) => {
				cleanup = callback();
			},
		);
		useGridRepaint(ref, variant);
	}

	it("repaints glyph SVGs on variant changes and reverts the context", () => {
		const glyph = {};
		const grid = {
			querySelectorAll: vi.fn(() => [glyph]),
		} as unknown as HTMLDivElement;
		const ref = { current: grid };
		const previousVariant = { current: "Fill" };
		mocks.useRef.mockReturnValue(previousVariant);
		useGridRepaintHook(ref, "Fill");
		useGridRepaintHook(ref, "Outline");
		expect(mocks.from).toHaveBeenCalledWith([glyph], {
			scale: 0.6,
			opacity: 0,
			duration: 0.45,
			ease: "back.out(2)",
			stagger: { each: 0.008, grid: "auto", from: "center" },
			clearProps: "transform,opacity",
		});
		cleanup?.();
		expect(mocks.revert).toHaveBeenCalledOnce();
	});

	it("does not animate when reduced motion is enabled", () => {
		mocks.reduced = true;
		const ref = {
			current: { querySelectorAll: () => [] } as unknown as HTMLDivElement,
		};
		useGridRepaintHook(ref, "Fill");
		useGridRepaintHook(ref, "Outline");
		expect(mocks.from).not.toHaveBeenCalled();
	});
});
