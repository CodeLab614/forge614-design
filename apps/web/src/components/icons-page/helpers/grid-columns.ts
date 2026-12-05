export interface GridColumnLayout {
	readonly cols: number;
	readonly width: number;
}

const TILE_WIDTH = 136;
const TILE_GAP = 8;

export function gridColumns(
	width: number,
	gutter = TILE_GAP,
): GridColumnLayout {
	const available = Math.max(0, width - gutter * 2);
	const cols = Math.max(
		2,
		Math.floor((available + TILE_GAP) / (TILE_WIDTH + TILE_GAP)),
	);
	return { cols, width: cols * TILE_WIDTH + (cols - 1) * TILE_GAP };
}
