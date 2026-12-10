"use client";

import { useI18n } from "@forge614-design/i18n/react";
import { DockTransition, TransitionLink } from "../page-transitions";
import { CopyCommand } from "./copy-command";

export function HomeHero() {
	const { t } = useI18n();

	return (
		<main className="bg-panel relative isolate overflow-hidden rounded-[30px] px-5 pt-[70px] pb-10 text-center sm:px-10">
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_45%_at_50%_0%,var(--glow),transparent_70%)]"
			/>
			<h1 className="text-fg mx-auto text-[clamp(52px,8vw,124px)] leading-[0.92] font-medium tracking-[-0.08em]">
				<span className="block overflow-hidden pb-[0.06em]">
					<span className="block" data-home-headline>
						{t("home.titleLine1")}
					</span>
				</span>
				<span className="text-copy block overflow-hidden pb-[0.06em]">
					<span className="block" data-home-headline>
						{t("home.titleLine2")}
					</span>
				</span>
			</h1>
			<p
				data-home-copy
				className="text-copy mx-auto mt-6 max-w-[52ch] text-[clamp(16px,1.4vw,19px)] leading-[1.55]"
			>
				{t("home.lead")}
			</p>
			<div className="mt-7 flex flex-wrap items-center justify-center gap-2">
				<DockTransition>
					<TransitionLink
						href="/icons"
						className="bg-fg text-on-fg focus-visible:outline-indigo inline-flex h-12 items-center gap-2 rounded-[14px] px-[22px] text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
					>
						{t("home.exploreIcons")}
					</TransitionLink>
				</DockTransition>
				<div data-home-copy className="flex">
					<CopyCommand />
				</div>
			</div>
		</main>
	);
}
