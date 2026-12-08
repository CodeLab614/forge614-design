import {
	ICON_CATEGORIES,
	type IconCategory,
} from "@forge614-design/icons/catalog-types";

export function categoryOptions(
	counts: Record<IconCategory, number>,
	selected: IconCategory | "all",
) {
	return [
		{
			category: "all" as const,
			count: undefined,
			selected: selected === "all",
		},
		...ICON_CATEGORIES.flatMap((category) =>
			counts[category] > 0 || category === selected
				? [
						{
							category,
							count: counts[category],
							selected: selected === category,
						},
					]
				: [],
		),
	];
}
