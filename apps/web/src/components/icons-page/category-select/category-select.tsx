"use client";

import { Select } from "@base-ui/react/select";
import { useI18n } from "@forge614-design/i18n/react";
import type { IconCategory } from "@forge614-design/icons/catalog-types";
import { ChevronDown } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { categoryOptions } from "./options";
import { useCategorySelectMotion } from "./use-category-select-motion";

export type CategoryValue = IconCategory | "all";

export function CategorySelect({
	category,
	counts,
	onChange,
}: {
	readonly category: CategoryValue;
	readonly counts: Record<IconCategory, number>;
	readonly onChange: (category: CategoryValue) => void;
}) {
	const { t } = useI18n();
	const [open, setOpen] = useState(false);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const [popup, setPopup] = useState<HTMLDivElement | null>(null);
	const popupRef = useCallback(setPopup, []);
	const reducedMotion = useReducedMotion();
	useCategorySelectMotion(triggerRef, popup, open, reducedMotion);
	const options = categoryOptions(counts, category);

	return (
		<Select.Root<CategoryValue>
			value={category}
			onValueChange={(value) => {
				if (value) onChange(value);
			}}
			onOpenChange={setOpen}
		>
			<Select.Trigger
				ref={triggerRef}
				aria-label={t("icons.category.label")}
				className="text-quiet hover:bg-soft hover:text-fg data-[popup-open]:bg-soft data-[popup-open]:text-fg focus-visible:outline-indigo inline-flex h-10 max-w-full shrink-0 items-center gap-2 rounded-xl px-3 text-[13px] outline-none focus-visible:outline-2"
			>
				<Select.Value>
					{category === "all"
						? t("icons.category.all")
						: t(`icons.category.${category}`)}
				</Select.Value>
				<ChevronDown
					aria-hidden="true"
					data-category-chevron=""
					className="size-[14px] shrink-0"
				/>
			</Select.Trigger>
			<Select.Portal>
				<Select.Positioner
					side="top"
					sideOffset={8}
					align="start"
					alignItemWithTrigger={false}
					className="z-40"
				>
					<Select.Popup
						ref={popupRef}
						aria-label={t("icons.category.label")}
						className="bg-raised text-fg min-w-[180px] rounded-[14px] p-1 outline-none"
					>
						<Select.List className="grid gap-0.5">
							{options.map(({ category: option, count }) => (
								<Select.Item
									key={option}
									value={option}
									className="data-[highlighted]:bg-soft data-[selected]:bg-soft flex h-8 cursor-default items-center justify-between gap-5 rounded-[10px] px-2.5 text-[13px] outline-none"
								>
									<Select.ItemText>
										{option === "all"
											? t("icons.category.all")
											: t(`icons.category.${option}`)}
									</Select.ItemText>
									{count === undefined ? null : (
										<span className="text-dim font-mono text-[11px]">
											{count}
										</span>
									)}
								</Select.Item>
							))}
						</Select.List>
					</Select.Popup>
				</Select.Positioner>
			</Select.Portal>
		</Select.Root>
	);
}
