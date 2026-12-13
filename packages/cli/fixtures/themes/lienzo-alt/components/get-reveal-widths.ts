export function getRevealWidths(
	containerWidth: number,
	itemCount: number,
	activeIndex: number,
	options: { padding?: number; collapsedWidth?: number } = {},
): number[] {
	const { padding = 4, collapsedWidth = 40 } = options;
	if (
		!Number.isInteger(activeIndex) ||
		activeIndex < 0 ||
		activeIndex >= itemCount
	) {
		throw new RangeError(
			`activeIndex ${activeIndex} is outside [0, ${itemCount})`,
		);
	}
	const activeWidth = Math.max(
		collapsedWidth,
		containerWidth - 2 * padding - collapsedWidth * (itemCount - 1),
	);
	return Array.from({ length: itemCount }, (_, index) =>
		index === activeIndex ? activeWidth : collapsedWidth,
	);
}
