/**
 * Detección de copy hardcodeado.
 *
 * Este módulo existe porque "ya migramos lo de hoy" no protege de nada: mañana alguien escribe
 * `<Button>Guardar</Button>` y el sistema entero deja de significar lo que dice.
 *
 * ## No es un `grep`
 *
 * Buscar cadenas y decidir por su aspecto si "parecen copy" falla en las dos direcciones: marca
 * `className="flex items-center"`, `href="/settings"` y `code="INVALID_CREDENTIALS"`, y no marca
 * `"Guardar"` —una palabra corriente que también es un identificador plausible—.
 *
 * Aquí se parsea el fichero con el AST de TypeScript y se pregunta otra cosa:
 *
 * > ¿está esta cadena en un sitio donde **solo** puede ser texto para una persona?
 *
 * Un `JsxText` lo es siempre. Un atributo `placeholder` lo es siempre. `className` no lo es nunca,
 * y por eso ni se mira. La precisión no viene de adivinar el contenido, viene de conocer el
 * contexto.
 *
 * ## Qué se mira
 *
 * ```
 * JsxText                          <button>Guardar</button>
 * atributos de una lista cerrada   placeholder, alt, aria-label, accessibilityLabel, title…
 * propiedades de una lista cerrada { title: "…" }, { label: "…" }  — metadata, opciones de pantalla, toasts
 * llamadas conocidas               toast.success("…"), Alert.alert("…")
 * mensajes de Zod                  z.string().min(8, "…")
 * ```
 *
 * ## Qué NO se mira, y por qué
 *
 * `className`, `href`, `variant`, `code`, `name`, `keyboardType`, `autoComplete`,
 * `textContentType` y todo lo que no esté en las listas cerradas. Un identificador técnico no es
 * copy, y traducirlo rompería el programa.
 *
 * Dentro de `className`, `classNames`, `style`, `styles` e `icons` no se mira **nada**, ni siquiera
 * las propiedades de la lista: ahí una clave llamada `description` es un selector CSS, no una
 * descripción.
 *
 * Solo se analizan las rutas declaradas en `SCAN_ROOTS`.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";

import {
	IGNORE_LOOKBEHIND,
	IGNORE_MARKER,
	IGNORE_PATTERN,
	IGNORED_DIRECTORIES,
	SCAN_ROOTS,
} from "./constants.ts";
import type { HardcodedHit, Problem } from "./types.ts";

/** Al menos una letra de cualquier alfabeto. Un `"/"`, un `"—"` o un emoji no son copy. */
const HAS_LETTER = /\p{L}/u;

/** Atributos JSX cuyo valor literal solo puede ser texto para una persona. */
const USER_FACING_ATTRIBUTES: ReadonlySet<string> = new Set([
	"accessibilityHint",
	"accessibilityLabel",
	"alt",
	"aria-description",
	"aria-label",
	"aria-placeholder",
	"aria-roledescription",
	"aria-valuetext",
	"drawerLabel",
	"headerTitle",
	"helperText",
	"label",
	"placeholder",
	"subtitle",
	"title",
]);

/** Propiedades de objeto con el mismo significado: metadata, opciones de pantalla, toasts. */
const USER_FACING_PROPERTIES: ReadonlySet<string> = new Set([
	"accessibilityHint",
	"accessibilityLabel",
	"alt",
	"description",
	"drawerLabel",
	"headerTitle",
	"helperText",
	"label",
	"message",
	"placeholder",
	"subtitle",
	"title",
]);

/**
 * Contenedores donde una propiedad con nombre de copy es, en realidad, un estilo o un recurso.
 * `toastOptions.classNames.description` es un selector CSS.
 */
const STYLE_CONTAINERS: ReadonlySet<string> = new Set([
	"className",
	"classNames",
	"icons",
	"style",
	"styles",
]);

/** Métodos de `toast` cuyo primer argumento literal es el texto que se muestra. */
const TOAST_METHODS: ReadonlySet<string> = new Set([
	"custom",
	"error",
	"info",
	"loading",
	"message",
	"success",
	"warning",
]);

