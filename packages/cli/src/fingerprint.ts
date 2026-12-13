import { createHash } from "node:crypto";

export function fingerprint(content: string | Uint8Array): string {
	const decoded =
		typeof content === "string"
			? content
			: new TextDecoder("utf-8").decode(content);
	const normalized = decoded.replace(/\r\n?/g, "\n");

	return createHash("sha256").update(normalized, "utf8").digest("hex");
}
