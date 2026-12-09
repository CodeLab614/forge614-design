/**
 * Analizador XML estricto, escrito para **rechazar**.
 *
 * ## Por qué existe, y por qué no es una expresión regular
 *
 * Un SVG pegado desde fuera es entrada no confiable.
 * Decidir si contiene un `<script>`, un manejador `onload` o una entidad externa buscando cadenas
 * dentro del texto es exactamente la clase de comprobación que se esquiva con un espacio de más, un
 * salto de línea o una mayúscula distinta. Este módulo recorre el documento **carácter a carácter**
 * y construye un árbol de elementos; a partir de ahí, decidir qué se admite es mirar nombres de
 * etiqueta y de atributo, no adivinar sobre texto.
 *
 * ## Por qué propio y no una dependencia
 *
 * Porque lo que necesitamos es lo contrario de un parser normal. Un parser de terceros existe para
 * **interpretar bien** todo lo que la especificación admite; este existe para **negarse** ante todo
 * lo que no entienda. `<!DOCTYPE`, `<!ENTITY`, CDATA, instrucciones de proceso y cualquier entidad
 * que no sea una de las cinco predefinidas de XML son motivo de rechazo, no algo que haya que
 * resolver correctamente. Una dependencia introduciría un comportamiento más permisivo del
 * necesario.
 *
 * ## Qué acepta
 *
 * ```
 * <?xml … ?>        solo como primera construcción del documento, y se descarta
 * <!-- … -->        se descarta
 * <tag a="1"/>      elemento vacío
 * <tag>…</tag>      elemento con hijos
 * &amp; &lt; &gt; &quot; &apos;    las cinco entidades predefinidas
 * ```
 *
 * Todo lo demás produce un error con su posición. El texto suelto **sí** se conserva —lo necesita
 * `<title>`, cuyo contenido se descarta más adelante—, pero nunca se reemite: ningún artefacto
 * generado lleva texto procedente del documento de entrada.
 */

/** Un atributo, con el valor ya decodificado. */
export interface XmlAttribute {
	readonly name: string;
	readonly value: string;
}

/** Un elemento del árbol. Los nodos de texto viven en `text`, concatenados y en orden. */
export interface XmlElement {
	readonly name: string;
	readonly attributes: readonly XmlAttribute[];
	readonly children: readonly XmlElement[];
	/** Texto directo de este elemento, ya decodificado. Vacío en la inmensa mayoría de los casos. */
	readonly text: string;
}

/** Unión discriminada para tratar explícitamente los errores del parser. */
export type XmlParseResult =
	| { readonly kind: "ok"; readonly root: XmlElement }
	| { readonly kind: "error"; readonly message: string };

/** Las cinco entidades predefinidas de XML. No hay más, y no se resuelve ninguna otra. */
const PREDEFINED_ENTITIES: ReadonlyMap<string, string> = new Map([
	["amp", "&"],
	["lt", "<"],
	["gt", ">"],
	["quot", '"'],
	["apos", "'"],
]);

function isWhitespace(character: string): boolean {
	return (
		character === " " ||
		character === "\t" ||
		character === "\n" ||
		character === "\r"
	);
}

/** Primer carácter de un nombre XML, restringido a lo que un SVG legítimo usa. */
function isNameStart(character: string): boolean {
	return (
		(character >= "a" && character <= "z") ||
		(character >= "A" && character <= "Z") ||
		character === "_" ||
		character === ":"
	);
}

function isNameChar(character: string): boolean {
	return (
		isNameStart(character) ||
		(character >= "0" && character <= "9") ||
		character === "-" ||
		character === "."
	);
}

class XmlError extends Error {
	constructor(message: string, offset: number) {
		super(`${message} (posición ${offset})`);
		this.name = "XmlError";
	}
}

/**
 * El analizador. Una instancia por documento: el cursor es su único estado mutable.
 *
 * WHY una clase y no funciones sueltas con un índice pasado a mano: el cursor lo mueven quince
 * operaciones distintas, y pasarlo y devolverlo en cada una convierte cada llamada en una
 * oportunidad de perder una posición.
 */
class XmlParser {
	private offset = 0;

	constructor(private readonly source: string) {}

