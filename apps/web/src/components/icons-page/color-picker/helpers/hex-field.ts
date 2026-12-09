import { normalizeHex } from "./color";

export interface HexFieldState {
	readonly text: string;
	readonly currentColor?: string;
}

export type HexFieldEvent =
	| { readonly type: "change"; readonly text: string }
	| { readonly type: "blur" }
	| { readonly type: "select"; readonly color: string }
	| { readonly type: "theme" };

export function hexFieldReducer(
	state: HexFieldState,
	event: HexFieldEvent,
): HexFieldState {
	if (event.type === "change") {
		const normalized = normalizeHex(event.text);
		return {
			text: event.text,
			currentColor: normalized ?? state.currentColor,
		};
	}
	if (event.type === "blur")
		return {
			text: state.currentColor?.slice(1).toUpperCase() ?? "",
			currentColor: state.currentColor,
		};
	if (event.type === "theme") return { text: "", currentColor: undefined };
	const color = normalizeHex(event.color);
	return color
		? { text: color.slice(1).toUpperCase(), currentColor: color }
		: state;
}
