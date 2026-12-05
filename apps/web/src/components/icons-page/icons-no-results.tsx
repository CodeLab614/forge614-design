"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { IconVariant } from "@forge614-design/icons";

export function IconsNoResults({
	query,
	variant,
}: {
	readonly query: string;
	readonly variant?: IconVariant;
}) {
	const { t } = useI18n();
	const message =
		query.trim() || !variant
			? t("icons.noResults", { query })
			: t("icons.noVariant", { variant });
	return (
		<div
			role="status"
			className="text-quiet mx-auto py-24 text-center text-[15px]"
		>
			{message}
		</div>
	);
}