	/**
	 * El carácter bajo el cursor, o `""` al final.
	 *
	 * WHY un método y no un getter: TypeScript **estrecha** el tipo de una propiedad tras compararla
	 * (`if (this.peek() === ">")`), y ese estrechamiento sobrevive a que el cursor avance, de modo que
	 * una comparación posterior con otro carácter se marca como imposible. Con una llamada no hay nada
	 * que estrechar y el análisis vuelve a ser correcto.
	 */
	private peek(): string {
		return this.source[this.offset] ?? "";
	}

	private atEnd(): boolean {
		return this.offset >= this.source.length;
	}

	private startsWith(literal: string): boolean {
		return this.source.startsWith(literal, this.offset);
	}

	private fail(message: string): never {
		throw new XmlError(message, this.offset);
	}

	private expect(literal: string): void {
		if (!this.startsWith(literal)) {
			this.fail(`se esperaba "${literal}"`);
		}
		this.offset += literal.length;
	}

	private skipWhitespace(): void {
		while (!this.atEnd() && isWhitespace(this.peek())) {
			this.offset += 1;
		}
	}

	/** Comentarios y declaración XML: lo único que se descarta en lugar de rechazarse. */
	private skipIgnorable(allowDeclaration: boolean): void {
		for (;;) {
			this.skipWhitespace();
			if (this.startsWith("<!--")) {
				const end = this.source.indexOf("-->", this.offset + 4);
				if (end === -1) {
					this.fail("comentario sin cerrar");
				}
				this.offset = end + 3;
				continue;
			}
			if (allowDeclaration && this.startsWith("<?xml")) {
				const end = this.source.indexOf("?>", this.offset + 5);
				if (end === -1) {
					this.fail("declaración XML sin cerrar");
				}
				this.offset = end + 2;
				continue;
			}
			return;
		}
	}

	/** Rechaza, con su nombre, toda construcción `<!…` o `<?…` que no sea un comentario. */
	private rejectUnsupportedDeclaration(): void {
		if (this.startsWith("<![CDATA[")) {
			this.fail("secciones CDATA no admitidas");
		}
		if (this.startsWith("<!DOCTYPE")) {
			this.fail(
				"declaraciones DOCTYPE no admitidas: son la vía de las entidades externas",
			);
		}
		if (this.startsWith("<!ENTITY")) {
			this.fail("declaraciones ENTITY no admitidas");
		}
		if (this.startsWith("<!")) {
			this.fail("declaración no admitida");
		}
		if (this.startsWith("<?")) {
			this.fail("instrucciones de proceso no admitidas");
		}
	}

	private readName(): string {
		const start = this.offset;
		if (!isNameStart(this.peek())) {
			this.fail("se esperaba un nombre XML");
		}
		this.offset += 1;
		while (!this.atEnd() && isNameChar(this.peek())) {
			this.offset += 1;
		}
		return this.source.slice(start, this.offset);
	}

	/**
	 * Decodifica las entidades de un texto ya delimitado.
	 *
	 * WHY se rechazan las referencias numéricas (`&#38;`): un icono no las necesita nunca, y su único
	 * uso realista aquí sería ofuscar un valor que las comprobaciones posteriores buscarían en claro.
	 */
	private decode(raw: string): string {
		let output = "";
		let index = 0;
		while (index < raw.length) {
			const character = raw[index] ?? "";
			if (character !== "&") {
				output += character;
				index += 1;
				continue;
			}
			const semicolon = raw.indexOf(";", index + 1);
			if (semicolon === -1) {
				this.fail('"&" suelto: en XML se escribe "&amp;"');
			}
			const name = raw.slice(index + 1, semicolon);
			const resolved = PREDEFINED_ENTITIES.get(name);
			if (resolved === undefined) {
				this.fail(
					`entidad "&${name};" no admitida: solo se aceptan &amp; &lt; &gt; &quot; y &apos;`,
				);
			}
			output += resolved;
			index = semicolon + 1;
		}
		return output;
	}

	private readAttributeValue(): string {
		const quote = this.peek();
		if (quote !== '"' && quote !== "'") {
			this.fail("el valor de un atributo debe ir entre comillas");
		}
		this.offset += 1;
		const start = this.offset;
		while (!this.atEnd() && this.peek() !== quote) {
			if (this.peek() === "<") {
				this.fail('"<" dentro del valor de un atributo');
			}
			this.offset += 1;
		}
		if (this.atEnd()) {
			this.fail("valor de atributo sin cerrar");
		}
		const raw = this.source.slice(start, this.offset);
		this.offset += 1;
		return this.decode(raw);
	}

