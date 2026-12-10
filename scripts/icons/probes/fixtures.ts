/**
 * Los SVG con los que se ejercita el pipeline.
 *
 * WHY viven aquí y no dentro de cada sonda: varios los comparten —el mismo `Fill` válido se usa para
 * comprobar que entra, para comprobar que registrarlo dos veces falla, y para comprobar que una
 * operación fallida no deja rastro—. Escribirlos tres veces garantizaría que las tres copias acaben
 * diciendo cosas distintas.
 *
 * WHY son literales y no ficheros del repositorio: una sonda que leyera los iconos registrados
 * compararía el package consigo mismo y no podría detectar regresiones. Estas son entradas
 * escritas a mano, con el resultado esperado escrito también a mano.
 */

/** Un `Fill` mínimo y correcto: un solo color, sin trazo. */
export const VALID_FILL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M4 4h16v16H4Z" fill="#112233"/>
</svg>`;

/** Un `Outline` correcto: trazo de un color, un grosor, sin relleno. */
export const VALID_OUTLINE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#445566" stroke-width="2" stroke-linecap="round">
  <path d="M6 12h12"/>
  <path d="M12 6v12"/>
</svg>`;

/** Un `DuoTone` correcto: exactamente dos colores reales, en orden de documento. */
export const VALID_DUOTONE = `<svg viewBox="0 0 24 24">
  <path d="M3 6h18v12H3Z" fill="#5a4ef6"/>
  <circle cx="12" cy="12" r="3" fill="#231f20"/>
</svg>`;

/** Los dos colores del `DuoTone` anterior, en el orden principal oscuro/secundario claro. */
export const DUOTONE_PRIMARY = "#231f20";
export const DUOTONE_SECONDARY = "#5a4ef6";

/** Un solo color: no es un `DuoTone`, es un `Fill`. */
export const DUOTONE_ONE_COLOR = `<svg viewBox="0 0 24 24">
  <path d="M3 6h18v12H3Z" fill="#5a4ef6"/>
  <circle cx="12" cy="12" r="3" fill="#5a4ef6"/>
</svg>`;

/** Tres colores: no cabe en un contrato de dos props. */
export const DUOTONE_THREE_COLORS = `<svg viewBox="0 0 24 24">
  <path d="M3 6h18v12H3Z" fill="#5a4ef6"/>
  <circle cx="12" cy="12" r="3" fill="#231f20"/>
  <rect x="1" y="1" width="4" height="4" fill="#00ff00"/>
</svg>`;

/** Con grupos anidados y herencia: la geometría final tiene que salir aplanada. */
export const NESTED_GROUPS = `<svg viewBox="0 0 24 24" fill="#112233">
  <g>
    <path d="M2 2h4v4H2Z"/>
    <g fill="#445566">
      <path d="M8 8h4v4H8Z"/>
    </g>
  </g>
</svg>`;

/** Sin `viewBox` pero con `width` y `height`: la caja se deriva sin ambigüedad. */
export const NO_VIEWBOX_WITH_SIZE = `<svg width="48" height="48">
  <path d="M4 4h40v40H4Z" fill="#112233"/>
</svg>`;

/** Sin `viewBox` y sin `height`: no hay forma inequívoca de saber la caja. Se rechaza. */
export const NO_VIEWBOX_NO_SIZE = `<svg width="48">
  <path d="M4 4h40v40H4Z" fill="#112233"/>
</svg>`;

/** `<title>` y `<desc>` entran y se descartan: el nombre accesible nunca sale del fichero. */
export const WITH_TITLE_AND_DESC = `<svg viewBox="0 0 24 24">
  <title>Un cuadrado</title>
  <desc>Descripción del editor</desc>
  <path d="M4 4h16v16H4Z" fill="#112233"/>
</svg>`;

/** Un icono cuyo `fill` no se declara en ninguna parte: en SVG eso es negro. */
export const IMPLICIT_BLACK_FILL = `<svg viewBox="0 0 24 24">
  <path d="M4 4h16v16H4Z"/>
</svg>`;

