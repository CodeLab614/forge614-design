import { describe, expect, it } from "vitest";
import { type SheetPhase, sheetPhaseReducer } from "./sheet-phase";

describe("sheetPhaseReducer", () => {
	it("moves through the complete dialog lifecycle", () => {
		let phase: SheetPhase = "closed";
		phase = sheetPhaseReducer(phase, "OPEN");
		expect(phase).toBe("opening");
		phase = sheetPhaseReducer(phase, "OPEN_COMPLETE");
		expect(phase).toBe("open");
		phase = sheetPhaseReducer(phase, "CLOSE");
		expect(phase).toBe("closing");
		phase = sheetPhaseReducer(phase, "CLOSE_COMPLETE");
		expect(phase).toBe("closed");
	});

	it("reopens during a pending close", () => {
		expect(sheetPhaseReducer("closing", "OPEN")).toBe("opening");
	});
});
