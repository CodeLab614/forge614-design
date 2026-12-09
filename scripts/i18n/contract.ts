/**
 * El contrato de locales, leído del código que lo declara.
 *
 * ## Por qué no está escrito aquí
 *
 * `SUPPORTED_LOCALES` y `DEFAULT_LOCALE` viven en `packages/i18n/src/locale.ts`, que es la fuente
 * canónica. Copiarlos en el validador crearía **dos declaraciones del mismo contrato**, y el día
 * que alguien añadiera un idioma al package sin tocar el script, el validador daría por bueno un
 * catálogo que a la aplicación le falta —o al revés—.
 *
 * ## Por qué se lee con el AST y no con una expresión regular
 *
 * `typescript` ya es una dependencia de la raíz, y leer el inicializador de una constante es
 * exactamente para lo que sirve un AST. Una expresión regular sobre `= [...]` se rompería con un
 * salto de línea, un comentario en medio o un `as const satisfies Locale`, y fallaría en silencio
 * devolviendo una lista vacía.
 *
 * El script **no importa** `@forge614-design/i18n`: leer su declaración como texto evita acoplar
 * esta utilidad de repositorio al sistema de resolución de paquetes.
 */

import { existsSync, readFileSync } from "node:fs";

import ts from "typescript";

import { I18N_PACKAGE_DIR, LOCALE_CONTRACT_FILE } from "./constants.ts";
import type { LocaleContract, Problem } from "./types.ts";

export type ContractResult =
	| { readonly kind: "ok"; readonly contract: LocaleContract }
	| { readonly kind: "error"; readonly problems: readonly Problem[] };

/** Quita `as const`, `satisfies X` y los paréntesis que envuelvan a una expresión. */
function unwrap(node: ts.Expression): ts.Expression {
	let current = node;
	while (
		ts.isAsExpression(current) ||
		ts.isSatisfiesExpression(current) ||
		ts.isParenthesizedExpression(current)
	) {
		current = current.expression;
	}
	return current;
}

/** El inicializador de una constante exportada del primer nivel del módulo. */
function initializerOf(
	source: ts.SourceFile,
	name: string,
): ts.Expression | undefined {
	for (const statement of source.statements) {
		if (!ts.isVariableStatement(statement)) {
			continue;
		}
		for (const declaration of statement.declarationList.declarations) {
			if (
				ts.isIdentifier(declaration.name) &&
				declaration.name.text === name &&
				declaration.initializer !== undefined
			) {
				return unwrap(declaration.initializer);
			}
		}
	}
	return undefined;
}

/**
 * Lee `SUPPORTED_LOCALES` y `DEFAULT_LOCALE` del package.
 *
 * Devuelve problemas en lugar de lanzar: quien llama los acumula con los demás y los imprime
 * juntos, que es como se comporta el resto de validadores del repositorio.
 */
export function readLocaleContract(root = "."): ContractResult {
	const path = `${root}/${LOCALE_CONTRACT_FILE}`;

	if (!existsSync(path)) {
		return {
			kind: "error",
			problems: [
				{
					scope: LOCALE_CONTRACT_FILE,
					message: "no existe: sin él no hay contrato de locales que validar",
				},
			],
		};
	}

	const source = ts.createSourceFile(
		LOCALE_CONTRACT_FILE,
		readFileSync(path, "utf8"),
		ts.ScriptTarget.ESNext,
		true,
	);

	const problems: Problem[] = [];

	const supportedNode = initializerOf(source, "SUPPORTED_LOCALES");
	const supported: string[] = [];
	if (
		supportedNode === undefined ||
		!ts.isArrayLiteralExpression(supportedNode)
	) {
		problems.push({
			scope: LOCALE_CONTRACT_FILE,
			message:
				"no declara `SUPPORTED_LOCALES` como una lista literal de cadenas",
		});
	} else {
		for (const element of supportedNode.elements) {
			const value = unwrap(element);
			if (ts.isStringLiteral(value)) {
				supported.push(value.text);
			} else {
				problems.push({
					scope: LOCALE_CONTRACT_FILE,
					message:
						"`SUPPORTED_LOCALES` contiene un elemento que no es una cadena literal",
				});
			}
		}
	}

	const defaultNode = initializerOf(source, "DEFAULT_LOCALE");
	let defaultLocale = "";
	if (defaultNode === undefined || !ts.isStringLiteral(defaultNode)) {
		problems.push({
			scope: LOCALE_CONTRACT_FILE,
			message: "no declara `DEFAULT_LOCALE` como una cadena literal",
		});
	} else {
		defaultLocale = defaultNode.text;
	}

	if (problems.length > 0) {
		return { kind: "error", problems };
	}

	if (supported.length === 0) {
		return {
			kind: "error",
			problems: [
				{
					scope: LOCALE_CONTRACT_FILE,
					message: "`SUPPORTED_LOCALES` está vacío",
				},
			],
		};
	}

	if (!supported.includes(defaultLocale)) {
		return {
			kind: "error",
			problems: [
				{
					scope: LOCALE_CONTRACT_FILE,
					message: `\`DEFAULT_LOCALE\` es "${defaultLocale}" y no está en \`SUPPORTED_LOCALES\` (${supported.join(", ")}): el fallback apuntaría a un idioma que no existe`,
				},
			],
		};
	}

	const duplicates = supported.filter(
		(locale, index) => supported.indexOf(locale) !== index,
	);
	if (duplicates.length > 0) {
		return {
			kind: "error",
			problems: [
				{
					scope: LOCALE_CONTRACT_FILE,
					message: `\`SUPPORTED_LOCALES\` repite ${[...new Set(duplicates)].join(", ")}`,
				},
			],
		};
	}

	return { kind: "ok", contract: { supported, defaultLocale } };
}

