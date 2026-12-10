import { join, resolve } from "node:path";
import { materializeRegistry } from "../../apps/web/src/lib/registry/storage";

async function main(): Promise<void> {
	const appRoot = join(resolve(import.meta.dirname, "../.."), "apps/web");
	await materializeRegistry(
		join(appRoot, "registry"),
		join(appRoot, "public/r"),
	);
	console.log("Registry materializado en apps/web/public/r/.");
}

if (import.meta.main)
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
