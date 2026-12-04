"use client";

import { type ReactNode, useRef } from "react";
import { useHomeMotion } from "./hooks/use-home-motion";

export function HomeShell({ children }: { children: ReactNode }) {
	const rootRef = useRef<HTMLDivElement>(null);
	useHomeMotion(rootRef);

	return (
		<div
			ref={rootRef}
			data-home-shell
			className="mx-auto grid max-w-[1510px] grid-cols-[minmax(0,1fr)] gap-3 p-3"
		>
			{children}
		</div>
	);
}
