export function remainingVisibleMs(
	shownAt: number,
	now: number,
	minVisibleMs: number,
): number {
	return Math.max(0, minVisibleMs - (now - shownAt));
}
