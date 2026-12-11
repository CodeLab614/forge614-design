"use client";

import type { IconVariant } from "@forge614-design/icons";
import type {
	IconCatalogEntry,
	IconCategory,
} from "@forge614-design/icons/catalog-types";
import { useCallback, useEffect, useRef, useState } from "react";
import { filterCatalog } from "./helpers/catalog-filter";
import { lookupWebIcon } from "./helpers/icon-lookup";
import { nextVisibleSlug } from "./helpers/next-visible-slug";
import { IconDock } from "./icon-dock";
import { IconGrid } from "./icon-grid";
import { captureFocusTarget } from "./icon-sheet/helpers/sheet-lifecycle";
import { IconSheet } from "./icon-sheet/icon-sheet";
import { IconSpecimen } from "./icon-specimen";
import type { IconResolver } from "./icon-tile";
import { IconsHero } from "./icons-hero";

interface IconsStudioState {
	query: string;
	variant: IconVariant;
	category: IconCategory | "all";
	size: number;
	primary?: string;
	secondary?: string;
	openSlug?: string;
}

export function applySecondary(
	state: IconsStudioState,
	secondary: string | undefined,
): IconsStudioState {
	const variant =
		secondary && !state.variant.startsWith("DuoTone")
			? "DuoTone"
			: state.variant;
	return { ...state, variant, secondary };
}

export function resetDockState(state: IconsStudioState): IconsStudioState {
	return {
		...state,
		variant: INITIAL_STATE.variant,
		category: INITIAL_STATE.category,
		size: INITIAL_STATE.size,
		primary: undefined,
		secondary: undefined,
	};
}

const INITIAL_STATE: IconsStudioState = {
	query: "",
	variant: "Outline",
	category: "all",
	size: 28,
	primary: undefined,
	secondary: undefined,
	openSlug: undefined,
};

export function IconsStudio({
	catalog,
	publishedItems,
	resolveIcon = lookupWebIcon,
}: {
	readonly catalog: readonly IconCatalogEntry[];
	readonly publishedItems: readonly string[];
	readonly resolveIcon?: IconResolver;
}) {
	const [state, setState] = useState(INITIAL_STATE);
	const [contentWidth, setContentWidth] = useState<number>();
	const [sheetEntry, setSheetEntry] = useState<IconCatalogEntry>();
	const [dock, setDock] = useState<HTMLElement | null>(null);
	const brandCount = catalog.filter(
		(entry) => entry.category === "brands",
	).length;
	const iconCount = catalog.length - brandCount;
	const openerRef = useRef<HTMLElement | null>(null);
	const sheetOpenRef = useRef(false);
	const beginFilterRef = useRef<
		(
			query: string,
			variant: IconVariant,
			category: IconCategory | "all",
		) => void
	>(() => {});
	const setQuery = useCallback(
		(query: string) => {
			beginFilterRef.current(query, state.variant, state.category);
			setState((current) => ({ ...current, query }));
		},
		[state.category, state.variant],
	);
	const onRegisterFilter = useCallback(
		(
			begin: (
				nextQuery: string,
				nextVariant: IconVariant,
				nextCategory: IconCategory | "all",
			) => void,
		) => {
			beginFilterRef.current = begin;
		},
		[],
	);
	const reset = () => {
		if (
			state.variant !== INITIAL_STATE.variant ||
			state.category !== INITIAL_STATE.category
		) {
			beginFilterRef.current(
				state.query,
				INITIAL_STATE.variant,
				INITIAL_STATE.category,
			);
		}
		setState((current) => resetDockState(current));
	};
	const openSheet = useCallback(
		(slug: string) => {
			if (!sheetOpenRef.current)
				openerRef.current = captureFocusTarget(document);
			sheetOpenRef.current = true;
			const entry = catalog.find((item) => item.slug === slug);
			if (entry) setSheetEntry(entry);
			setState((current) => ({ ...current, openSlug: slug }));
		},
		[catalog],
	);
	const navigateSheet = (direction: -1 | 1) => {
		const visible = filterCatalog(
			catalog,
			state.query,
			state.variant,
			state.category,
		).map(({ slug }) => slug);
		const next = state.openSlug
			? nextVisibleSlug(visible, state.openSlug, direction)
			: undefined;
		if (next) openSheet(next);
	};
	const closeSheet = () => {
		sheetOpenRef.current = false;
		setState((current) => ({ ...current, openSlug: undefined }));
	};

	useEffect(() => {
		setDock(document.querySelector<HTMLElement>("[data-icons-dock]"));
	}, []);

	return (
		<>
			<IconsHero
				iconCount={iconCount}
				brandCount={brandCount}
				contentWidth={contentWidth}
				specimen={
					catalog.length ? (
						<IconSpecimen
							catalog={catalog}
							resolveIcon={resolveIcon}
							primary={state.primary}
							secondary={state.secondary}
							onOpen={openSheet}
						/>
					) : undefined
				}
			/>
			<IconGrid
				catalog={catalog}
				query={state.query}
				variant={state.variant}
				category={state.category}
				size={state.size}
				primary={state.primary}
				secondary={state.secondary}
				openSlug={state.openSlug}
				resolveIcon={resolveIcon}
				onOpen={openSheet}
				onBeforeFilter={onRegisterFilter}
				onContentWidthChange={setContentWidth}
			/>
			{catalog.length > 0 ? (
				<IconDock
					catalog={catalog}
					query={state.query}
					category={state.category}
					variant={state.variant}
					size={state.size}
					primary={state.primary}
					secondary={state.secondary}
					shown={
						filterCatalog(catalog, state.query, state.variant, state.category)
							.length
					}
					resolveIcon={resolveIcon}
					onQueryChange={setQuery}
					onVariantChange={(variant) => {
						beginFilterRef.current(state.query, variant, state.category);
						setState((current) => ({ ...current, variant }));
					}}
					onCategoryChange={(category) => {
						beginFilterRef.current(state.query, state.variant, category);
						setState((current) => ({ ...current, category }));
					}}
					onSizeChange={(size) => setState((current) => ({ ...current, size }))}
					onPrimaryChange={(primary) =>
						setState((current) => ({ ...current, primary }))
					}
					onSecondaryChange={(secondary) => {
						const nextVariant =
							secondary && !state.variant.startsWith("DuoTone")
								? "DuoTone"
								: state.variant;
						if (nextVariant !== state.variant) {
							beginFilterRef.current(state.query, nextVariant, state.category);
						}
						setState((current) => applySecondary(current, secondary));
					}}
					onReset={reset}
				/>
			) : null}
			{sheetEntry ? (
				<IconSheet
					entry={sheetEntry}
					open={state.openSlug !== undefined}
					returnFocusTarget={openerRef.current}
					variant={state.variant}
					size={state.size}
					primary={state.primary}
					secondary={state.secondary}
					catalog={catalog}
					publishedItems={publishedItems}
					query={state.query}
					resolveIcon={resolveIcon}
					dock={dock}
					category={state.category}
					onClose={closeSheet}
					onPrev={() => navigateSheet(-1)}
					onNext={() => navigateSheet(1)}
				/>
			) : null}
		</>
	);
}
