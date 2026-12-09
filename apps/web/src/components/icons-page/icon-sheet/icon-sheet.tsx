"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useI18n } from "@forge614-design/i18n/react";
import type { AnyIconVariant, IconVariant } from "@forge614-design/icons";
import type {
	IconCatalogEntry,
	IconCategory,
} from "@forge614-design/icons/catalog-types";
import { gsap } from "gsap";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import type { CSSProperties } from "react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { CopyButton } from "../../copy";
import { filterCatalog } from "../helpers/catalog-filter";
import { nextVisibleSlug } from "../helpers/next-visible-slug";
import { tileVariant } from "../helpers/tile-variant";
import type { IconResolver } from "../icon-tile";
import { SHEET_MOTION } from "./constants";
import { variantSlug } from "./helpers/commands";
import { formatJsx } from "./helpers/format-jsx";
import { formatSvg, sheetSvgColors } from "./helpers/format-svg";
import { sheetKeyAction } from "./helpers/sheet-key-action";
import {
	listenForSheetKeys,
	restoreFocus,
	setDockInert,
} from "./helpers/sheet-lifecycle";
import { sheetPhaseReducer } from "./helpers/sheet-phase";
import { useSheetMotion } from "./hooks/use-sheet-motion";
import { useStoredChoice } from "./hooks/use-stored-choice";
import { SheetAnatomy } from "./sheet-anatomy";
import { SheetInstall } from "./sheet-install";
import { SheetSizes } from "./sheet-sizes";
import { SheetSource } from "./sheet-source";
import { SheetUsage } from "./sheet-usage";
import { SheetVariants } from "./sheet-variants";

