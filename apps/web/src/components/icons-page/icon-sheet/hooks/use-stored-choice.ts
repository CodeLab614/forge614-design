"use client";

import { useCallback, useSyncExternalStore } from "react";

const listenersByKey = new Map<string, Set<() => void>>();
const memoryChoices = new Map<string, string>();

function notify(key: string) {
	listenersByKey.get(key)?.forEach((listener) => {
		listener();
	});
}

function subscribe(key: string, listener: () => void) {
	const listeners = listenersByKey.get(key) ?? new Set<() => void>();
	listeners.add(listener);
	listenersByKey.set(key, listeners);
	const onStorage = (event: StorageEvent) => {
		if (event.key === key || event.key === null) listener();
	};
	window.addEventListener("storage", onStorage);
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) listenersByKey.delete(key);
		window.removeEventListener("storage", onStorage);
	};
}

export function useStoredChoice<T extends string>(
	key: string,
	defaultValue: T,
	allowed: readonly T[],
): readonly [T, (value: T) => void] {
	const getSnapshot = () => {
		const memoryValue = memoryChoices.get(key);
		if (allowed.includes(memoryValue as T)) return memoryValue as T;
		try {
			const value = window.localStorage.getItem(key);
			return allowed.includes(value as T) ? (value as T) : defaultValue;
		} catch {
			const value = memoryChoices.get(key);
			return allowed.includes(value as T) ? (value as T) : defaultValue;
		}
	};
	const subscribeToKey = useCallback(
		(listener: () => void) => subscribe(key, listener),
		[key],
	);
	const value = useSyncExternalStore(
		subscribeToKey,
		getSnapshot,
		() => defaultValue,
	);
	const setValue = (next: T) => {
		try {
			window.localStorage.setItem(key, next);
		} catch {
			memoryChoices.set(key, next);
		}
		notify(key);
	};
	return [value, setValue] as const;
}
