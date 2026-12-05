"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { COPIED_RESET_MS } from "./constants";
import { copyText } from "./copy-text";

export function useCopy() {
	const [copied, setCopied] = useState(false);
	const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(
		() => () => {
			if (resetTimer.current !== null) {
				clearTimeout(resetTimer.current);
			}
		},
		[],
	);

	const copy = useCallback(async (text: string): Promise<boolean> => {
		if (!(await copyText(text))) {
			return false;
		}

		setCopied(true);
		if (resetTimer.current !== null) {
			clearTimeout(resetTimer.current);
		}
		resetTimer.current = setTimeout(() => setCopied(false), COPIED_RESET_MS);
		return true;
	}, []);

	return { copied, copy };
}
