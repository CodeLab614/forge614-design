export function sheetKeyAction(
	key: string,
	target: {
		readonly tagName: string;
		readonly isContentEditable?: boolean;
		closest?: (selector: string) => Element | null;
	} | null,
	modifiers?: Pick<
		KeyboardEvent,
		"altKey" | "ctrlKey" | "metaKey" | "shiftKey"
	>,
): "prev" | "next" | null {
	if (
		!target ||
		modifiers?.altKey ||
		modifiers?.ctrlKey ||
		modifiers?.metaKey ||
		modifiers?.shiftKey ||
		target.isContentEditable ||
		/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
		["group", "radiogroup", "tablist", "slider"].some((role) =>
			target.closest?.(`[role="${role}"]`),
		)
	)
		return null;
	if (key === "ArrowLeft") return "prev";
	if (key === "ArrowRight") return "next";
	return null;
}
