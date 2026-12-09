export function nextVisibleSlug(
	visible: readonly string[],
	current: string,
	direction: -1 | 1,
): string | undefined {
	if (visible.length === 0) return undefined;
	const currentIndex = visible.indexOf(current);
	if (currentIndex === -1) return visible[0];
	return visible[(currentIndex + direction + visible.length) % visible.length];
}
