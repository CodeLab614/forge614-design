"use client";

import type { TranslationKey } from "@forge614-design/i18n";
import { useI18n } from "@forge614-design/i18n/react";
import type { JSX } from "react";
import { useCopy } from "./use-copy";

export function CopyButton({
	text,
	getText,
	label,
	idleText,
	className,
}: {
	readonly text: string;
	readonly getText?: () => string;
	readonly label: string;
	readonly idleText?: TranslationKey;
	readonly className: string;
}): JSX.Element {
	const { t } = useI18n();
	const { copied, copy } = useCopy();

	return (
		<>
			<button
				type="button"
				aria-label={label}
				onClick={() => void copy(getText ? getText() : text)}
				className={className}
			>
				{t(copied ? "common.copied" : (idleText ?? "common.copy"))}
			</button>
			<span className="sr-only" aria-live="polite">
				{copied ? t("common.copied") : ""}
			</span>
		</>
	);
}
