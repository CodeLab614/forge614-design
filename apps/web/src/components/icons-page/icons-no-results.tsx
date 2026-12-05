"use client";

import { useI18n } from "@forge614-design/i18n/react";

export function IconsNoResults({ query }: { readonly query: string }) {
	const { t } = useI18n();
	return (
		<div
			role="status"
			className="text-quiet mx-auto py-24 text-center text-[15px]"
		>
			{t("icons.noResults", { query })}
		</div>
	);
}
