/**
 * Reconoce los tests colocados junto al código para que las herramientas puedan excluirlos.
 */

/** Si la ruta o el nombre es un test junto al código: `*.test.ts` o `*.test.tsx`. */
export function isTestFile(path: string): boolean {
	return /\.test\.tsx?$/.test(path);
}
