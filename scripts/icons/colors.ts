/** Canonicaliza pinturas CSS seguras usadas por SVG, sin depender de un parser permisivo. */
export interface ParsedColor {
	readonly hex: string;
	readonly alpha: number;
	readonly converted: boolean;
}

const NAMED_COLOR_DATA = `
aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff
beige:f5f5dc bisque:ffe4c4 black:000000 blanchedalmond:ffebcd blue:0000ff
blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00
chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c
cyan:00ffff darkblue:00008b darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9
darkgreen:006400 darkgrey:a9a9a9 darkkhaki:bdb76b darkmagenta:8b008b darkolivegreen:556b2f
darkorange:ff8c00 darkorchid:9932cc darkred:8b0000 darksalmon:e9967a darkseagreen:8fbc8f
darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f darkturquoise:00ced1
darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff dimgray:696969 dimgrey:696969
dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff
gainsboro:dcdcdc ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000
greenyellow:adff2f grey:808080 honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082
ivory:fffff0 khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5 lawngreen:7cfc00
lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff
lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3
lightpink:ffb6c1 lightsalmon:ffa07a lightseagreen:20b2aa lightskyblue:87cefa
lightslategray:778899 lightslategrey:778899 lightsteelblue:b0c4de lightyellow:ffffe0
lime:00ff00 limegreen:32cd32 linen:faf0e6 magenta:ff00ff maroon:800000
mediumaquamarine:66cdaa mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db
mediumseagreen:3cb371 mediumslateblue:7b68ee mediumspringgreen:00fa9a mediumturquoise:48d1cc
mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa mistyrose:ffe4e1 moccasin:ffe4b5
navajowhite:ffdead navy:000080 oldlace:fdf5e6 olive:808000 olivedrab:6b8e23
orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa palegreen:98fb98
paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f
pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 rebeccapurple:663399 red:ff0000
rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460
seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb
slateblue:6a5acd slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f
steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0
violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32
`
	.trim()
	.split(/\s+/);

const NAMED_COLORS = new Map(
	NAMED_COLOR_DATA.map((entry) => {
		const [name, hex] = entry.split(":");
		return [name ?? "", hex ?? ""] as const;
	}),
);

function channel(value: string, percent: boolean): number | undefined {
	const parsed = Number(value);
	if (!Number.isFinite(parsed)) return undefined;
	if (percent)
		return parsed < 0 || parsed > 100
			? undefined
			: Math.round((parsed * 255) / 100);
	return Number.isInteger(parsed) && parsed >= 0 && parsed <= 255
		? parsed
		: undefined;
}

function alpha(value: string): number | undefined {
	if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return undefined;
	const parsed = Number(value);
	return parsed >= 0 && parsed <= 1 ? parsed : undefined;
}

/** Acepta hex, nombres CSS y rgb()/rgba() con canales enteros o porcentajes. */
export function parseCssColor(raw: string): ParsedColor | undefined {
	const value = raw.trim();
	const keyword = value.toLowerCase();
	if (keyword === "none" || keyword === "transparent") {
		return { hex: "none", alpha: 1, converted: keyword !== value };
	}
	if (keyword === "currentcolor") {
		return {
			hex: "currentColor",
			alpha: 1,
			converted: value !== "currentColor",
		};
	}
	if (/^#[0-9a-f]{3}$/i.test(value)) {
		const chars = value.slice(1).toLowerCase();
		return {
			hex: `#${[...chars].map((digit) => digit + digit).join("")}`,
			alpha: 1,
			converted: true,
		};
	}
	if (/^#[0-9a-f]{4}$/i.test(value)) {
		const chars = value.slice(1).toLowerCase();
		return {
			hex: `#${[...chars.slice(0, 3)].map((digit) => digit + digit).join("")}`,
			alpha: Number.parseInt(`${chars[3]}${chars[3]}`, 16) / 255,
			converted: true,
		};
	}
	if (/^#[0-9a-f]{6}$/i.test(value)) {
		return {
			hex: value.toLowerCase(),
			alpha: 1,
			converted: value !== value.toLowerCase(),
		};
	}
	if (/^#[0-9a-f]{8}$/i.test(value)) {
		return {
			hex: value.slice(0, 7).toLowerCase(),
			alpha: Number.parseInt(value.slice(7), 16) / 255,
			converted: true,
		};
	}
	const named = NAMED_COLORS.get(keyword);
	if (named !== undefined)
		return { hex: `#${named}`, alpha: 1, converted: true };

	const match = /^(rgba?)\((.*)\)$/i.exec(value);
	if (match === null) return undefined;
	const parts = (match[2] ?? "").split(",").map((part) => part.trim());
	const hasAlpha = match[1]?.toLowerCase() === "rgba";
	if (parts.length !== (hasAlpha ? 4 : 3)) return undefined;
	const rgb = parts.slice(0, 3).map((part) => {
		const percent = part.endsWith("%");
		return channel(percent ? part.slice(0, -1) : part, percent);
	});
	if (rgb.some((part) => part === undefined)) return undefined;
	const opacity = hasAlpha ? alpha(parts[3] ?? "") : 1;
	if (opacity === undefined) return undefined;
	const hex = `#${rgb.map((part) => (part ?? 0).toString(16).padStart(2, "0")).join("")}`;
	return { hex, alpha: opacity, converted: true };
}
