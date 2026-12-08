"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { IconVariant } from "@forge614-design/icons";
import type { IconCategory } from "@forge614-design/icons/catalog-types";

export function IconsNoResults({
	query,
	variant,
	category = "all",
}: {
	readonly query: string;
	readonly variant?: IconVariant;
	readonly category?: IconCategory | "all";
}) {
	const { t } = useI18n();
	const message = query.trim()
		? t("icons.noResults", { query })
		: category !== "all" && variant
			? t("icons.noResultsCategory", {
					category: t(`icons.category.${category}`),
					variant,
				})
			: variant
				? t("icons.noVariant", { variant })
				: t("icons.noResults", { query });
	return (
		<div
			role="status"
			className="text-quiet mx-auto py-24 text-center text-[15px]"
		>
			{message}
		</div>
	);
}
