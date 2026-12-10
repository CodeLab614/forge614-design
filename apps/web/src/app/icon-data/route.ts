import { ICON_DATA } from "../../../../../packages/icons/src/generated/icon-data";
import { ICON_DATA_VERSION } from "../../../../../packages/icons/src/generated/icon-data-version";
import { type IconDataMap, selectIconData } from "../../lib/icons/icon-data";

export async function GET(request: Request): Promise<Response> {
	const url = new URL(request.url);
	const version = url.searchParams.get("v");
	if (version !== ICON_DATA_VERSION)
		return Response.json(
			{
				error: "Icon data version is missing or no longer current.",
				currentVersion: ICON_DATA_VERSION,
			},
			{ status: 404 },
		);
	const rawIds = url.searchParams.get("ids");
	const ids = rawIds?.split(",").filter(Boolean) ?? [];
	const selection = selectIconData(ids, ICON_DATA as IconDataMap);
	if (!selection.ok)
		return Response.json(
			{ error: selection.error },
			{ status: selection.status },
		);
	return Response.json(
		{ data: selection.data },
		{
			headers: {
				"Cache-Control": "public, max-age=31536000, immutable",
			},
		},
	);
}