/** Métodos de Zod cuyo **primer** argumento literal es el mensaje de validación. */
const ZOD_MESSAGE_FIRST: ReadonlySet<string> = new Set([
	"cuid",
	"date",
	"datetime",
	"email",
	"ip",
	"nonempty",
	"time",
	"ulid",
	"url",
	"uuid",
]);

/** Métodos de Zod cuyo **segundo** argumento literal es el mensaje de validación. */
const ZOD_MESSAGE_SECOND: ReadonlySet<string> = new Set([
	"endsWith",
	"gt",
	"gte",
	"includes",
	"length",
	"lt",
	"lte",
	"max",
	"min",
	"multipleOf",
	"refine",
	"regex",
	"startsWith",
]);

const EXTENSIONS: readonly string[] = [".ts", ".tsx"];

/** Los ficheros de UI first-party que se analizan, excluyendo tests. */
export function candidateFiles(root: string): readonly string[] {
	const found: string[] = [];

	const walk = (directory: string): void => {
		let entries: readonly string[];
		try {
			entries = readdirSync(directory);
		} catch {
			return;
		}
		for (const entry of [...entries].sort()) {
			if (IGNORED_DIRECTORIES.has(entry)) {
				continue;
			}
			const full = join(directory, entry);
			let stats: ReturnType<typeof statSync>;
			try {
				stats = statSync(full);
			} catch {
				continue;
			}
			if (stats.isDirectory()) {
				walk(full);
			} else if (
				stats.isFile() &&
				!/(?:^|\.)(?:test|spec)\./.test(entry) &&
				EXTENSIONS.some((extension) => entry.endsWith(extension))
			) {
				found.push(full);
			}
		}
	};

	for (const scanRoot of SCAN_ROOTS) {
		walk(join(root, scanRoot));
	}

	return found;
}

export interface IgnoreIndex {
	/** Líneas (1-indexadas) con un marcador válido. */
	readonly lines: ReadonlySet<number>;
	/** Marcadores escritos sin motivo: son un problema, no un permiso. */
	readonly problems: readonly Problem[];
}

/**
 * Localiza los `i18n-ignore` del fichero.
 *
 * Un marcador sin motivo no se ignora en silencio: se reporta. Si bastara con escribir la palabra,
 * el escape dejaría de ser una decisión documentada y pasaría a ser un interruptor.
 */
export function indexIgnores(relative: string, source: string): IgnoreIndex {
	const lines = new Set<number>();
	const problems: Problem[] = [];

	source.split("\n").forEach((line, index) => {
		if (!line.includes(IGNORE_MARKER)) {
			return;
		}
		if (IGNORE_PATTERN.test(line)) {
			lines.add(index + 1);
			return;
		}
		problems.push({
			scope: `${relative}:${index + 1}`,
			message: `\`${IGNORE_MARKER}\` sin motivo: se escribe \`${IGNORE_MARKER}: por qué\`, y sin explicación no silencia nada`,
		});
	});

	return { lines, problems };
}

/**
 * Profundidad máxima al recorrer una expresión.
 *
 * Una expresión de copy real tiene dos o tres niveles —un ternario dentro de una plantilla, poco
 * más—. El límite existe para que un fichero generado con una expresión anidada absurda no cueste
 * tiempo, no porque haya un caso legítimo que lo alcance.
 */
const MAX_EXPRESSION_DEPTH = 12;

/**
 * Los literales de texto que hay **dentro** de una expresión user-facing.
 *
 * La primera versión solo entendía un literal suelto, así que estos pasaban sin más:
 *
 * ```tsx
 * <button>{"Guardar"}</button>
 * <button>{condition ? "Guardar" : "Cancelar"}</button>
 * <p>{`Hola ${name}`}</p>
 * ```
 *
 * Ninguno es un caso raro: son la forma normal de escribir copy en JSX en cuanto hay una condición
 * o una interpolación. El escáner los daba por buenos y el sistema dejaba de significar lo que dice.
 *
 * ## Lo que NO hace
 *
 * **No sigue el origen de un valor.** `<Button>{label}</Button>` no se persigue hasta ver de dónde
 * sale `label`: eso es análisis de flujo de datos, y un escáner que lo intenta acaba marcando texto
 * que viene de una API o de una clave ya traducida. Aquí solo se miran los literales **presentes**
 * en la expresión.
 *
 * **No mira expresiones sueltas.** Solo se llama desde los contextos que el escáner ya considera
 * user-facing —un hijo de JSX, un atributo de la lista cerrada, una propiedad conocida, el mensaje
 * de un toast—. Por eso `className={cond ? "block" : "hidden"}` y `href={\`/users/${"${id}"}\`}` no
 * generan un solo falso positivo: nunca se llega a ellos.
 */
