/** El valor de un flag `--nombre valor`, si está. */
function flag(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`);
	if (index === -1) {
		return undefined;
	}
	return process.argv[index + 1];
}

export { flag };

/** Lee un flag y comprueba que aparece una sola vez y tiene valor. */
export function strictFlag(
	name: string,
	args = process.argv,
): string | undefined {
	const matches = args.flatMap((value, index) =>
		value === `--${name}` ? [index] : [],
	);
	if (matches.length > 1)
		throw new Error(`El flag --${name} no puede repetirse.`);
	const index = matches[0];
	if (index === undefined) return undefined;
	const value = args[index + 1];
	if (value === undefined || value.startsWith("--"))
		throw new Error(`Falta el valor de --${name}.`);
	return value;
}
