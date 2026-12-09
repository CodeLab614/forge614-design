export function nextTileIndex(
	current: number,
	key: string,
	cols: number,
	count: number,
): number {
	if (count <= 0) return -1;
	if (key === "Home") return 0;
	if (key === "End") return count - 1;
	const delta =
		key === "ArrowRight"
			? 1
			: key === "ArrowLeft"
				? -1
				: key === "ArrowDown"
					? cols
					: key === "ArrowUp"
						? -cols
						: 0;
	if (delta === 0) return current;
	return Math.min(count - 1, Math.max(0, current + delta));
}
