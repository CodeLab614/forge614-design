import { describe, expect, it, vi } from "vitest";
import { copyText } from "./copy-text";

describe("copyText", () => {
	it("returns true when the clipboard writes the text", async () => {
		const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };

		await expect(copyText("text", clipboard)).resolves.toBe(true);
		expect(clipboard.writeText).toHaveBeenCalledWith("text");
	});

	it("returns false when the clipboard write fails", async () => {
		const clipboard = {
			writeText: vi.fn().mockRejectedValue(new Error("denied")),
		};

		await expect(copyText("text", clipboard)).resolves.toBe(false);
	});

	it("returns false when no clipboard is available", async () => {
		await expect(copyText("text", undefined)).resolves.toBe(false);
	});
});
