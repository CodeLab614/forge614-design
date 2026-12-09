export async function copyText(
	text: string,
	clipboard?: Pick<Clipboard, "writeText">,
): Promise<boolean> {
	try {
		const target =
			clipboard ??
			(typeof navigator === "undefined" ? undefined : navigator.clipboard);
		if (!target) {
			return false;
		}
		await target.writeText(text);
		return true;
	} catch {
		return false;
	}
}
