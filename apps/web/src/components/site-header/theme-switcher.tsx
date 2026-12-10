"use client";

import { useI18n } from "@forge614-design/i18n/react";
import { useEffect, useState } from "react";
import { Segmented, SegmentedItem } from "../segmented";
import { useTheme } from "../theme-provider";
import { THEME_OPTIONS } from "./constants";

export function ThemeSwitcher() {
	const { t } = useI18n();
	const { setTheme, theme } = useTheme();
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	return (
		<Segmented
			aria-label={t("theme.label")}
			className="w-[196px] max-[399px]:w-[172px]"
			display="reveal"
			value={mounted ? theme : ""}
			onValueChange={(value) => {
				if (value === "light" || value === "dark" || value === "system") {
					setTheme(value);
				}
			}}
		>
			{THEME_OPTIONS.map(({ value, Icon }) => (
				<SegmentedItem
					key={value}
					value={value}
					startIcon={<Icon aria-hidden="true" />}
				>
					{t(`theme.${value}`)}
				</SegmentedItem>
			))}
		</Segmented>
	);
}
