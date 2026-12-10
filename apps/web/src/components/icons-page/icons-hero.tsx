"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { ReactNode } from "react";

export function IconsHero({
	iconCount,
	brandCount,
	contentWidth,
	specimen,
}: {
	readonly iconCount: number;
	readonly brandCount: number;
	readonly contentWidth?: number;
	readonly specimen?: ReactNode;
}) {
	const { t } = useI18n();

	return (
		<section
			className="mx-auto grid w-full max-w-[1440px] items-end gap-10 min-[901px]:grid-cols-[minmax(0,1fr)_460px]"
			style={
				contentWidth === undefined ? undefined : { maxWidth: contentWidth }
			}
		>
			<div>
				<h1 className="text-fg mt-[10px] text-[clamp(52px,10vw,132px)] leading-[0.9] font-medium tracking-[-0.075em]">
					<span className="block overflow-hidden pb-[0.04em]">
						<span className="block" data-icons-headline>
							{t("icons.title")}
						</span>
					</span>
				</h1>
				<p
					data-icons-lead
					className="text-copy mt-[22px] max-w-[44ch] text-[17px] leading-[1.55]"
				>
					{t("icons.lead", { icons: iconCount, brands: brandCount })}
				</p>
			</div>
			{specimen}
		</section>
	);
}
