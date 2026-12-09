import * as React from "react";
import type { SegmentedContextValue } from "./types";

export const SegmentedContext =
	React.createContext<SegmentedContextValue | null>(null);

export function useSegmentedContext(): SegmentedContextValue {
	const context = React.useContext(SegmentedContext);
	if (!context) {
		throw new Error("SegmentedItem must be used inside Segmented.");
	}
	return context;
}
