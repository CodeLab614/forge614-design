"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { AnyIconVariant } from "@forge614-design/icons";
import type {
	IconCatalogEntry,
	IconLicense,
} from "@forge614-design/icons/catalog-types";
import { effectiveAttribution } from "@forge614-design/icons/catalog-types";
import { GITHUB_URL } from "../../site-header/constants";

const LICENSE_URLS = {
	"CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
	MIT: "https://opensource.org/license/mit",
	"CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
} satisfies Record<IconLicense, string>;

export function SheetSource({
	entry,
	variant,
}: {
	readonly entry: IconCatalogEntry;
	readonly variant: AnyIconVariant;
}) {
	const { t } = useI18n();
	const attribution = effectiveAttribution(entry, variant);
	return (
		<section className="grid gap-2">
			<h3 className="text-quiet text-[13px] font-medium">
				{t("icons.source")}
			</h3>
			<div className="bg-surface grid gap-1 rounded-[15px] p-3 text-[12.5px]">
				<div>
					<a
						href={attribution.url}
						target="_blank"
						rel="noreferrer"
						className="text-fg hover:text-indigo"
					>
						{attribution.source}
					</a>
					{attribution.original ? (
						<>
							{" "}
							· {t("icons.sourceAdaptedFrom")}{" "}
							<a
								href={attribution.original}
								target="_blank"
								rel="noreferrer"
								className="text-fg hover:text-indigo"
							>
								{t("icons.sourceOriginal")}
							</a>
						</>
					) : null}
				</div>
				<div className="text-dim">
					{attribution.author} ·{" "}
					<a
						href={LICENSE_URLS[attribution.license]}
						target="_blank"
						rel="noreferrer"
						className="hover:text-indigo"
					>
						{attribution.license}
					</a>
				</div>
				<a
					href={`${GITHUB_URL}/blob/main/packages/icons/CREDITS.md`}
					target="_blank"
					rel="noreferrer"
					className="text-quiet hover:text-indigo mt-1"
				>
					{t("icons.sourceCredits")}
				</a>
			</div>
		</section>
	);
}