	/**
	 * Lee un elemento completo, con sus hijos.
	 *
	 * `depth` acota la recursión: un documento con miles de niveles anidados no es un icono, es una
	 * forma de agotar la pila. Cortar con un error es preferible a caerse.
	 */
	private readElement(depth: number): XmlElement {
		if (depth > MAX_DEPTH) {
			this.fail(`anidamiento de más de ${MAX_DEPTH} niveles`);
		}

		this.expect("<");
		const name = this.readName();

		const attributes: XmlAttribute[] = [];
		const seen = new Set<string>();
		for (;;) {
			if (this.atEnd()) {
				this.fail(`elemento <${name}> sin cerrar`);
			}
			const hadSpace = isWhitespace(this.peek());
			this.skipWhitespace();
			if (this.startsWith("/>")) {
				this.offset += 2;
				return { name, attributes, children: [], text: "" };
			}
			if (this.peek() === ">") {
				this.offset += 1;
				break;
			}
			if (!hadSpace) {
				this.fail("faltan espacios entre atributos");
			}
			const attributeName = this.readName();
			if (seen.has(attributeName)) {
				this.fail(`atributo duplicado "${attributeName}"`);
			}
			seen.add(attributeName);
			this.skipWhitespace();
			this.expect("=");
			this.skipWhitespace();
			attributes.push({
				name: attributeName,
				value: this.readAttributeValue(),
			});
		}

		const children: XmlElement[] = [];
		let text = "";
		for (;;) {
			if (this.atEnd()) {
				this.fail(`elemento <${name}> sin cerrar`);
			}
			if (this.startsWith("</")) {
				this.offset += 2;
				const closing = this.readName();
				if (closing !== name) {
					this.fail(`</${closing}> cierra un <${name}>`);
				}
				this.skipWhitespace();
				this.expect(">");
				return { name, attributes, children, text: this.decode(text) };
			}
			if (this.startsWith("<!--")) {
				this.skipIgnorable(false);
				continue;
			}
			// Todo lo demás que empiece por `<!` o `<?` se rechaza por nombre, para que el mensaje diga
			// exactamente qué construcción se encontró en lugar de un genérico "carácter inesperado".
			this.rejectUnsupportedDeclaration();
			if (this.peek() === "<") {
				children.push(this.readElement(depth + 1));
				continue;
			}
			const nextTag = this.source.indexOf("<", this.offset);
			const end = nextTag === -1 ? this.source.length : nextTag;
			text += this.source.slice(this.offset, end);
			this.offset = end;
		}
	}

	parse(): XmlElement {
		this.skipIgnorable(true);
		// Las declaraciones de la prolog se rechazan **por su nombre**, no como "carácter inesperado":
		// `<!DOCTYPE` es la vía por la que entra una entidad externa, y quien pegó el SVG tiene que
		// leer exactamente eso.
		this.rejectUnsupportedDeclaration();
		if (this.peek() !== "<") {
			this.fail("el documento no empieza por un elemento");
		}
		const root = this.readElement(0);
		this.skipIgnorable(false);
		if (!this.atEnd()) {
			this.fail("hay contenido después del elemento raíz");
		}
		return root;
	}
}

/** Profundidad máxima de anidamiento. Un icono real no pasa de tres o cuatro niveles. */
const MAX_DEPTH = 32;

/** Tamaño máximo del documento, en caracteres. Un icono de 200 KB no es un icono. */
export const MAX_SVG_LENGTH = 200_000;

/**
 * Analiza un documento XML.
 *
 * Nunca lanza: el fallo se devuelve como valor, porque quien llama siempre tiene que decidir qué
 * mensaje darle a la persona.
 */
export function parseXml(source: string): XmlParseResult {
	if (source.length > MAX_SVG_LENGTH) {
		return {
			kind: "error",
			message: `el documento ocupa ${source.length} caracteres y el máximo son ${MAX_SVG_LENGTH}`,
		};
	}
	try {
		return { kind: "ok", root: new XmlParser(source).parse() };
	} catch (error) {
		if (error instanceof XmlError) {
			return { kind: "error", message: error.message };
		}
		throw error;
	}
}

/** El valor de un atributo, o `undefined`. Comparación sensible a mayúsculas, como manda XML. */
export function attribute(
	element: XmlElement,
	name: string,
): string | undefined {
	return element.attributes.find((candidate) => candidate.name === name)?.value;
}
