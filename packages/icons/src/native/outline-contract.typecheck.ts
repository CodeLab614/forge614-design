import { createOutlineIcon } from "./factory";

type HasStrokeWidth<Props> = "strokeWidth" extends keyof Props ? true : false;

const expanded = createOutlineIcon("ExpandedProbe", {
	geometry: { viewBox: "0 0 1 1", shapes: [] },
	color: "#000000",
});
const stroked = createOutlineIcon("StrokedProbe", {
	geometry: { viewBox: "0 0 1 1", shapes: [] },
	color: "#000000",
	strokeWidth: 2,
});

const expandedHasNoStrokeWidth: false = false as HasStrokeWidth<
	Parameters<typeof expanded>[0]
>;
const strokedHasStrokeWidth: true = true as HasStrokeWidth<
	Parameters<typeof stroked>[0]
>;

void expandedHasNoStrokeWidth;
void strokedHasStrokeWidth;