export function IconSheet({
	entry,
	variant,
	size,
	primary,
	secondary,
	onClose,
	onPrev,
	onNext,
	open = true,
	catalog,
	query = "",
	category = "all",
	resolveIcon,
	dock,
	returnFocusTarget,
	publishedItems,
}: {
	readonly entry: IconCatalogEntry;
	readonly variant: IconVariant;
	readonly size: number;
	readonly primary?: string;
	readonly secondary?: string;
	readonly onClose: () => void;
	readonly onPrev: () => void;
	readonly onNext: () => void;
	readonly open?: boolean;
	readonly catalog: readonly IconCatalogEntry[];
	readonly query?: string;
	readonly category?: IconCategory | "all";
	readonly resolveIcon: IconResolver;
	readonly dock: HTMLElement | null;
	readonly returnFocusTarget: HTMLElement | null;
	readonly publishedItems: readonly string[];
}) {
	const { t } = useI18n();
	const reducedMotion = useReducedMotion();
	const [phase, dispatchPhase] = useReducer(
		sheetPhaseReducer,
		open ? "opening" : "closed",
	);
	const [platform] = useStoredChoice("platform", "web", [
		"web",
		"react-native",
	] as const);
	const [sheetVariant, setSheetVariant] = useState<AnyIconVariant>(variant);
	const lastSheetOpenRef = useRef(false);
	const lastEntrySlugRef = useRef(entry.slug);
	const lastArtworkRef = useRef(
		`${entry.slug}:${entry.variants.some((item) => item === variant) ? variant : tileVariant(entry, variant)}`,
	);
	const initialSheetVariant = entry.variants.some((item) => item === variant)
		? variant
		: tileVariant(entry, variant);
	const [panel, setPanel] = useState<HTMLDivElement | null>(null);
	const [scrim, setScrim] = useState<HTMLDivElement | null>(null);
	const [body, setBody] = useState<HTMLDivElement | null>(null);
	const [stage, setStage] = useState<HTMLDivElement | null>(null);
	const [hasSvg, setHasSvg] = useState(false);
	const setSvg = useCallback((node: SVGSVGElement | null) => {
		setHasSvg(node !== null);
	}, []);
	const panelRef = useRef<HTMLDivElement | null>(null);
	const setPanelRef = useCallback((node: HTMLDivElement | null) => {
		panelRef.current = node;
		setPanel(node);
	}, []);
	const availableVariant = entry.variants.some((item) => item === sheetVariant)
		? sheetVariant
		: tileVariant(entry, variant);
	const jsx = formatJsx({
		name: entry.name,
		variant: availableVariant,
		size,
		primary,
		secondary,
	});
	const copySvg = useCallback(() => {
		const svg = stage?.querySelector<SVGSVGElement>("[data-base-icon]");
		return svg
			? formatSvg(svg.outerHTML, {
					size,
					...sheetSvgColors(availableVariant, primary, secondary),
				})
			: "";
	}, [availableVariant, primary, secondary, size, stage]);

	useEffect(() => {
		if (
			open &&
			(!lastSheetOpenRef.current || lastEntrySlugRef.current !== entry.slug)
		) {
			setSheetVariant(initialSheetVariant);
		}
		lastSheetOpenRef.current = open;
		lastEntrySlugRef.current = entry.slug;
	}, [entry.slug, initialSheetVariant, open]);
	useEffect(() => {
		dispatchPhase(open ? "OPEN" : "CLOSE");
	}, [open]);
	useEffect(() => {
		const artworkKey = `${entry.slug}:${availableVariant}`;
		const changed = lastArtworkRef.current !== artworkKey;
		lastArtworkRef.current = artworkKey;
		if (!open || !changed || reducedMotion || !stage) return;
		const context = gsap.context(() => {
			gsap.from(
				stage.querySelector("[data-base-icon]"),
				SHEET_MOTION.changeStage,
			);
		}, stage);
		return () => context.revert();
	}, [availableVariant, entry.slug, open, reducedMotion, stage]);
	useEffect(() => {
		setDockInert(dock, phase !== "closed");
		return () => {
			setDockInert(dock, false);
		};
	}, [dock, phase]);
	useEffect(() => {
		if (phase !== "closed") return;
		const frame = requestAnimationFrame(() => restoreFocus(returnFocusTarget));
		return () => cancelAnimationFrame(frame);
	}, [phase, returnFocusTarget]);
	const onOpenComplete = useCallback(() => dispatchPhase("OPEN_COMPLETE"), []);
	const onCloseComplete = useCallback(
		() => dispatchPhase("CLOSE_COMPLETE"),
		[],
	);
	useSheetMotion({
		phase,
		reducedMotion,
		panel,
		scrim,
		dock,
		content: body,
		stage,
		onOpenComplete,
		onCloseComplete,
	});

	const isDialogOpen = phase !== "closed";
	useEffect(() => {
		if (!isDialogOpen) return;
		const onDocumentKeyDown = (event: KeyboardEvent) => {
			if (phase === "closing" || event.defaultPrevented) return;
			const action = sheetKeyAction(
				event.key,
				event.target instanceof HTMLElement ? event.target : null,
				event,
			);
			if (!action) return;
			const visible = filterCatalog(catalog, query, variant, category).map(
				({ slug }) => slug,
			);
			const next = nextVisibleSlug(
				visible,
				entry.slug,
				action === "next" ? 1 : -1,
			);
			if (!next) return;
			event.preventDefault();
			(action === "next" ? onNext : onPrev)();
		};
		return listenForSheetKeys(document, onDocumentKeyDown);
	}, [
		catalog,
		entry.slug,
		isDialogOpen,
		onNext,
		onPrev,
		phase,
		query,
		category,
		variant,
	]);

	return (
		<Dialog.Root
			open={isDialogOpen}
			modal
			onOpenChange={(nextOpen) => {
				if (!nextOpen) onClose();
			}}
		>
			<Dialog.Portal keepMounted>
				<Dialog.Backdrop
					ref={setScrim}
					data-sheet-scrim=""
					className="fixed inset-0 z-40 bg-[color-mix(in_srgb,var(--ink)_40%,transparent)] opacity-0"
				/>
				<Dialog.Popup
					ref={setPanelRef}
					data-sheet-panel=""
					aria-label={t("icons.sheet.label")}
					initialFocus={() => panelRef.current}
					finalFocus={false}
					tabIndex={-1}
					inert={phase === "closing"}
					className="bg-raised fixed top-3 right-3 bottom-3 z-50 grid w-[460px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] overflow-hidden rounded-[28px] max-[900px]:left-3 max-[900px]:w-auto"
				>
					<div className="px-[22px] pt-[22px]">
						<div className="flex items-start justify-between gap-4">
							<div className="min-w-0">
								<Dialog.Title className="text-fg truncate text-[30px] leading-none font-medium tracking-[-0.045em]">
									{entry.name}
								</Dialog.Title>
								{/* i18n-ignore: Registry package names are code identifiers. */}
								<p className="text-dim mt-1 font-mono text-[12.5px]">
									{platform === "web" ? "icon" : "icon-native"}/{entry.slug}-
									{variantSlug(availableVariant)}
								</p>
							</div>
							<div className="flex gap-1.5">
								<button
									type="button"
									aria-label={t("icons.sheet.prev")}
									onClick={onPrev}
									className="bg-soft text-fg grid size-9 place-items-center rounded-xl"
								>
									<ArrowLeft aria-hidden="true" className="size-4" />
								</button>
								<button
									type="button"
									aria-label={t("icons.sheet.next")}
									onClick={onNext}
									className="bg-soft text-fg grid size-9 place-items-center rounded-xl"
								>
									<ArrowRight aria-hidden="true" className="size-4" />
								</button>
								<Dialog.Close
									aria-label={t("icons.sheet.close")}
									className="bg-soft text-fg grid size-9 place-items-center rounded-xl"
								>
									<X aria-hidden="true" className="size-4" />
								</Dialog.Close>
							</div>
						</div>
					</div>
					<div
						ref={setBody}
						data-sheet-body=""
						style={
							{
								"--icon-primary": primary,
								"--icon-secondary": secondary,
							} as CSSProperties
						}
						className="grid grid-cols-[minmax(0,1fr)] content-start gap-3.5 overflow-auto px-[22px] pt-[18px] pb-6"
					>
						<SheetAnatomy
							name={entry.name}
							variant={availableVariant}
							brand={entry.category === "brands"}
							resolveIcon={resolveIcon}
							reducedMotion={reducedMotion}
							onSvg={setSvg}
							onStage={setStage}
							primary={primary}
							secondary={secondary}
						/>
						<SheetVariants
							entry={entry}
							variant={sheetVariant}
							resolveIcon={resolveIcon}
							onChange={setSheetVariant}
						/>
						<SheetSizes
							name={entry.name}
							variant={availableVariant}
							resolveIcon={resolveIcon}
						/>
						<SheetInstall
							slug={entry.slug}
							variant={availableVariant}
							publishedItems={publishedItems}
						/>
						<SheetUsage
							name={entry.name}
							slug={entry.slug}
							variant={availableVariant}
							size={size}
							primary={primary}
							secondary={secondary}
						/>
						<div className="grid grid-cols-2 gap-1.5">
							<CopyButton
								text={jsx}
								label={t("icons.copyJsx")}
								idleText="icons.copyJsx"
								className="bg-fg text-on-fg h-10 rounded-xl text-[13px] font-medium"
							/>
							<CopyButton
								text=""
								getText={copySvg}
								disabled={!hasSvg}
								label={t("icons.copySvg")}
								idleText="icons.copySvg"
								className="bg-soft text-fg h-10 rounded-xl text-[13px]"
							/>
						</div>
						<SheetSource entry={entry} variant={availableVariant} />
						<div className="text-quiet hidden items-center justify-center gap-1.5 font-mono text-[11px] [@media(hover:hover)]:flex">
							<kbd className="bg-surface rounded-md px-1.5 py-0.5">←</kbd>
							<kbd className="bg-surface rounded-md px-1.5 py-0.5">→</kbd>
							{t("icons.hint.other")}
							{/* i18n-ignore: Esc is the literal keyboard key name. */}
							<kbd className="bg-surface ml-2 rounded-md px-1.5 py-0.5">
								Esc
							</kbd>
							{t("icons.hint.close")}
						</div>
					</div>
				</Dialog.Popup>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
