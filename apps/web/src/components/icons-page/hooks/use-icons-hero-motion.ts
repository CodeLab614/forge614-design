"use client";

import { gsap } from "gsap";
import { type RefObject, useLayoutEffect } from "react";
import { isPageTransitionArrival } from "../../page-transitions";
import { ICONS_MOTION } from "../constants";

const MOTION_QUERY = "(prefers-reduced-motion: no-preference)";

export function useIconsHeroMotion(
	rootRef: RefObject<HTMLElement | null>,
): void {
	useLayoutEffect(() => {
		const root = rootRef.current;
		if (!root) {
			return undefined;
		}

		const media = gsap.matchMedia();
		media.add(
			MOTION_QUERY,
			() => {
				const arriving = isPageTransitionArrival();
				const header = root.querySelector("[data-site-header]");
				const headline = root.querySelector("[data-icons-headline]");
				const lead = root.querySelector("[data-icons-lead]");
				const entrance = gsap.timeline({ defaults: ICONS_MOTION.defaults });

				if (header && !arriving) {
					entrance.from(
						header,
						ICONS_MOTION.header,
						ICONS_MOTION.positions.header,
					);
				}
				if (headline) {
					entrance.from(
						headline,
						arriving
							? { ...ICONS_MOTION.headline, duration: 0.48 }
							: ICONS_MOTION.headline,
						arriving ? 0.15 : ICONS_MOTION.positions.headline,
					);
				}
				if (lead) {
					entrance.from(
						lead,
						arriving
							? { ...ICONS_MOTION.lead, duration: 0.34 }
							: ICONS_MOTION.lead,
						arriving ? 0.28 : ICONS_MOTION.positions.lead,
					);
				}
			},
			root,
		);

		return () => media.revert();
	}, [rootRef]);
}
