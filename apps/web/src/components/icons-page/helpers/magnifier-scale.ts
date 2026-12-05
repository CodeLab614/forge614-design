export function magnifierScale(distance: number): number {
	const k = Math.max(0, 1 - distance / 230);
	return 1 + 0.42 * k * k;
}
