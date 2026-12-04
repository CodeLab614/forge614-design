import type * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useReducedMotion } from "./use-reduced-motion";

// Captures the store callbacks so the test can drive them without a DOM renderer.
const hookState = vi.hoisted(() => ({
	subscribe: undefined as ((onChange: () => void) => () => void) | undefined,
	getSnapshot: undefined as (() => boolean) | undefined,
	getServerSnapshot: undefined as (() => boolean) | undefined,
}));

vi.mock("react", async (importOriginal) => {
	const actual = await importOriginal<typeof React>();
	return {
		...actual,
		useSyncExternalStore: (
			subscribe: (onChange: () => void) => () => void,
			getSnapshot: () => boolean,
			getServerSnapshot: () => boolean,
		) => {
			hookState.subscribe = subscribe;
			hookState.getSnapshot = getSnapshot;
			hookState.getServerSnapshot = getServerSnapshot;
			return getSnapshot();
		},
	};
});

/** Calls the hook through a component-shaped function. */
function Harness() {
	return useReducedMotion();
}

describe("useReducedMotion", () => {
	beforeEach(() => {
		hookState.subscribe = undefined;
	});

	it("reads the reduced-motion media query, subscribes to it and is false on the server", () => {
		const addEventListener = vi.fn();
		const removeEventListener = vi.fn();
		const query = vi.fn((q: string) => ({
			matches: true,
			media: q,
			addEventListener,
			removeEventListener,
		}));
		vi.stubGlobal("window", { matchMedia: query });

		expect(Harness()).toBe(true);
		expect(query).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");

		const onChange = vi.fn();
		const unsubscribe = hookState.subscribe?.(onChange);
		expect(addEventListener).toHaveBeenCalledWith("change", onChange);
		unsubscribe?.();
		expect(removeEventListener).toHaveBeenCalledWith("change", onChange);

		expect(hookState.getServerSnapshot?.()).toBe(false);
	});
});
