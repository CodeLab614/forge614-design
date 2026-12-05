import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockSyncExternalStore = vi.hoisted(() => vi.fn());
const mockUseCallback = vi.hoisted(() =>
	vi.fn((callback: unknown) => callback),
);

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useCallback: mockUseCallback,
	useSyncExternalStore: mockSyncExternalStore,
}));

import { useStoredChoice } from "./use-stored-choice";

describe("useStoredChoice", () => {
	afterEach(() => {
		Reflect.deleteProperty(globalThis, "window");
		vi.clearAllMocks();
	});

	it("uses the default as the server snapshot", () => {
		mockSyncExternalStore.mockImplementation(
			(_subscribe, _getSnapshot, getServerSnapshot) => getServerSnapshot(),
		);
		expect(useStoredChoice("platform", "web", ["web", "react-native"])[0]).toBe(
			"web",
		);
	});

	it("reads and writes the remembered value", () => {
		const values = new Map([["platform", "react-native"]]);
		const listeners = new Set<(event: StorageEvent) => void>();
		Object.defineProperty(globalThis, "window", {
			configurable: true,
			value: {
				localStorage: {
					getItem: (key: string) => values.get(key) ?? null,
					setItem: (key: string, value: string) => values.set(key, value),
				},
				addEventListener: (
					_event: string,
					listener: (event: StorageEvent) => void,
				) => listeners.add(listener),
				removeEventListener: (
					_event: string,
					listener: (event: StorageEvent) => void,
				) => listeners.delete(listener),
			},
		});
		mockSyncExternalStore.mockImplementation((_subscribe, getSnapshot) =>
			getSnapshot(),
		);
		const [choice, setChoice] = useStoredChoice("platform", "web", [
			"web",
			"react-native",
		]);
		expect(choice).toBe("react-native");
		const [subscribe] = mockSyncExternalStore.mock.calls.at(-1) as [
			(listener: () => void) => () => void,
			unknown,
			unknown,
		];
		const subscriber = vi.fn();
		const unsubscribe = subscribe(subscriber);
		setChoice("web");
		expect(values.get("platform")).toBe("web");
		expect(subscriber).toHaveBeenCalledTimes(1);
		for (const listener of listeners)
			listener({ key: "platform" } as StorageEvent);
		expect(subscriber).toHaveBeenCalledTimes(2);
		unsubscribe();
		expect(listeners.size).toBe(0);
	});

	it("prefers the in-memory choice when writing storage fails but reading succeeds", () => {
		const listeners = new Set<(event: StorageEvent) => void>();
		Object.defineProperty(globalThis, "window", {
			configurable: true,
			value: {
				localStorage: {
					getItem: () => "web",
					setItem: () => {
						throw new DOMException("Quota exceeded", "QuotaExceededError");
					},
				},
				addEventListener: (
					_event: string,
					listener: (event: StorageEvent) => void,
				) => listeners.add(listener),
				removeEventListener: (
					_event: string,
					listener: (event: StorageEvent) => void,
				) => listeners.delete(listener),
			},
		});
		mockSyncExternalStore.mockImplementation((_subscribe, getSnapshot) =>
			getSnapshot(),
		);
		const [choice, setChoice] = useStoredChoice("quota-platform", "web", [
			"web",
			"react-native",
		]);
		expect(choice).toBe("web");
		const [, getSnapshot] = mockSyncExternalStore.mock.calls.at(-1) as [
			unknown,
			() => string,
		];
		setChoice("react-native");
		expect(getSnapshot()).toBe("react-native");
	});

	it("keeps choices in memory and notifies when storage throws", () => {
		Object.defineProperty(globalThis, "window", {
			configurable: true,
			value: {
				localStorage: {
					getItem: () => {
						throw new Error("blocked");
					},
					setItem: () => {
						throw new Error("blocked");
					},
				},
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
			},
		});
		mockSyncExternalStore.mockImplementation((_subscribe, getSnapshot) =>
			getSnapshot(),
		);
		const [choice, setChoice] = useStoredChoice("fallback-pm", "bun", [
			"bun",
			"pnpm",
			"npm",
			"yarn",
		]);
		expect(choice).toBe("bun");
		const [subscribe, getSnapshot] = mockSyncExternalStore.mock.calls.at(
			-1,
		) as [(listener: () => void) => () => void, () => string];
		const subscriber = vi.fn();
		const unsubscribe = subscribe(subscriber);
		setChoice("pnpm");
		expect(subscriber).toHaveBeenCalledOnce();
		expect(getSnapshot()).toBe("pnpm");
		unsubscribe();
	});
});
