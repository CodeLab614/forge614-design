/**
 * El acumulador con el que se escribe una sonda, compartido por los validadores del repositorio.
 *
 * Una **sonda** (`probe`) es una comprobación que **ejecuta** el código y compara el resultado real
 * contra lo que el contrato promete. No es un test unitario y no hay framework: es el mismo patrón
 * que `i18n:validate` o `env:validate` —acumular problemas y salir con código distinto de 0—, con la
 * diferencia de que aquí el código bajo prueba se importa y se ejecuta en lugar de leerse.
 *
 * Es compartido por validadores y sondas para que todos registren los fallos y el volumen de
 * comprobaciones con la misma estructura.
 */

/** Un problema encontrado, con el ámbito al que pertenece. */
export interface Problem {
	readonly scope: string;
	readonly message: string;
}

/** Lo que devuelve un bloque de sondas: qué falló y cuántas comprobaciones se hicieron. */
export interface ProbeResult {
	readonly problems: readonly Problem[];
	readonly checks: number;
}

/** El acumulador con el que se escribe un bloque de sondas. */
export interface ProbeRun {
	/** Registra una comprobación booleana. `message` describe el fallo, no el acierto. */
	readonly check: (condition: boolean, message: string) => void;
	/** Igualdad por identidad (`Object.is`), para primitivos y referencias. */
	readonly equal: (actual: unknown, expected: unknown, label: string) => void;
	/** Igualdad estructural, para objetos y listas pequeñas. */
	readonly deepEqual: (
		actual: unknown,
		expected: unknown,
		label: string,
	) => void;
	readonly result: () => ProbeResult;
}

/** Representación estable de un valor para los mensajes de error. */
function show(value: unknown): string {
	if (typeof value === "string") {
		return JSON.stringify(value);
	}
	if (value === undefined) {
		return "undefined";
	}
	try {
		return JSON.stringify(value) ?? String(value);
	} catch {
		return String(value);
	}
}

/**
 * Crea un acumulador de sondas para un ámbito.
 *
 * WHY se cuentan las comprobaciones: un validador que deja de comprobar cosas sigue pasando en
 * verde. El número aparece en la salida, así que una caída se ve.
 */
export function probeRun(scope: string): ProbeRun {
	const problems: Problem[] = [];
	let checks = 0;

	const check = (condition: boolean, message: string): void => {
		checks += 1;
		if (!condition) {
			problems.push({ scope, message });
		}
	};

	return {
		check,
		equal: (actual, expected, label) => {
			check(
				Object.is(actual, expected),
				`${label}: se esperaba ${show(expected)} y es ${show(actual)}`,
			);
		},
		deepEqual: (actual, expected, label) => {
			check(
				JSON.stringify(actual) === JSON.stringify(expected),
				`${label}: se esperaba ${show(expected)} y es ${show(actual)}`,
			);
		},
		result: () => ({ problems, checks }),
	};
}
