import { describe, expect, it, vi } from "vitest";
import {
	captureFocusTarget,
	listenForSheetKeys,
	restoreFocus,
	setDockInert,
} from "./sheet-lifecycle";

describe("sheet lifecycle DOM helpers", () => {
	it("sets and clears inert on the dock node", () => {
		const dock = { inert: false } as HTMLElement;
		setDockInert(dock, true);
		expect(dock.inert).toBe(true);
		setDockInert(dock, false);
		expect(dock.inert).toBe(false);
	});

	it("restores focus to the saved opener", () => {
		const focus = vi.fn();
		const opener = { focus } as unknown as HTMLElement;
		const saved = captureFocusTarget({
			activeElement: opener,
		} as unknown as Document);
		restoreFocus(saved);
		expect(focus).toHaveBeenCalledOnce();
	});

	it("registers and removes sheet key listeners in capture phase", () => {
		const addEventListener = vi.fn();
		const removeEventListener = vi.fn();
		const listener = vi.fn();
		const cleanup = listenForSheetKeys(
			{ addEventListener, removeEventListener } as unknown as Document,
			listener,
		);
		cleanup();
		expect(addEventListener).toHaveBeenCalledWith("keydown", listener, true);
		expect(removeEventListener).toHaveBeenCalledWith("keydown", listener, true);
	});
});
