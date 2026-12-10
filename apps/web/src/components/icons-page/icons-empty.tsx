"use client";

import { useI18n } from "@forge614-design/i18n/react";
import Link from "next/link";
import { SPECIMEN_PANEL_CLASS } from "./constants";
import { IconsHero } from "./icons-hero";

export function IconsEmpty() {
	const { t } = useI18n();

	return (
		<section role="status" className="mx-auto w-full max-w-[1440px] pb-[120px]">
			<IconsHero iconCount={0} brandCount={0} />
			<div
				aria-hidden="true"
				className={`${SPECIMEN_PANEL_CLASS} mt-8 grid h-[300px] place-items-center`}
			>
				<svg
					aria-hidden="true"
					viewBox="0 0 24 24"
					fill="none"
					className="text-dim size-16 opacity-60"
				>
					<path
						d="M7 3.75h7l4.25 4.5v11A1.75 1.75 0 0 1 16.5 21h-9A1.75 1.75 0 0 1 5.75 19.25v-13.75A1.75 1.75 0 0 1 7.5 3.75Z"
						stroke="currentColor"
						strokeWidth="1.5"
						strokeLinejoin="round"
					/>
					<path
						d="M14 4v4.5h4.25M9 13h6M9 16.5h4"
						stroke="currentColor"
						strokeWidth="1.5"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</svg>
			</div>
			<div className="mx-auto flex max-w-[480px] flex-col items-center px-4 pt-20 text-center">
				<h2 className="text-fg text-[22px] font-medium tracking-[-0.04em]">
					{t("icons.empty.title")}
				</h2>
				<p className="text-quiet mt-3 text-[15px] leading-[1.55]">
					{t("icons.empty.text")}
				</p>
				<Link
					href="/"
					className="text-fg hover:text-indigo focus-visible:outline-indigo mt-6 rounded-md text-[14px] font-medium underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
				>
					{t("icons.empty.home")}
				</Link>
			</div>
		</section>
	);
}