/**
 * Comprueba que el package **carga de verdad** todos los idiomas que declara.
 *
 * Es la comprobación que impide el fallo más raro de diagnosticar al añadir un idioma: declarar
 * `pt` en `SUPPORTED_LOCALES`, crear `pt.json`, pasar todas las validaciones de catálogo… y que la
 * aplicación nunca lo cargue, porque `catalog.ts` sigue importando solo dos ficheros. El resultado
 * sería portugués resolviéndose en silencio al español, sin error en ningún sitio.
 *
 * Se comprueban las dos cosas que tienen que existir para que un catálogo llegue al runtime: el
 * import del JSON y su entrada en el mapa de catálogos.
 */
export function validateCatalogWiring(
	contract: LocaleContract,
	root = ".",
): readonly Problem[] {
	const relative = `${I18N_PACKAGE_DIR}/src/catalog.ts`;
	const path = `${root}/${relative}`;

	if (!existsSync(path)) {
		return [
			{ scope: relative, message: "no existe: nada cargaría los catálogos" },
		];
	}

	const source = ts.createSourceFile(
		relative,
		readFileSync(path, "utf8"),
		ts.ScriptTarget.ESNext,
		true,
	);

	// Los JSON que el módulo importa de verdad, leídos de las declaraciones de import.
	const imported = new Set<string>();
	for (const statement of source.statements) {
		if (
			ts.isImportDeclaration(statement) &&
			ts.isStringLiteral(statement.moduleSpecifier)
		) {
			imported.add(statement.moduleSpecifier.text);
		}
	}

	// Las claves del mapa de catálogos. Se busca el objeto que asocia locales a catálogos por su
	// nombre, que es el único contrato estable entre este validador y el package.
	const catalogsNode = initializerOf(source, "CATALOGS");
	const mapped = new Set<string>();
	if (
		catalogsNode !== undefined &&
		ts.isObjectLiteralExpression(catalogsNode)
	) {
		for (const property of catalogsNode.properties) {
			if (
				ts.isPropertyAssignment(property) ||
				ts.isShorthandPropertyAssignment(property)
			) {
				const name = property.name;
				if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
					mapped.add(name.text);
				}
			}
		}
	}

	const problems: Problem[] = [];

	if (
		catalogsNode === undefined ||
		!ts.isObjectLiteralExpression(catalogsNode)
	) {
		problems.push({
			scope: relative,
			message:
				"no declara `CATALOGS` como un objeto literal: no se puede comprobar el cableado",
		});
		return problems;
	}

	for (const locale of contract.supported) {
		if (
			![...imported].some((specifier) =>
				specifier.endsWith(`locales/${locale}.json`),
			)
		) {
			problems.push({
				scope: relative,
				message: `no importa \`locales/${locale}.json\`: la locale \`${locale}\` está declarada pero nunca se cargaría`,
			});
		}
		if (!mapped.has(locale)) {
			problems.push({
				scope: relative,
				message: `\`CATALOGS\` no tiene entrada para \`${locale}\`: el catálogo se importaría y no se usaría`,
			});
		}
	}

	for (const locale of mapped) {
		if (!contract.supported.includes(locale)) {
			problems.push({
				scope: relative,
				message: `\`CATALOGS\` tiene entrada para \`${locale}\`, que no está en \`SUPPORTED_LOCALES\``,
			});
		}
	}

	return problems;
}
