import { describe, expect, it, vi } from "vitest";
import { INSTALL_COMMAND } from "../constants";
import { copyText } from "./copy-text";

describe("copyText", () => {
	it("returns true when the clipboard writes the install command", async () => {
		const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };

		await expect(copyText(INSTALL_COMMAND, clipboard)).resolves.toBe(true);
		expect(clipboard.writeText).toHaveBeenCalledWith(INSTALL_COMMAND);
	});

	it("returns false when the clipboard rejects the write", async () => {
		const clipboard = {
			writeText: vi.fn().mockRejectedValue(new Error("denied")),
		};

		await expect(copyText(INSTALL_COMMAND, clipboard)).resolves.toBe(false);
	});

	it("returns false when no clipboard is available", async () => {
		await expect(copyText(INSTALL_COMMAND, undefined)).resolves.toBe(false);
	});
});
