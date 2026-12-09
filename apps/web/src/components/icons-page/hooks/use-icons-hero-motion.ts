"use client";

import { gsap } from "gsap";
import { type RefObject, useLayoutEffect } from "react";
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
				const header = root.querySelector("[data-site-header]");
				const headline = root.querySelector("[data-icons-headline]");
				const lead = root.querySelector("[data-icons-lead]");
				const entrance = gsap.timeline({ defaults: ICONS_MOTION.defaults });

				if (header) {
					entrance.from(
						header,
						ICONS_MOTION.header,
						ICONS_MOTION.positions.header,
					);
				}
				if (headline) {
					entrance.from(
						headline,
						ICONS_MOTION.headline,
						ICONS_MOTION.positions.headline,
					);
				}
				if (lead) {
					entrance.from(lead, ICONS_MOTION.lead, ICONS_MOTION.positions.lead);
				}
			},
			root,
		);

		return () => media.revert();
	}, [rootRef]);
}
