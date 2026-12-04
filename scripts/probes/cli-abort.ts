import * as p from "@clack/prompts";

/** Presenta un error de CLI y termina con el mismo código de salida en los comandos que lo usan. */
function abort(title: string, detail?: string): never {
	p.log.error(title);
	if (detail !== undefined) {
		p.note(detail, "Por qué");
	}
	p.outro("No se ha modificado nada.");
	process.exit(1);
}

export { abort };
