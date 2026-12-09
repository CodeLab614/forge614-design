import type {
	ColorIconSource,
	DuoToneIconSource,
	ExpandedOutlineIconSource,
	FillIconSource,
	StrokedOutlineIconSource,
} from "../../../../../packages/icons/src/geometry";

export const MAX_ICON_DATA_IDS = 80;

export type IconDataSource =
	| FillIconSource
	| StrokedOutlineIconSource
	| ExpandedOutlineIconSource
	| DuoToneIconSource
	| ColorIconSource;

export type IconDataMap = Readonly<Record<string, IconDataSource>>;

export type IconDataSelection =
	| { readonly ok: true; readonly data: Record<string, IconDataSource> }
	| {
			readonly ok: false;
			readonly status: 400 | 404;
			readonly error: string;
	  };

export function selectIconData(
	requestedIds: readonly string[],
	iconData: IconDataMap,
): IconDataSelection {
	if (requestedIds.length === 0)
		return { ok: false, status: 400, error: "Provide at least one icon id." };
	if (requestedIds.length > MAX_ICON_DATA_IDS)
		return {
			ok: false,
			status: 400,
			error: `At most ${MAX_ICON_DATA_IDS} icon ids may be requested at once.`,
		};
	const invalid = requestedIds.find(
		(id) =>
			!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) ||
			["constructor", "toString", "__proto__"].includes(id),
	);
	if (invalid)
		return {
			ok: false,
			status: 400,
			error: `Invalid icon id: ${invalid}`,
		};
	const unknown = requestedIds.find((id) => !Object.hasOwn(iconData, id));
	if (unknown)
		return {
			ok: false,
			status: 404,
			error: `Unknown icon id: ${unknown}`,
		};
	const uniqueIds = [...new Set(requestedIds)];
	const data = Object.create(null) as Record<string, IconDataSource>;
	for (const id of uniqueIds) {
		const source = iconData[id];
		if (source) data[id] = source;
	}
	return {
		ok: true,
		data,
	};
}
