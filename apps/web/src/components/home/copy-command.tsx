"use client";

import { useI18n } from "@forge614-design/i18n/react";
import { useEffect, useRef, useState } from "react";
import { COPIED_RESET_MS, INSTALL_COMMAND } from "./constants";
import { copyText } from "./helpers/copy-text";

export function CopyCommand() {
	const { t } = useI18n();
	const [copied, setCopied] = useState(false);
	const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(
		() => () => {
			if (resetTimer.current !== null) {
				clearTimeout(resetTimer.current);
			}
		},
		[],
	);

	async function handleCopy() {
		if (!(await copyText(INSTALL_COMMAND))) {
			return;
		}

		setCopied(true);
		if (resetTimer.current !== null) {
			clearTimeout(resetTimer.current);
		}
		resetTimer.current = setTimeout(() => setCopied(false), COPIED_RESET_MS);
	}

	return (
		<div
			data-home-copy
			className="bg-ink text-quiet inline-flex h-12 max-w-full min-w-0 items-center gap-3 rounded-[14px] px-2 pl-[18px] font-mono text-[13.5px]"
		>
			<span className="min-w-0 truncate">
				{/* i18n-ignore: comando de terminal */}
				{"bunx --bun shadcn@latest add "}
				{/* i18n-ignore: comando de terminal */}
				<span className="text-fg">@forge614-design/icon/users</span>
			</span>
			<button
				type="button"
				aria-label={t("home.copyCommand")}
				onClick={handleCopy}
				className="bg-raised text-fg focus-visible:outline-indigo inline-flex h-[34px] shrink-0 items-center justify-center rounded-[10px] px-3 font-sans text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2"
			>
				{t(copied ? "home.copied" : "home.copy")}
			</button>
			<span className="sr-only" aria-live="polite">
				{copied ? t("home.copied") : ""}
			</span>
		</div>
	);
}