/** Entradas que el pipeline tiene que rechazar, con el motivo por el que se espera el rechazo. */
export const REJECTED_SVGS: readonly (readonly [string, string, string])[] = [
	[
		"script",
		"<script>",
		`<svg viewBox="0 0 24 24"><script>alert(1)</script><path d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
	[
		"onload",
		"manejador de eventos",
		`<svg viewBox="0 0 24 24" onload="alert(1)"><path d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
	[
		"onclick en una forma",
		"manejador de eventos",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="#112233" onclick="alert(1)"/></svg>`,
	],
	[
		"foreignObject",
		"<foreignObject>",
		`<svg viewBox="0 0 24 24"><foreignObject width="10" height="10"/><path d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
	[
		"referencia externa",
		"<use>",
		`<svg viewBox="0 0 24 24"><use xlink:href="https://example.invalid/a.svg#i"/></svg>`,
	],
	[
		"imagen externa",
		"<image>",
		`<svg viewBox="0 0 24 24"><image href="https://example.invalid/a.png" width="24" height="24"/></svg>`,
	],
	[
		"entidad XML externa",
		"DOCTYPE",
		`<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
	[
		"entidad no predefinida",
		"entidad",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="&secret;"/></svg>`,
	],
	[
		"URL de JavaScript",
		"javascript:",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="javascript:alert(1)"/></svg>`,
	],
	[
		"recurso incrustado",
		"data:",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="data:image/png;base64,AAAA"/></svg>`,
	],
	[
		"gradiente",
		"url(",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="url(#gradient)"/></svg>`,
	],
	[
		"estilos incrustados",
		"style",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" style="fill:#112233"/></svg>`,
	],
	[
		"elemento style",
		"<style>",
		`<svg viewBox="0 0 24 24"><style>path{fill:red}</style><path d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
	[
		"opacidad",
		"opacity",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="#112233" fill-opacity="0.4"/></svg>`,
	],
	[
		"currentColor",
		"currentColor",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="currentColor"/></svg>`,
	],
	[
		"texto suelto",
		"texto",
		`<svg viewBox="0 0 24 24">hola<path d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
	[
		"elemento text",
		"<text>",
		`<svg viewBox="0 0 24 24"><text x="0" y="0">hola</text></svg>`,
	],
	[
		"clip-path",
		"clip-path",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="#112233" clip-path="url(#c)"/></svg>`,
	],
	["sin formas", "ninguna forma", `<svg viewBox="0 0 24 24"></svg>`],
	[
		"forma duplicada",
		"dos veces",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="#112233"/><path d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
];

/** Nombres conceptuales que la normalización tiene que rechazar, con el motivo esperado. */
export const REJECTED_NAMES: readonly (readonly [string, string])[] = [
	["", "vacío"],
	["   ", "vacío"],
	["Users!", "no admitidos"],
	["Arrow/Left", "no admitidos"],
	["2Arrow", "letra"],
	["UsersFill", "variante"],
	["users-fill", "variante"],
	["ArrowOutline", "variante"],
	["BagDuoTone", "variante"],
];

/** Nombres con acrónimos conservados que requieren un slug explícito. */
export const EXPLICIT_SLUG_NAMES: readonly (readonly [string, string])[] = [
	["ArrowUPLeft", "ArrowUPLeft"],
	["arrow UPleft", "ArrowUPleft"],
];

/** Entradas equivalentes que tienen que normalizarse al mismo nombre y al mismo slug. */
export const EQUIVALENT_NAMES: readonly (readonly [string, string, string])[] =
	[
		["Users", "Users", "users"],
		["users", "Users", "users"],
		["USERS", "Users", "users"],
		["shopping bag", "ShoppingBag", "shopping-bag"],
		["shopping-bag", "ShoppingBag", "shopping-bag"],
		["shopping_bag", "ShoppingBag", "shopping-bag"],
		["shoppingBag", "ShoppingBag", "shopping-bag"],
		["ShoppingBag", "ShoppingBag", "shopping-bag"],
		["arrow left", "ArrowLeft", "arrow-left"],
		["arrowLeft", "ArrowLeft", "arrow-left"],
	];
