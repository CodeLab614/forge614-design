import { gsap } from "gsap";
import { type RefObject, useLayoutEffect } from "react";
import { isPageTransitionArrival } from "../../page-transitions";
import { HOME_MOTION } from "../constants";

const MOTION_QUERY = "(prefers-reduced-motion: no-preference)";

export function useHomeMotion(rootRef: RefObject<HTMLElement | null>): void {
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
				const header = arriving
					? null
					: root.ownerDocument.querySelector("[data-site-header]");
				const headlines = root.querySelectorAll("[data-home-headline]");
				const copy = root.querySelectorAll("[data-home-copy]");
				const entrance = gsap.timeline({ defaults: HOME_MOTION.defaults });

				if (header) {
					entrance.from(
						header,
						HOME_MOTION.header,
						HOME_MOTION.positions.header,
					);
				}
				const headlineMotion = arriving
					? { ...HOME_MOTION.headline, duration: 0.48, stagger: 0.05 }
					: HOME_MOTION.headline;
				const copyMotion = arriving
					? { ...HOME_MOTION.copy, duration: 0.34, stagger: 0.04 }
					: HOME_MOTION.copy;
				entrance
					.from(
						headlines,
						headlineMotion,
						arriving ? 0.15 : HOME_MOTION.positions.headline,
					)
					.from(copy, copyMotion, arriving ? 0.28 : HOME_MOTION.positions.copy);
			},
			root,
		);

		return () => media.revert();
	}, [rootRef]);
}
