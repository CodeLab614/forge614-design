"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { IconVariant } from "@forge614-design/icons";
import { CopyButton } from "../../copy";
import { Segmented, SegmentedItem } from "../../segmented";
import {
	type IconPlatform,
	installCommand,
	type PackageManager,
} from "./helpers/commands";
import { useStoredChoice } from "./hooks/use-stored-choice";

const MANAGERS = ["bun", "pnpm", "npm", "yarn"] as const;

export function SheetInstall({
	slug,
	variant,
}: {
	readonly slug: string;
	readonly variant: IconVariant;
}) {
	const { t } = useI18n();
	const [platform, setPlatform] = useStoredChoice<IconPlatform>(
		"platform",
		"web",
		["web", "react-native"],
	);
	const [pm, setPm] = useStoredChoice<PackageManager>("pm", "bun", MANAGERS);
	const command = installCommand(pm, platform, slug, variant);
	const monorepoCommand =
		platform === "react-native"
			? installCommand(pm, platform, slug, variant, true)
			: "";
	return (
		<section className="grid gap-2">
			<div className="flex items-center justify-between gap-2">
				<h3 className="text-quiet text-[13px] font-medium">
					{t("icons.install")}
				</h3>
				<Segmented
					value={platform}
					onValueChange={(value) => setPlatform(value as IconPlatform)}
					display="full"
					aria-label={t("icons.platform.label")}
					className="w-auto shrink-0 rounded-[10px] p-0.5 [&_[data-segmented-item]]:h-7 [&_[data-segmented-item]]:flex-none [&_[data-segmented-item]]:px-3 [&_[data-segmented-item]]:text-[12px]"
				>
					{/* i18n-ignore: Platform names are fixed code-facing labels. */}
					<SegmentedItem value="web">{t("icons.platform.web")}</SegmentedItem>
					<SegmentedItem value="react-native">
						{t("icons.platform.native")}
					</SegmentedItem>
				</Segmented>
			</div>
			<div className="bg-surface grid gap-2 rounded-[15px] p-2">
				<div className="flex items-center justify-between gap-1">
					<div
						role="tablist"
						aria-label={t("icons.managerLabel")}
						className="flex gap-0.5"
					>
						{MANAGERS.map((manager) => (
							<button
								key={manager}
								type="button"
								role="tab"
								aria-selected={pm === manager}
								onClick={() => setPm(manager)}
								className={`rounded-lg px-2 py-1.5 font-mono text-xs ${pm === manager ? "bg-raised text-fg" : "text-quiet"}`}
							>
								{/* i18n-ignore: Package manager names are code identifiers. */}
								{manager}
							</button>
						))}
					</div>
					<CopyButton
						text={command}
						label={t("icons.copy.installLabel")}
						className="text-dim px-2 text-[13px]"
					/>
				</div>
				<code className="text-code-text block px-2 pb-1 font-mono text-[12.5px] leading-[1.7] break-all">
					{command}
				</code>
				{platform === "react-native" ? (
					<>
						<p className="text-dim px-2 text-[12.5px] leading-5">
							{t("icons.platform.noteNative")}
						</p>
						<div className="flex items-center justify-between gap-2 px-2 pb-1">
							<code className="text-code-text min-w-0 font-mono text-[12px] break-all">
								{monorepoCommand}
							</code>
							<CopyButton
								text={monorepoCommand}
								label={t("icons.copy.monorepoLabel")}
								className="text-dim shrink-0 text-xs"
							/>
						</div>
					</>
				) : (
					<p className="text-dim px-2 pb-1 text-[12.5px] leading-5">
						{t("icons.platform.noteWeb")}
					</p>
				)}
			</div>
		</section>
	);
}
