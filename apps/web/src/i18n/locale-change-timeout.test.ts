import { afterEach, describe, expect, it, vi } from "vitest";
import {
	LOCALE_CHANGE_TIMEOUT_MS,
	scheduleLocaleChangeTimeout,
} from "./locale-change-timeout";

describe("scheduleLocaleChangeTimeout", () => {
	afterEach(() => vi.useRealTimers());

	it("fires after the maximum wait", () => {
		vi.useFakeTimers();
		const onTimeout = vi.fn();

		scheduleLocaleChangeTimeout(onTimeout);
		vi.advanceTimersByTime(LOCALE_CHANGE_TIMEOUT_MS - 1);
		expect(onTimeout).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(onTimeout).toHaveBeenCalledOnce();
	});

	it("can be canceled before the maximum wait", () => {
		vi.useFakeTimers();
		const onTimeout = vi.fn();
		const cancel = scheduleLocaleChangeTimeout(onTimeout);

		vi.advanceTimersByTime(LOCALE_CHANGE_TIMEOUT_MS - 1);
		cancel();
		vi.advanceTimersByTime(1);
		expect(onTimeout).not.toHaveBeenCalled();
	});
});
