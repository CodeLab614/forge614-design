import { gsap } from "gsap";
import { type RefObject, useLayoutEffect } from "react";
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
				const header = root.querySelector("[data-site-header]");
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
				entrance
					.from(headlines, HOME_MOTION.headline, HOME_MOTION.positions.headline)
					.from(copy, HOME_MOTION.copy, HOME_MOTION.positions.copy);
			},
			root,
		);

		return () => media.revert();
	}, [rootRef]);
}
