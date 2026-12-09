"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { IconVariant } from "@forge614-design/icons";
import type {
	IconCatalogEntry,
	IconCategory,
} from "@forge614-design/icons/catalog-types";
import type { CSSProperties, KeyboardEvent } from "react";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { filterCatalog } from "./helpers/catalog-filter";
import { gridColumns } from "./helpers/grid-columns";
import { nextTileIndex } from "./helpers/next-tile-index";
import { useGridMotion } from "./hooks/use-grid-motion";
import { useGridRepaint } from "./hooks/use-grid-repaint";
import { useMagnifier } from "./hooks/use-magnifier";
import type { IconResolver } from "./icon-tile";
import { IconTile } from "./icon-tile";
import { IconsNoResults } from "./icons-no-results";

export function IconGrid({
	catalog,
	query,
	variant,
	category,
	size,
	primary,
	secondary,
	openSlug,
	resolveIcon,
	onOpen,
	onBeforeFilter,
	onContentWidthChange,
}: {
	readonly catalog: readonly IconCatalogEntry[];
	readonly query: string;
	readonly variant: IconVariant;
	readonly category: IconCategory | "all";
	readonly size: number;
	readonly primary?: string;
	readonly secondary?: string;
	readonly openSlug?: string;
	readonly resolveIcon: IconResolver;
	readonly onOpen: (slug: string) => void;
	readonly onBeforeFilter: (
		begin: (
			nextQuery: string,
			nextVariant: IconVariant,
			nextCategory: IconCategory | "all",
		) => void,
	) => void;
	readonly onContentWidthChange?: (width: number) => void;
}) {
	const { t } = useI18n();
	const [width, setWidth] = useState(0);
	const [focusSlug, setFocusSlug] = useState(catalog[0]?.slug);
	const gridRef = useRef<HTMLDivElement>(null);
	const beginFlip = useGridMotion(
		gridRef,
		`${query}\u0000${variant}\u0000${category}`,
	);
	useMagnifier(gridRef);
	useGridRepaint(gridRef, variant);
	const visible = useMemo(
		() => filterCatalog(catalog, query, variant, category),
		[catalog, query, variant, category],
	);
	const columns = gridColumns(width, width < 640 ? 16 : 8);
	const rovingSlug = visible.some((entry) => entry.slug === focusSlug)
		? focusSlug
		: visible[0]?.slug;
	const visibleSlugs = new Set(visible.map((entry) => entry.slug));
	const colorStyle = {
		...(primary ? { "--icon-primary": primary } : {}),
		...(secondary ? { "--icon-secondary": secondary } : {}),
	} as CSSProperties;

	useEffect(() => {
		const grid = gridRef.current;
		if (!grid) return;
		const observer = new ResizeObserver(([entry]) => {
			const measuredWidth = entry?.contentRect.width ?? 0;
			if (measuredWidth > 0) setWidth(measuredWidth);
		});
		observer.observe(grid);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		if (width > 0) onContentWidthChange?.(columns.width);
	}, [columns.width, onContentWidthChange, width]);

	useEffect(() => {
		onBeforeFilter((nextQuery, nextVariant, nextCategory) => {
			if (
				nextQuery === query &&
				nextVariant === variant &&
				nextCategory === category
			)
				return;
			beginFlip(
				Array.from(gridRef.current?.querySelectorAll("[data-icon-tile]") ?? []),
			);
		});
	}, [beginFlip, category, onBeforeFilter, query, variant]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: Recompute after the visible icon set changes.
	useLayoutEffect(() => {
		gridRef.current?.dispatchEvent(new Event("icons-visible-change"));
	}, [catalog, query, variant, category]);

	const keyDown = useCallback(
		(event: KeyboardEvent<HTMLButtonElement>, slug: string) => {
			if (
				[
					"ArrowLeft",
					"ArrowRight",
					"ArrowUp",
					"ArrowDown",
					"Home",
					"End",
				].includes(event.key)
			) {
				event.preventDefault();
				const currentIndex = visible.findIndex((entry) => entry.slug === slug);
				const nextIndex = nextTileIndex(
					currentIndex,
					event.key,
					columns.cols,
					visible.length,
				);
				const next = visible[nextIndex];
				if (next) {
					setFocusSlug(next.slug);
					gridRef.current
						?.querySelector<HTMLButtonElement>(
							`[data-tile-button][data-slug="${next.slug}"]`,
						)
						?.focus();
				}
			} else if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				onOpen(slug);
			}
		},
		[columns.cols, onOpen, visible],
	);

	return (
		<section aria-label={t("icons.search.label")} className="mx-auto w-full">
			<div aria-live="polite" className="sr-only">
				{t("icons.search.count", {
					shown: visible.length,
					total: catalog.length,
				})}
			</div>
			{visible.length === 0 ? (
				<IconsNoResults query={query} variant={variant} category={category} />
			) : null}
			<div
				ref={gridRef}
				className="mx-auto mt-14 w-full"
				style={{
					visibility: width === 0 ? "hidden" : undefined,
					...colorStyle,
				}}
			>
				<ul
					// biome-ignore lint/a11y/noRedundantRoles: The accessible pattern explicitly requires a list role.
					role="list"
					hidden={visible.length === 0}
					className="mx-auto grid w-full justify-center gap-2 p-0"
					style={
						{
							gridTemplateColumns: `repeat(${columns.cols}, 136px)`,
							maxWidth: columns.width,
						} as CSSProperties
					}
				>
					{catalog.map((entry) => (
						<IconTile
							key={entry.slug}
							entry={entry}
							variant={variant}
							size={size}
							selected={openSlug === entry.slug}
							hidden={!visibleSlugs.has(entry.slug)}
							tabIndex={
								visibleSlugs.has(entry.slug) && rovingSlug === entry.slug
									? 0
									: -1
							}
							resolveIcon={resolveIcon}
							onOpen={() => onOpen(entry.slug)}
							onKeyDown={(event) => keyDown(event, entry.slug)}
						/>
					))}
				</ul>
			</div>
		</section>
	);
}