function userFacingLiterals(
	node: ts.Node | undefined,
	depth = 0,
): readonly string[] {
	if (node === undefined || depth > MAX_EXPRESSION_DEPTH) {
		return [];
	}

	if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
		return [node.text];
	}

	// `${cond ? "Hola" : "Hello"} ${name}` — el texto de una plantilla vive en tres sitios: la
	// cabecera, lo interpolado y el trozo literal que va detrás de cada interpolación. Antes solo se
	// miraban el primero y el tercero, así que un ternario interpolado no se visitaba nunca. Cada
	// expresión vuelve a pasar por aquí, no por un caso especial: si no, «plantilla dentro de
	// ternario dentro de plantilla» volvería a escaparse.
	if (ts.isTemplateExpression(node)) {
		return [
			node.head.text,
			...node.templateSpans.flatMap((span) => [
				...userFacingLiterals(span.expression, depth + 1),
				span.literal.text,
			]),
		].filter((part) => part.length > 0);
	}

	// Envoltorios que no cambian el valor.
	if (
		ts.isParenthesizedExpression(node) ||
		ts.isAsExpression(node) ||
		ts.isSatisfiesExpression(node) ||
		ts.isNonNullExpression(node) ||
		ts.isJsxExpression(node)
	) {
		return userFacingLiterals(node.expression, depth + 1);
	}

	// `cond ? "Guardar" : "Cancelar"` — las dos ramas se muestran, las dos cuentan.
	if (ts.isConditionalExpression(node)) {
		return [
			...userFacingLiterals(node.whenTrue, depth + 1),
			...userFacingLiterals(node.whenFalse, depth + 1),
		];
	}

	// Concatenación y ramas lógicas. Un `===` no se recorre: su literal es un valor comparado, no
	// texto que se muestre — `locale === "es" && "Hola"` marca «Hola» y no «es».
	if (ts.isBinaryExpression(node)) {
		const operator = node.operatorToken.kind;
		const carriesText =
			operator === ts.SyntaxKind.PlusToken ||
			operator === ts.SyntaxKind.AmpersandAmpersandToken ||
			operator === ts.SyntaxKind.BarBarToken ||
			operator === ts.SyntaxKind.QuestionQuestionToken;
		return carriesText
			? [
					...userFacingLiterals(node.left, depth + 1),
					...userFacingLiterals(node.right, depth + 1),
				]
			: [];
	}

	return [];
}

/** Los literales de un valor de atributo JSX: `x="…"`, `x={"…"}` y `x={cond ? "…" : "…"}`. */
function attributeTexts(
	initializer: ts.JsxAttributeValue | undefined,
): readonly string[] {
	return userFacingLiterals(initializer);
}

function propertyName(name: ts.PropertyName): string | undefined {
	if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
		return name.text;
	}
	return undefined;
}

/**
 * ¿Es esta expresión un **hijo** de JSX, y no el valor de un atributo?
 *
 * `<p>{x}</p>` sí; `placeholder={x}` no —ese lo mira la rama de atributos, con su lista cerrada—.
 * La distinción importa porque un hijo de JSX **siempre** se muestra, mientras que un atributo solo
 * es copy si está en la lista.
 */
function isJsxChild(node: ts.JsxExpression): boolean {
	const parent = node.parent;
	return (
		parent !== undefined &&
		(ts.isJsxElement(parent) ||
			ts.isJsxFragment(parent) ||
			ts.isJsxSelfClosingElement(parent))
	);
}

