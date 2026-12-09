export interface HsvColor {
	h: number;
	s: number;
	v: number;
}

export function nextHsv(previous: HsvColor, hex: string): HsvColor {
	const next = hexToHsv(hex);
	return next.s < 0.08 || next.v === 0 ? { ...next, h: previous.h } : next;
}

export function normalizeHex(input: string): string | undefined {
	const hex = input.trim().replace(/^#/, "");
	if (/^[\da-f]{3}$/i.test(hex))
		return `#${hex
			.split("")
			.map((character) => character + character)
			.join("")
			.toLowerCase()}`;
	if (/^[\da-f]{6}$/i.test(hex)) return `#${hex.toLowerCase()}`;
	return undefined;
}

export function hexToHsv(hex: string): HsvColor {
	const normalized = normalizeHex(hex);
	if (!normalized) throw new Error("Expected a valid hexadecimal color");
	const red = Number.parseInt(normalized.slice(1, 3), 16) / 255;
	const green = Number.parseInt(normalized.slice(3, 5), 16) / 255;
	const blue = Number.parseInt(normalized.slice(5, 7), 16) / 255;
	const max = Math.max(red, green, blue);
	const min = Math.min(red, green, blue);
	const delta = max - min;
	let hue = 0;
	if (delta > 0) {
		if (max === red) hue = ((green - blue) / delta) % 6;
		else if (max === green) hue = (blue - red) / delta + 2;
		else hue = (red - green) / delta + 4;
		hue = (hue * 60 + 360) % 360;
	}
	return { h: hue, s: max === 0 ? 0 : delta / max, v: max };
}

export function hsvToHex({ h, s, v }: HsvColor): string {
	const chroma = v * s;
	const section = (((h % 360) + 360) % 360) / 60;
	const intermediate = chroma * (1 - Math.abs((section % 2) - 1));
	const offset = v - chroma;
	const rgb =
		section < 1
			? [chroma, intermediate, 0]
			: section < 2
				? [intermediate, chroma, 0]
				: section < 3
					? [0, chroma, intermediate]
					: section < 4
						? [0, intermediate, chroma]
						: section < 5
							? [intermediate, 0, chroma]
							: [chroma, 0, intermediate];
	return `#${rgb
		.map((value) =>
			Math.round((value + offset) * 255)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

export function isLightColor(hex: string): boolean {
	const normalized = normalizeHex(hex);
	if (!normalized) return false;
	const channels = [1, 3, 5].map(
		(offset) => Number.parseInt(normalized.slice(offset, offset + 2), 16) / 255,
	);
	const [red, green, blue] = channels.map((channel) =>
		channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
	);
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.179;
}
