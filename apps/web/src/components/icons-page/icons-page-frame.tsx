"use client";

import type { ReactNode } from "react";
import { useRef } from "react";
import { useIconsHeroMotion } from "./hooks/use-icons-hero-motion";

export function IconsPageFrame({ children }: { readonly children: ReactNode }) {
	const rootRef = useRef<HTMLDivElement>(null);
	useIconsHeroMotion(rootRef);

	return <div ref={rootRef}>{children}</div>;
}