/**
 * Constructores cuyo objeto de opciones es **diagnóstico interno**, no copy.
 *
 * `AppError` lleva un `message` para diagnóstico interno, que nunca se muestra ni se serializa.
 * La frase que ve una persona la pone
 * la capa de presentación traduciendo el **código** del error, que es lo que sí es el contrato.
 *
 * Sin esta lista el escáner denunciaría cada mensaje de diagnóstico del repositorio y la única
 * salida sería un `i18n-ignore` con el mismo motivo repetido en cada sitio. Aquí está una vez.
 *
 * Es el mismo mecanismo que `STYLE_CONTAINERS`: un contenedor donde una propiedad con nombre de
 * copy significa otra cosa.
 */
const INTERNAL_ERROR_CONSTRUCTORS: ReadonlySet<string> = new Set([
	"AppError",
	"emailError",
	"normalizeError",
]);

/**
 * ¿Está este nodo dentro de las opciones de un error interno?
 *
 * Se comprueba por el **callee** de la llamada que lo contiene, no por el nombre de la propiedad:
 * así `message` sigue siendo copy en un `toast({ message })` y deja de serlo en un
 * `new AppError({ message })`, que es exactamente la distinción que hace falta.
 */
function insideInternalErrorOptions(node: ts.Node): boolean {
	let current: ts.Node | undefined = node.parent;
	while (current !== undefined) {
		if (ts.isCallExpression(current) || ts.isNewExpression(current)) {
			const callee = current.expression;
			if (
				ts.isIdentifier(callee) &&
				INTERNAL_ERROR_CONSTRUCTORS.has(callee.text)
			) {
				return true;
			}
		}
		current = current.parent;
	}
	return false;
}

/** ¿Está este nodo dentro de un `className`, `style` o similar? */
function insideStyleContainer(node: ts.Node): boolean {
	let current: ts.Node | undefined = node.parent;
	while (current !== undefined) {
		if (ts.isPropertyAssignment(current)) {
			const name = propertyName(current.name);
			if (name !== undefined && STYLE_CONTAINERS.has(name)) {
				return true;
			}
		}
		if (ts.isJsxAttribute(current) && ts.isIdentifier(current.name)) {
			if (STYLE_CONTAINERS.has(current.name.text)) {
				return true;
			}
		}
		current = current.parent;
	}
	return false;
}

/**
 * ¿Nace esta cadena de llamadas en `z`?
 *
 * Es lo que separa `z.string().min(8, "…")` —un mensaje de validación— de
 * `url.startsWith("http")` —una comprobación técnica—. Sin esta distinción, cualquier `.min(…)` o
 * `.startsWith(…)` del repositorio entraría como copy.
 */
function isZodChain(call: ts.CallExpression): boolean {
	let current: ts.Expression = call.expression;
	while (true) {
		if (ts.isPropertyAccessExpression(current)) {
			current = current.expression;
			continue;
		}
		if (ts.isCallExpression(current)) {
			current = current.expression;
			continue;
		}
		break;
	}
	return (
		ts.isIdentifier(current) && (current.text === "z" || current.text === "zod")
	);
}

export interface ScanResult {
	readonly hits: readonly HardcodedHit[];
	readonly problems: readonly Problem[];
	readonly filesScanned: number;
}

