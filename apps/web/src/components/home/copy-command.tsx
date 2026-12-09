"use client";

import { useI18n } from "@forge614-design/i18n/react";
import { CopyButton } from "../copy";
import { INSTALL_COMMAND } from "./constants";

export function CopyCommand() {
	const { t } = useI18n();
	return (
		<div className="bg-ink text-quiet inline-flex h-12 max-w-full min-w-0 items-center gap-3 rounded-[14px] px-2 pl-[18px] font-mono text-[13.5px]">
			<span className="min-w-0 truncate">
				{/* i18n-ignore: comando de terminal */}
				{"bunx --bun shadcn@latest add "}
				{/* i18n-ignore: comando de terminal */}
				<span className="text-fg">@forge614-design/icon/users</span>
			</span>
			<CopyButton
				text={INSTALL_COMMAND}
				label={t("home.copyCommand")}
				className="bg-raised text-fg focus-visible:outline-indigo inline-flex h-[34px] shrink-0 items-center justify-center rounded-[10px] px-3 font-sans text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2"
			/>
		</div>
	);
}
