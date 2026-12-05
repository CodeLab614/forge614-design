import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useColorDrag } from "./use-color-drag";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	useRef: vi.fn((current: unknown) => ({ current })),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useEffect: mocks.effect,
	useRef: mocks.useRef,
}));

function pointerEvent(type: string, values: Record<string, number> = {}) {
	const event = new Event(type, { bubbles: true });
	Object.assign(event, { pointerId: 1, clientX: 0, clientY: 0, ...values });
	return event;
}

function keyEvent(key: string, shiftKey = false) {
	const event = new Event("keydown", { bubbles: true, cancelable: true });
	Object.assign(event, { key, shiftKey });
	return event;
}

describe("useColorDrag", () => {
	let saturationBrightness: HTMLElement;
	let hue: HTMLElement;
	let changes: Array<{ h: number; s: number; v: number }>;
	let cleanup: (() => void) | undefined;

	beforeEach(() => {
		changes = [];
		mocks.effect.mockImplementation((callback: () => () => void) => {
			cleanup = callback();
		});
		saturationBrightness = Object.assign(new EventTarget(), {
			getBoundingClientRect: () => ({
				left: 10,
				top: 20,
				width: 100,
				height: 100,
			}),
			setPointerCapture: vi.fn(),
		}) as unknown as HTMLElement;
		hue = Object.assign(new EventTarget(), {
			getBoundingClientRect: () => ({
				left: 10,
				top: 20,
				width: 100,
				height: 14,
			}),
			setPointerCapture: vi.fn(),
		}) as unknown as HTMLElement;
	});

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
		vi.clearAllMocks();
	});

	it("updates saturation and brightness by captured pointer drag within bounds", () => {
		useColorDrag(
			saturationBrightness as unknown as HTMLDivElement,
			hue as unknown as HTMLDivElement,
			{ h: 120, s: 0.2, v: 0.3 },
			(value) => changes.push(value),
		);
		saturationBrightness.dispatchEvent(
			pointerEvent("pointerdown", { clientX: 60, clientY: 45 }),
		);
		saturationBrightness.dispatchEvent(
			pointerEvent("pointermove", { clientX: 150, clientY: -20 }),
		);
		expect(saturationBrightness.setPointerCapture).toHaveBeenCalledWith(1);
		expect(changes.at(-1)).toEqual({ h: 120, s: 1, v: 1 });
	});

	it("updates hue with arrow keys and shift steps while clamping to the hue range", () => {
		useColorDrag(
			saturationBrightness as unknown as HTMLDivElement,
			hue as unknown as HTMLDivElement,
			{ h: 358, s: 0.4, v: 0.6 },
			(value) => changes.push(value),
		);
		const arrow = keyEvent("ArrowRight");
		hue.dispatchEvent(arrow);
		hue.dispatchEvent(keyEvent("ArrowRight", true));
		expect(changes.map(({ h }) => h)).toEqual([359, 359.9]);
		expect(changes.at(-1)?.s).toBe(0.4);
		expect(changes.at(-1)?.v).toBe(0.6);
	});

	it("updates saturation and brightness with arrow keys and hue by pointer drag", () => {
		useColorDrag(
			saturationBrightness as unknown as HTMLDivElement,
			hue as unknown as HTMLDivElement,
			{ h: 120, s: 0.4, v: 0.6 },
			(value) => changes.push(value),
		);
		saturationBrightness.dispatchEvent(keyEvent("ArrowRight"));
		saturationBrightness.dispatchEvent(keyEvent("ArrowUp", true));
		hue.dispatchEvent(pointerEvent("pointerdown", { clientX: 60 }));
		expect(changes[0]).toEqual({ h: 120, s: 0.41, v: 0.6 });
		expect(changes[1]).toEqual({ h: 120, s: 0.41, v: 0.7 });
		expect(changes[2]).toEqual({ h: 180, s: 0.41, v: 0.7 });
	});

	it("attaches listeners when picker nodes appear after the first render", () => {
		useColorDrag(null, null, { h: 120, s: 0.4, v: 0.6 }, (value) =>
			changes.push(value),
		);
		useColorDrag(
			saturationBrightness as unknown as HTMLDivElement,
			hue as unknown as HTMLDivElement,
			{ h: 120, s: 0.4, v: 0.6 },
			(value) => changes.push(value),
		);
		saturationBrightness.dispatchEvent(
			pointerEvent("pointerdown", { clientX: 60, clientY: 45 }),
		);
		hue.dispatchEvent(keyEvent("ArrowRight"));
		expect(changes).toEqual([
			{ h: 120, s: 0.5, v: 0.75 },
			{ h: 121, s: 0.5, v: 0.75 },
		]);
	});
});