/** Analiza una fuente TypeScript/TSX en memoria. */
export function analyzeHardcodedSource(
	relative: string,
	contents: string,
): ScanResult {
	const problems: Problem[] = [];
	const hits: HardcodedHit[] = [];
	const ignores = indexIgnores(relative, contents);
	problems.push(...ignores.problems);
	const source = ts.createSourceFile(
		relative,
		contents,
		ts.ScriptTarget.ESNext,
		true,
		{
			".tsx": ts.ScriptKind.TSX,
			".ts": ts.ScriptKind.TS,
		}[relative.endsWith(".tsx") ? ".tsx" : ".ts"],
	);
	const lineOf = (position: number): number =>
		source.getLineAndCharacterOfPosition(position).line + 1;
	const report = (kind: string, text: string, position: number): void => {
		const line = lineOf(position);
		for (
			let candidate = line;
			candidate >= line - IGNORE_LOOKBEHIND;
			candidate -= 1
		) {
			if (ignores.lines.has(candidate)) return;
		}
		const collapsed = text.replace(/\s+/g, " ").trim();
		hits.push({
			file: relative,
			line,
			kind,
			text: collapsed.length > 60 ? `${collapsed.slice(0, 57)}…` : collapsed,
		});
	};
	const visit = (node: ts.Node): void => {
		if (ts.isJsxText(node)) {
			const raw = node.getFullText(source);
			const trimmed = raw.trim();
			if (HAS_LETTER.test(trimmed)) {
				const offset = raw.length - raw.trimStart().length;
				report("texto JSX", trimmed, node.getFullStart() + offset);
			}
		} else if (ts.isJsxExpression(node) && isJsxChild(node)) {
			if (!insideStyleContainer(node)) {
				for (const text of userFacingLiterals(node.expression)) {
					if (HAS_LETTER.test(text)) {
						report("expresión JSX", text, node.getStart(source));
					}
				}
			}
		} else if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name)) {
			if (
				USER_FACING_ATTRIBUTES.has(node.name.text) &&
				!insideStyleContainer(node)
			) {
				for (const text of attributeTexts(node.initializer)) {
					if (HAS_LETTER.test(text)) {
						report(`atributo ${node.name.text}`, text, node.getStart(source));
					}
				}
			}
		} else if (ts.isPropertyAssignment(node)) {
			const name = propertyName(node.name);
			if (
				name !== undefined &&
				USER_FACING_PROPERTIES.has(name) &&
				!insideStyleContainer(node) &&
				!insideInternalErrorOptions(node)
			) {
				for (const text of userFacingLiterals(node.initializer)) {
					if (HAS_LETTER.test(text)) {
						report(`propiedad ${name}`, text, node.getStart(source));
					}
				}
			}
		} else if (ts.isCallExpression(node)) {
			visitCall(node);
		}

		ts.forEachChild(node, visit);
	};

	const visitCall = (node: ts.CallExpression): void => {
		const callee = node.expression;
		if (ts.isIdentifier(callee) && callee.text === "toast") {
			reportArgument(node, 0, "toast");
			return;
		}

		if (!ts.isPropertyAccessExpression(callee)) {
			return;
		}

		const method = callee.name.text;
		const receiver = ts.isIdentifier(callee.expression)
			? callee.expression.text
			: "";

		if (receiver === "toast" && TOAST_METHODS.has(method)) {
			reportArgument(node, 0, `toast.${method}`);
			return;
		}

		if (receiver === "Alert" && method === "alert") {
			reportArgument(node, 0, "Alert.alert");
			reportArgument(node, 1, "Alert.alert");
			return;
		}

		if (!isZodChain(node)) {
			return;
		}
		if (ZOD_MESSAGE_FIRST.has(method)) {
			reportArgument(node, 0, `validación ${method}`);
		} else if (ZOD_MESSAGE_SECOND.has(method)) {
			reportArgument(node, 1, `validación ${method}`);
		}
	};

	const reportArgument = (
		node: ts.CallExpression,
		index: number,
		kind: string,
	): void => {
		const argument = node.arguments[index];
		if (argument === undefined) {
			return;
		}
		for (const text of userFacingLiterals(argument)) {
			if (HAS_LETTER.test(text)) {
				report(kind, text, argument.getStart(source));
			}
		}
	};

	visit(source);
	return { hits, problems, filesScanned: 1 };
}

export function scanHardcodedCopy(root = "."): ScanResult {
	const hits: HardcodedHit[] = [];
	const problems: Problem[] = [];
	const files = candidateFiles(root);

	for (const absolute of files) {
		const relative = absolute.startsWith(`${root}/`)
			? absolute.slice(root.length + 1)
			: absolute;

		let contents: string;
		try {
			contents = readFileSync(absolute, "utf8");
		} catch {
			problems.push({ scope: relative, message: "no se pudo leer" });
			continue;
		}

		const analysis = analyzeHardcodedSource(relative, contents);
		hits.push(...analysis.hits);
		problems.push(...analysis.problems);
	}

	hits.sort(
		(left, right) =>
			left.file.localeCompare(right.file) || left.line - right.line,
	);

	return { hits, problems, filesScanned: files.length };
}
