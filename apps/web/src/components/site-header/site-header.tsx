"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { JSX } from "react";
import { SiteHeaderTransition, TransitionLink } from "../page-transitions";
import { GITHUB_URL } from "./constants";
import { LanguageSwitcher } from "./language-switcher";
import { NavItem } from "./nav-item";
import { ThemeSwitcher } from "./theme-switcher";

type SiteHeaderProps = {
	readonly active?: "icons";
};

export function SiteHeader({ active }: SiteHeaderProps): JSX.Element {
	const { t } = useI18n();

	return (
		<SiteHeaderTransition>
			<header
				data-site-header
				className="sticky top-0 z-30 flex items-center gap-9 bg-[color-mix(in_srgb,var(--ink)_84%,transparent)] p-[18px_32px] backdrop-blur-[14px] max-[639px]:gap-3"
			>
				<TransitionLink
					href="/"
					aria-label={t("nav.home")}
					className="text-fg flex shrink-0 items-center gap-[10px] text-[15px] font-medium tracking-[-0.02em]"
				>
					<span
						aria-hidden="true"
						className="size-[22px] rounded-[7px] bg-[linear-gradient(160deg,var(--indigo),hsl(262_60%_52%))]"
					/>
					<span className="max-[639px]:sr-only">{t("app.name")}</span>
				</TransitionLink>
				<nav
					aria-label={t("nav.label")}
					className="flex items-center gap-6 text-[14px] max-[899px]:hidden"
				>
					<NavItem label={t("nav.docs")} comingSoon={t("nav.comingSoon")} />
					<NavItem label={t("nav.themes")} comingSoon={t("nav.comingSoon")} />
					<TransitionLink
						href="/icons"
						aria-current={active === "icons" ? "page" : undefined}
						className={`focus-visible:outline-indigo relative inline-flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${active === "icons" ? "text-fg" : "text-dim hover:text-fg"}`}
					>
						{active === "icons" && (
							<span
								aria-hidden="true"
								className="bg-indigo absolute top-[calc(100%+8px)] left-1/2 size-[6px] -translate-x-1/2 rounded-full"
							/>
						)}
						{t("nav.icons")}
					</TransitionLink>
				</nav>
				<div className="ml-auto flex items-center gap-[10px]">
					<ThemeSwitcher />
					<LanguageSwitcher />
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className="bg-raised text-quiet hover:text-fg focus-visible:outline-indigo inline-flex h-[38px] items-center justify-center rounded-[11px] px-[14px] text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 max-[639px]:hidden"
					>
						{t("nav.github")}
					</a>
				</div>
			</header>
		</SiteHeaderTransition>
	);
}
