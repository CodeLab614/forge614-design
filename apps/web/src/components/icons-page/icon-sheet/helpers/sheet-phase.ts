export type SheetPhase = "closed" | "opening" | "open" | "closing";
export type SheetPhaseAction =
	| "OPEN"
	| "OPEN_COMPLETE"
	| "CLOSE"
	| "CLOSE_COMPLETE";

export function sheetPhaseReducer(
	phase: SheetPhase,
	action: SheetPhaseAction,
): SheetPhase {
	switch (action) {
		case "OPEN":
			return phase === "open" ? "open" : "opening";
		case "OPEN_COMPLETE":
			return phase === "opening" ? "open" : phase;
		case "CLOSE":
			return phase === "closed" ? "closed" : "closing";
		case "CLOSE_COMPLETE":
			return phase === "closing" ? "closed" : phase;
	}
}
