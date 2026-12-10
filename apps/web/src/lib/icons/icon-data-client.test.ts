import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IconDataSource } from "./icon-data";

const source: IconDataSource = {
	geometry: { viewBox: "0 0 24 24", shapes: [] },
	color: "#000000",
};

async function flushMicrotasks(): Promise<void> {
	for (let index = 0; index < 8; index += 1) await Promise.resolve();
}

describe("icon data client", () => {
	let client: typeof import("./icon-data-client");

	beforeEach(async () => {
		vi.resetModules();
		vi.useFakeTimers();
		vi.spyOn(Math, "random").mockReturnValue(0.5);
		client = await import("./icon-data-client");
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it("keeps at most two batches in flight", async () => {
		let active = 0;
		let maximum = 0;
		const fetchMock = vi.fn<typeof fetch>(async () => {
			active += 1;
			maximum = Math.max(maximum, active);
			await new Promise((resolve) => setTimeout(resolve, 20));
			active -= 1;
			return Response.json({ data: {} });
		});
		vi.stubGlobal("fetch", fetchMock);

		for (let index = 0; index < 240; index += 1)
			client.requestIconData(`concurrency-${index}`);
		await vi.runAllTimersAsync();

		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(maximum).toBe(2);
	});

	it("bounds retries and holds all requests during the global cooldown", async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValue(Response.json({}, { status: 503 }));
		vi.stubGlobal("fetch", fetchMock);

		client.requestIconData("offline-fill");
		await vi.advanceTimersByTimeAsync(5_000);
		expect(fetchMock).toHaveBeenCalledTimes(4);

		client.requestIconData("visible-after-cooldown-fill");
		await vi.advanceTimersByTimeAsync(14_599);
		expect(fetchMock).toHaveBeenCalledTimes(4);
		await vi.advanceTimersByTimeAsync(1);
		client.requestIconData("visible-after-cooldown-fill");
		await flushMicrotasks();
		expect(fetchMock).toHaveBeenCalledTimes(5);
	});

	it("does not retry a bad request", async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValue(Response.json({}, { status: 400 }));
		vi.stubGlobal("fetch", fetchMock);

		client.requestIconData("invalid-fill");
		await vi.runAllTimersAsync();
		client.requestIconData("invalid-fill");
		await vi.runAllTimersAsync();

		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("clears data cached under the previous version", async () => {
		let finishRefresh: ((response: Response) => void) | undefined;
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(Response.json({ data: { "cached-fill": source } }))
			.mockResolvedValueOnce(
				Response.json({ currentVersion: "next-version" }, { status: 404 }),
			)
			.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						finishRefresh = resolve;
					}),
			);
		vi.stubGlobal("fetch", fetchMock);

		client.requestIconData("cached-fill");
		await flushMicrotasks();
		expect(client.getCachedIconData("cached-fill")).toEqual(source);

		client.requestIconData("refresh-fill");
		await flushMicrotasks();
		expect(finishRefresh).toBeTypeOf("function");
		expect(client.getCachedIconData("cached-fill")).toBeUndefined();
		finishRefresh?.(Response.json({ data: { "refresh-fill": source } }));
		await flushMicrotasks();
		expect(fetchMock).toHaveBeenCalledTimes(3);
	});

	it("re-requests mounted ids under the new data version", async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				Response.json({ data: { "mounted-fill": source } }),
			)
			.mockResolvedValueOnce(
				Response.json({ currentVersion: "next-version" }, { status: 404 }),
			)
			.mockResolvedValue(Response.json({ data: { "refresh-fill": source } }));
		vi.stubGlobal("fetch", fetchMock);

		client.requestIconData("mounted-fill");
		await flushMicrotasks();
		const mountedIds = ["mounted-fill"];
		client.subscribeIconDataVersion(() => {
			for (const id of mountedIds) client.requestIconData(id);
		});

		client.requestIconData("refresh-fill");
		await flushMicrotasks();

		expect(fetchMock.mock.calls.map(([input]) => String(input))).toContain(
			"/icon-data?v=next-version&ids=mounted-fill",
		);
	});
});
