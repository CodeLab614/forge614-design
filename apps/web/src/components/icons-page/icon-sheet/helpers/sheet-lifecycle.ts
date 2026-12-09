export function setDockInert(dock: HTMLElement | null, inert: boolean): void {
	if (dock) dock.inert = inert;
}

export function captureFocusTarget(doc: Document): HTMLElement | null {
	const target = doc.activeElement;
	return target && "focus" in target && typeof target.focus === "function"
		? (target as HTMLElement)
		: null;
}

export function restoreFocus(target: HTMLElement | null): void {
	target?.focus();
}

export function listenForSheetKeys(
	doc: Pick<Document, "addEventListener" | "removeEventListener">,
	listener: (event: KeyboardEvent) => void,
): () => void {
	doc.addEventListener("keydown", listener as EventListener, true);
	return () =>
		doc.removeEventListener("keydown", listener as EventListener, true);
}
