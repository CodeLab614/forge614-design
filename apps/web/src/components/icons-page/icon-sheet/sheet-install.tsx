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
					indicatorAxis="both"
					indicatorClassName="bg-raised rounded-[8px]"
					aria-label={t("icons.platform.label")}
					className="bg-surface w-auto shrink-0 rounded-[10px] p-0.5 [&_[data-segmented-item]]:h-7 [&_[data-segmented-item]]:flex-none [&_[data-segmented-item]]:rounded-[8px] [&_[data-segmented-item]]:px-3 [&_[data-segmented-item]]:text-[12.5px]"
				>
					{/* i18n-ignore: Platform names are fixed code-facing labels. */}
					<SegmentedItem value="web">
						<span className="grid">
							<span
								aria-hidden="true"
								className="invisible col-start-1 row-start-1 font-medium"
							>
								{t("icons.platform.web")}
							</span>
							<span className="col-start-1 row-start-1">
								{t("icons.platform.web")}
							</span>
						</span>
					</SegmentedItem>
					<SegmentedItem value="react-native">
						<span className="grid">
							<span
								aria-hidden="true"
								className="invisible col-start-1 row-start-1 font-medium"
							>
								{t("icons.platform.native")}
							</span>
							<span className="col-start-1 row-start-1">
								{t("icons.platform.native")}
							</span>
						</span>
					</SegmentedItem>
				</Segmented>
			</div>
			<div className="bg-surface grid gap-2 rounded-[15px] p-2">
				<div className="flex items-center justify-between gap-1">
					<Segmented
						value={pm}
						onValueChange={(value) => setPm(value as PackageManager)}
						display="full"
						indicatorAxis="both"
						indicatorClassName="bg-raised rounded-[8px]"
						aria-label={t("icons.managerLabel")}
						className="w-auto flex-1 rounded-none bg-transparent p-0"
					>
						{MANAGERS.map((manager) => (
							<SegmentedItem
								key={manager}
								value={manager}
								className="h-auto flex-none rounded-[8px] px-[10px] py-[6px] font-mono text-[12px]"
							>
								{/* i18n-ignore: Package manager names are code identifiers. */}
								{manager}
							</SegmentedItem>
						))}
					</Segmented>
					<CopyButton
						text={command}
						label={t("icons.copy.installLabel")}
						className="text-dim px-2 text-[13px]"
					/>
				</div>
				<code className="text-code-text block px-2 pb-1 font-mono text-[12.5px] leading-[1.7] break-all">
					{command}
				</code>
				<p className="text-dim px-2 pb-1 text-[12.5px] leading-5">
					{t("icons.platform.noteWeb")}
				</p>
			</div>
		</section>
	);
}
