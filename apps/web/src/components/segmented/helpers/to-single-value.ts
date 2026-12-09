/** Reports the selected Base UI group value when a single option remains selected. */
export function toSingleValue(
	groupValue: string[],
	onValueChange?: (value: string) => void,
): void {
	const [value] = groupValue;
	if (value) {
		onValueChange?.(value);
	}
}
