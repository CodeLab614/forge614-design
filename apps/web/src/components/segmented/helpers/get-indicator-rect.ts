export function getIndicatorRect(
	item: {
		offsetLeft: number;
		offsetWidth: number;
		offsetTop?: number;
		offsetHeight?: number;
	},
	axis: "x" | "both" = "x",
):
	| { x: number; width: number }
	| { x: number; y: number; width: number; height: number } {
	if (axis === "both") {
		return {
			x: item.offsetLeft,
			y: item.offsetTop ?? 0,
			width: item.offsetWidth,
			height: item.offsetHeight ?? 0,
		};
	}
	return { x: item.offsetLeft, width: item.offsetWidth };
}
