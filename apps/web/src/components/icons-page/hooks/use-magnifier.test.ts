import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { magnifierScale } from "../helpers/magnifier-scale";
import { useMagnifier } from "./use-magnifier";

const mocks = vi.hoisted(() => ({
	effect: vi.fn(),
	useRef: vi.fn((current: unknown) => ({ current })),
	reduced: false,
	quickTo: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useEffect: mocks.effect,
	useRef: mocks.useRef,
	useSyncExternalStore: () => mocks.reduced,
}));

vi.mock("gsap", () => ({
	gsap: {
		quickTo: mocks.quickTo,
		context: (callback: () => void) => {
			callback();
			return { add: (fn: () => void) => fn(), revert: vi.fn() };
		},
		killTweensOf: vi.fn(),
	},
}));

function makeNode(rect: Partial<DOMRect>) {
	return {
		isConnected: true,
		getBoundingClientRect: () => ({
			left: 0,
			top: 0,
			right: 20,
			bottom: 20,
			...rect,
		}),
	} as HTMLElement;
}

function pointerEvent(type: string, x = 10, y = 10) {
	const event = new Event(type);
	Object.assign(event, { pointerType: "mouse", clientX: x, clientY: y });
	return event;
}

describe("useMagnifier", () => {
	let grid: EventTarget & {
		querySelectorAll: () => HTMLElement[];
	};
	let nodes: HTMLElement[];
	let frames: Map<number, FrameRequestCallback>;
	let nextFrame: number;
	let windowTarget: EventTarget;
	let pointerMedia: EventTarget & { matches: boolean };
	let cleanup: (() => void) | undefined;
	let resizeDisconnect: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		vi.clearAllMocks();
		mocks.reduced = false;
		mocks.effect.mockImplementation((callback: () => () => void) => {
			cleanup = callback();
		});
		nodes = [
			makeNode({ left: 0, top: 0, right: 20, bottom: 20 }),
			makeNode({ left: 210, top: 0, right: 230, bottom: 20 }),
		];
		grid = Object.assign(new EventTarget(), {
			querySelectorAll: () => nodes,
		});
		frames = new Map();
		nextFrame = 1;
		windowTarget = new EventTarget();
		pointerMedia = Object.assign(new EventTarget(), { matches: true });
		resizeDisconnect = vi.fn();
		class ResizeObserverStub {
			observe() {}
			disconnect = resizeDisconnect;
		}
		vi.stubGlobal(
			"window",
			Object.assign(windowTarget, { matchMedia: () => pointerMedia }),
		);
		vi.stubGlobal("ResizeObserver", ResizeObserverStub);
		vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
			const id = nextFrame++;
			frames.set(id, callback);
			return id;
		});
		vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
		mocks.quickTo.mockImplementation((node: HTMLElement) =>
			vi.fn((scale: number) => {
				(node as HTMLElement & { appliedScale?: number }).appliedScale = scale;
			}),
		);
	});

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
		vi.unstubAllGlobals();
	});

	it("applies magnifier scale by each glyph's distance on pointer movement", () => {
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		grid.dispatchEvent(pointerEvent("pointermove", 10, 10));
		const [id, callback] = [...frames.entries()][0];
		frames.delete(id);
		callback(0);
		expect(
			(nodes[0] as HTMLElement & { appliedScale?: number }).appliedScale,
		).toBe(magnifierScale(0));
		expect(
			(nodes[1] as HTMLElement & { appliedScale?: number }).appliedScale,
		).toBe(magnifierScale(200));
	});

	it("returns every glyph to scale 1 on pointer leave", () => {
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		grid.dispatchEvent(pointerEvent("pointermove"));
		const [id, callback] = [...frames.entries()][0];
		frames.delete(id);
		callback(0);
		grid.dispatchEvent(pointerEvent("pointerleave"));
		const setters = mocks.quickTo.mock.results.map((result) => result.value);
		for (const setter of setters) expect(setter).toHaveBeenCalledWith(1);
	});

	it("removes pointer and scroll listeners and cancels a pending frame", () => {
		const removeGrid = vi.spyOn(grid, "removeEventListener");
		const removeWindow = vi.spyOn(windowTarget, "removeEventListener");
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		grid.dispatchEvent(pointerEvent("pointermove"));
		const pending = [...frames.keys()][0];
		cleanup?.();
		expect(removeGrid).toHaveBeenCalledWith(
			"pointermove",
			expect.any(Function),
		);
		expect(removeGrid).toHaveBeenCalledWith(
			"pointerleave",
			expect.any(Function),
		);
		expect(removeWindow).toHaveBeenCalledWith("scroll", expect.any(Function));
		expect(frames.has(pending)).toBe(false);
	});

	it("measures replacement nodes on the next pointer move", () => {
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		const replacement = makeNode({ left: 50, top: 50, right: 70, bottom: 70 });
		nodes = [replacement];
		grid.dispatchEvent(pointerEvent("pointermove", 60, 60));
		const [id, callback] = [...frames.entries()][0];
		frames.delete(id);
		callback(0);
		expect(mocks.quickTo).toHaveBeenCalledWith(
			replacement,
			"scaleX",
			expect.any(Object),
		);
		expect(mocks.quickTo).toHaveBeenCalledWith(
			replacement,
			"scaleY",
			expect.any(Object),
		);
		expect(
			(replacement as HTMLElement & { appliedScale?: number }).appliedScale,
		).toBe(magnifierScale(0));
	});

	it("does not schedule a scroll measurement until a pointer is over the grid", () => {
		const addWindow = vi.spyOn(windowTarget, "addEventListener");
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		const scroll = addWindow.mock.calls.find(
			([event]) => event === "scroll",
		)?.[1];
		if (!scroll) throw new Error("Scroll listener was not attached");
		windowTarget.dispatchEvent(new Event("scroll"));
		expect(frames.size).toBe(0);
		grid.dispatchEvent(pointerEvent("pointermove"));
		windowTarget.dispatchEvent(new Event("scroll"));
		expect(frames.size).toBe(1);
	});

	it("does not activate for reduced motion or coarse pointers", () => {
		mocks.reduced = true;
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		expect(mocks.quickTo).not.toHaveBeenCalled();
		cleanup = undefined;
		mocks.reduced = false;
		pointerMedia.matches = false;
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		expect(mocks.quickTo).not.toHaveBeenCalled();
	});

	it("updates when the fine pointer media query changes", () => {
		useMagnifier({ current: grid as unknown as HTMLDivElement });
		pointerMedia.matches = false;
		pointerMedia.dispatchEvent(new Event("change"));
		grid.dispatchEvent(pointerEvent("pointermove"));
		expect([...frames.values()]).toHaveLength(0);
		pointerMedia.matches = true;
		pointerMedia.dispatchEvent(new Event("change"));
		grid.dispatchEvent(pointerEvent("pointermove"));
		expect([...frames.values()]).toHaveLength(1);
	});
});
