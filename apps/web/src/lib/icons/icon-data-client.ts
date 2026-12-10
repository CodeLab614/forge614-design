"use client";

import { ICON_DATA_VERSION } from "../../../../../packages/icons/src/generated/icon-data-version";
import type { IconDataSource } from "./icon-data";

const BATCH_SIZE = 80;
const MAX_CONCURRENT_BATCHES = 2;
const RETRY_DELAYS = [400, 1_200, 3_000];
const COOLDOWN_MS = 15_000;
const cache = new Map<string, IconDataSource>();
const listeners = new Map<string, Set<() => void>>();
const versionListeners = new Set<() => void>();
const cooldownListeners = new Set<() => void>();
const pending = new Set<string>();
const inflight = new Set<string>();
const failed = new Set<string>();
let activeBatches = 0;
let scheduled = false;
let cooldownUntil = 0;
let cooldownTimer: ReturnType<typeof setTimeout> | undefined;
let dataVersion = ICON_DATA_VERSION;
let dataVersionRevision = 0;

export function subscribeIconData(
	id: string,
	listener: () => void,
): () => void {
	const subscribers = listeners.get(id) ?? new Set<() => void>();
	subscribers.add(listener);
	listeners.set(id, subscribers);
	return () => {
		subscribers.delete(listener);
		if (subscribers.size === 0) listeners.delete(id);
	};
}

export function subscribeIconDataCooldown(listener: () => void): () => void {
	cooldownListeners.add(listener);
	return () => cooldownListeners.delete(listener);
}

export function subscribeIconDataVersion(listener: () => void): () => void {
	versionListeners.add(listener);
	return () => versionListeners.delete(listener);
}

export function getIconDataVersionSnapshot(): number {
	return dataVersionRevision;
}

export function getCachedIconData(id: string): IconDataSource | undefined {
	return cache.get(id);
}

export function requestIconData(id: string): void {
	if (Date.now() < cooldownUntil) return;
	if (cache.has(id) || failed.has(id) || inflight.has(id) || pending.has(id))
		return;
	pending.add(id);
	schedulePump();
}

function schedulePump(): void {
	if (scheduled || Date.now() < cooldownUntil || pending.size === 0) return;
	scheduled = true;
	queueMicrotask(() => {
		scheduled = false;
		pump();
	});
}

function pump(): void {
	while (
		activeBatches < MAX_CONCURRENT_BATCHES &&
		pending.size > 0 &&
		Date.now() >= cooldownUntil
	) {
		const ids = [...pending].slice(0, BATCH_SIZE);
		for (const id of ids) {
			pending.delete(id);
			inflight.add(id);
		}
		activeBatches += 1;
		void fetchBatch(ids).finally(() => {
			for (const id of ids) inflight.delete(id);
			activeBatches -= 1;
			schedulePump();
		});
	}
}

async function fetchBatch(ids: readonly string[]): Promise<void> {
	let versionRefreshes = 0;
	for (let retry = 0; ; retry += 1) {
		try {
			const query = new URLSearchParams({ v: dataVersion, ids: ids.join(",") });
			const response = await fetch(`/icon-data?${query}`);
			if (response.status === 400) {
				failedIds(ids);
				return;
			}
			if (response.status === 404) {
				let error: { readonly currentVersion?: string };
				try {
					error = (await response.json()) as {
						readonly currentVersion?: string;
					};
				} catch {
					failedIds(ids);
					return;
				}
				if (
					error.currentVersion &&
					error.currentVersion !== dataVersion &&
					versionRefreshes < 2
				) {
					dataVersion = error.currentVersion;
					dataVersionRevision += 1;
					cache.clear();
					failed.clear();
					for (const listener of versionListeners) listener();
					for (const subscribers of listeners.values())
						for (const listener of subscribers) listener();
					versionRefreshes += 1;
					continue;
				}
				failedIds(ids);
				return;
			}
			if (!response.ok)
				throw new Error(`Icon data request failed: ${response.status}`);

			const payload = (await response.json()) as {
				readonly data: Readonly<Record<string, IconDataSource>>;
			};
			for (const [id, source] of Object.entries(payload.data)) {
				cache.set(id, source);
				for (const listener of listeners.get(id) ?? []) listener();
			}
			return;
		} catch {
			if (Date.now() < cooldownUntil) return;
			if (retry < RETRY_DELAYS.length) {
				const delay = RETRY_DELAYS[retry] ?? RETRY_DELAYS.at(-1) ?? 0;
				await new Promise((resolve) =>
					setTimeout(resolve, delay * (0.7 + Math.random() * 0.6)),
				);
				continue;
			}
			startCooldown();
			return;
		}
	}
}

function failedIds(ids: readonly string[]): void {
	for (const id of ids) failed.add(id);
}

function startCooldown(): void {
	if (cooldownTimer) clearTimeout(cooldownTimer);
	cooldownUntil = Date.now() + COOLDOWN_MS;
	cooldownTimer = setTimeout(() => {
		cooldownTimer = undefined;
		cooldownUntil = 0;
		for (const listener of cooldownListeners) listener();
		schedulePump();
	}, COOLDOWN_MS);
}
