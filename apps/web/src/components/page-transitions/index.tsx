"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	Children,
	cloneElement,
	type ReactElement,
	type ReactNode,
	useEffect,
	useRef,
	ViewTransition,
} from "react";

export const TRANSITION_NAMES = {
	header: "forge614-site-header",
	dock: "forge614-icons-dock",
} as const;

export type TransitionDirection = "forward" | "back";

const TRANSITION_FALLBACK_MS = 1_500;
const NAVIGATION_FALLBACK_MS = 15_000;
const cancelNavigationRef: { current: (() => void) | null } = { current: null };

export function getPageTransitionDirection(
	targetPathname: string,
): TransitionDirection {
	return targetPathname === "/" ? "back" : "forward";
}

export function applyPageTransitionAttributes(
	root: HTMLElement,
	direction: TransitionDirection,
): void {
	root.dataset.pageTransitionDirection = direction;
}

export function clearPageTransitionAttributes(root: HTMLElement): void {
	delete root.dataset.pageTransitionDirection;
}

export function finishPageTransitionWhenReady(
	root: HTMLElement,
	finished?: Promise<unknown>,
	fallbackMs = TRANSITION_FALLBACK_MS,
): () => void {
	let done = false;
	const clear = () => {
		if (done) return;
		done = true;
		globalThis.clearTimeout(fallback);
		clearPageTransitionAttributes(root);
	};
	const fallback = globalThis.setTimeout(clear, fallbackMs);
	finished?.then(clear, clear);
	return () => {
		if (done) return;
		done = true;
		globalThis.clearTimeout(fallback);
	};
}

function beginPageNavigation(href: string): void {
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	const target = new URL(href, window.location.href);
	applyPageTransitionAttributes(
		document.documentElement,
		getPageTransitionDirection(target.pathname),
	);
	cancelNavigationRef.current?.();
	cancelNavigationRef.current = finishPageTransitionWhenReady(
		document.documentElement,
		undefined,
		NAVIGATION_FALLBACK_MS,
	);
}

export function PageTransitionProvider({
	children,
}: {
	readonly children: ReactNode;
}) {
	const pathname = usePathname();
	const previousPathname = useRef(pathname);

	useEffect(() => {
		if (previousPathname.current === pathname) return;
		previousPathname.current = pathname;
		const activeTransition = (
			document as Document & {
				activeViewTransition?: { finished: Promise<unknown> };
			}
		).activeViewTransition;
		cancelNavigationRef.current?.();
		cancelNavigationRef.current = finishPageTransitionWhenReady(
			document.documentElement,
			activeTransition?.finished,
		);
	}, [pathname]);

	return children;
}

export function isPageTransitionArrival(): boolean {
	return (
		typeof document !== "undefined" &&
		document.documentElement.hasAttribute("data-page-transition-direction")
	);
}

export function TransitionLink({
	href,
	children,
	onClick,
	...props
}: React.ComponentProps<typeof Link>) {
	const hrefValue = typeof href === "string" ? href : (href.pathname ?? "/");

	return (
		<Link
			{...props}
			href={href}
			transitionTypes={["dock"]}
			onClick={(event) => {
				onClick?.(event);
				if (
					!event.defaultPrevented &&
					event.button === 0 &&
					!event.metaKey &&
					!event.ctrlKey &&
					!event.shiftKey &&
					!event.altKey &&
					props.target !== "_blank" &&
					props.download === undefined
				) {
					beginPageNavigation(hrefValue);
				}
			}}
		>
			{children}
		</Link>
	);
}

export function DockTransition({
	children,
}: {
	readonly children: ReactElement;
}) {
	const markedChild = cloneElement(
		Children.only(children) as ReactElement<Record<string, unknown>>,
		{ "data-transition-name": TRANSITION_NAMES.dock },
	);

	return (
		<ViewTransition name={TRANSITION_NAMES.dock} share="morph" default="none">
			{markedChild}
		</ViewTransition>
	);
}

export function SiteHeaderTransition({
	children,
}: {
	readonly children: ReactElement;
}) {
	const header = cloneElement(
		Children.only(children) as ReactElement<Record<string, unknown>>,
		{ "data-header-transition": TRANSITION_NAMES.header },
	);

	return (
		<ViewTransition name={TRANSITION_NAMES.header} share="morph">
			{header}
		</ViewTransition>
	);
}
