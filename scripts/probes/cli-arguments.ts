/** El valor de un flag `--nombre valor`, si está. */
function flag(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`);
	if (index === -1) {
		return undefined;
	}
	return process.argv[index + 1];
}

export { flag };
