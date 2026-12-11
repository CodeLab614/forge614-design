"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { IconVariant } from "@forge614-design/icons";
import type {
	IconCatalogEntry,
	IconCategory,
} from "@forge614-design/icons/catalog-types";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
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
	const [scrollMargin, setScrollMargin] = useState(0);
	const [hasHydrated, setHasHydrated] = useState(false);
	const [focusSlug, setFocusSlug] = useState(catalog[0]?.slug);
	const [pendingFocusSlug, setPendingFocusSlug] = useState<string>();
	const gridRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLUListElement>(null);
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
	const rowCount = Math.ceil(visible.length / columns.cols);
	const virtualizer = useWindowVirtualizer({
		count: rowCount,
		estimateSize: () => 140,
		overscan: 3,
		scrollMargin,
		initialRect: { width: 1280, height: 900 },
		useFlushSync: false,
	});
	const virtualRows = virtualizer.getVirtualItems();
	const initialRows = virtualizer.measurementsCache.slice(0, 10);
	const rows = hasHydrated ? virtualRows : initialRows;
	const rovingSlug = visible.some((entry) => entry.slug === focusSlug)
		? focusSlug
		: visible[0]?.slug;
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

	useLayoutEffect(() => {
		const list = listRef.current;
		if (!list) return;
		const measure = () => {
			const next = list.getBoundingClientRect().top + window.scrollY;
			setScrollMargin((current) => (current === next ? current : next));
		};
		measure();
		const observer = new ResizeObserver(measure);
		for (let node: HTMLElement | null = list; node; node = node.parentElement)
			observer.observe(node);
		window.addEventListener("resize", measure);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, []);

	useLayoutEffect(() => {
		setHasHydrated(true);
	}, []);

	useEffect(() => {
		if (width > 0) onContentWidthChange?.(columns.width);
	}, [columns.width, onContentWidthChange, width]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: Focus after TanStack mounts the target row following a virtual scroll.
	useEffect(() => {
		if (!pendingFocusSlug) return;
		const button = gridRef.current?.querySelector<HTMLButtonElement>(
			`[data-tile-button][data-slug="${pendingFocusSlug}"]`,
		);
		if (button) {
			button.focus();
			setPendingFocusSlug(undefined);
		}
	}, [pendingFocusSlug, virtualRows]);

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
					setPendingFocusSlug(next.slug);
					virtualizer.scrollToIndex(Math.floor(nextIndex / columns.cols), {
						align: "auto",
					});
				}
			} else if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				onOpen(slug);
			}
		},
		[columns.cols, onOpen, visible, virtualizer],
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
					ref={listRef}
					className="relative mx-auto w-full list-none p-0"
					style={
						{
							height: virtualizer.getTotalSize(),
							maxWidth: columns.width,
						} as CSSProperties
					}
				>
					{rows.map((row) => (
						<li
							key={row.key}
							role="presentation"
							data-index={row.index}
							className="absolute top-0 left-0 w-full"
							style={{
								transform: `translateY(${row.start - scrollMargin}px)`,
							}}
						>
							<ul
								className="mx-auto grid w-full justify-center gap-2 p-0"
								style={{
									gridTemplateColumns: `repeat(${columns.cols}, 136px)`,
									maxWidth: columns.width,
								}}
							>
								{visible
									.slice(
										row.index * columns.cols,
										(row.index + 1) * columns.cols,
									)
									.map((entry) => (
										<IconTile
											key={entry.slug}
											entry={entry}
											variant={variant}
											size={size}
											selected={openSlug === entry.slug}
											tabIndex={rovingSlug === entry.slug ? 0 : -1}
											resolveIcon={resolveIcon}
											onOpen={() => onOpen(entry.slug)}
											onKeyDown={(event) => keyDown(event, entry.slug)}
										/>
									))}
							</ul>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
