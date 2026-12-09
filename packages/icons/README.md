# `@forge614-design/icons`

Paquete interno del monorepo con iconos SVG para web y React Native. Las apps del workspace lo consumen con la dependencia `"@forge614-design/icons": "workspace:*"`.

## Uso

La API y los imports son iguales en web y React Native. El resolver de cada plataforma selecciona automáticamente su implementación.

```tsx
import { UsersDuoTone } from "@forge614-design/icons";

<UsersDuoTone
	size={24}
	label="Usuarios"
	color="#111827"
	secondaryColor="#9ca3af"
/>;
```

`size` vale 24 por defecto. `label` hace que el icono sea accesible; si no se pasa o está vacío, el icono es decorativo. En web, el color secundario por defecto usa `var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))`. En React Native, los colores por defecto vienen del SVG de origen.

## Variantes

Cada variante se exporta por nombre desde un archivo por icono y variante, con el nombre `<slug>-<variante>.ts`:

El slug se deriva de `--name` de forma predeterminada. Para conservar nombres de marca como `GitHub`, se puede indicar `icon:register --name GitHub --slug github`; el slug determina las rutas y el catálogo, y el nombre determina el componente (`GitHubMono`). Los nombres con mayúsculas seguidas, como `PostgreSQL`, requieren `--slug` porque el nombre no permite derivarlo sin ambigüedad. Las variantes de un mismo icono reutilizan el slug registrado.

| Variante         | Nombre de archivo            |
| ---------------- | ---------------------------- |
| `Fill`           | `<slug>-fill.ts`             |
| `Outline`        | `<slug>-outline.ts`          |
| `DuoTone`        | `<slug>-duo-tone.ts`         |
| `DuoToneOutline` | `<slug>-duo-tone-outline.ts` |
| `Mono`           | `<slug>-mono.ts`             |
| `Color`          | `<slug>-color.ts`            |

`Outline` admite `strokeWidth`. Las variantes de dos tonos admiten `color` y `secondaryColor`.
Las marcas usan `Mono` (como `Fill`, con color configurable) y `Color` (rellenos hexadecimales fijos; solo `size` y `label`, más `className` en web). `Color` no admite efectos, transparencia, trazos ni colores CSS dinámicos.

## Registrar un icono

`bun run icon:register` pregunta los datos que falten en una terminal y lee el SVG desde stdin si se le pasa una tubería. La primera variante necesita una categoría (`--category`) y atribución (`--source`, `--author`, `--license` y `--url`); con una tubería también hay que pasar `--name` y `--variant`, y la CLI falla con un error en lugar de preguntar si falta una flag. Las variantes posteriores reutilizan la categoría y atribución registradas. También se puede pasar `--original` y `--dry-run`. Las variantes ordinarias son `fill`, `outline`, `duo-tone` y `duo-tone-outline`; `brands` acepta `mono` y `color`. Las categorías aceptadas son `arrows`, `status`, `actions`, `navigation`, `communication`, `devices`, `people`, `charts`, `commerce`, `weather` y `brands`; las licencias aceptadas son `CC-BY-4.0`, `MIT` y `CC0-1.0`.

```bash
cat users.svg | bun run icon:register --name Users --variant duo-tone --category people --source Iconsax --author Vuesax --license MIT --url https://iconsax.io/
```

Para preparar una tanda de marcas, primero revisa las coincidencias sugeridas y guárdalas en `scripts/icons/import/batches/`. El dry-run escribe `report.json` y `contact-sheet.html` bajo `.cache/brand-import/`; la escritura real requiere `--apply` tras aprobar la tanda.

```bash
bun run icons:import --suggest "GitHub, React, Next.js"
bun run icons:import --batch 001-web-dev
```

Sin `--force`, para cambiar un icono hay que borrar su SVG y volver a registrarlo. Si era la única variante, se conserva `attribution.json`; al registrarla otra vez, la atribución válida se reutiliza sin repetir sus flags.

Cada archivo generado incluye la línea `// <Name> — adaptado de <source>[ «<original>»] (<author>) · <license> · <url>`; el nombre original solo aparece si se indicó.

## Validar

```bash
bun run icons:validate
```

Comprueba el registro, sus atribuciones y los archivos generados.

Consulta [CREDITS.md](./CREDITS.md) para conocer los conjuntos de origen y sus licencias.

## Instalar con shadcn

Añade el registry a `components.json` para instalar iconos con shadcn:

```json
{
	"registries": {
		"@forge614-design": "https://<dominio>/r/{name}.json"
	}
}
```

Para fijar una versión, usa su ruta congelada; por ejemplo:

```json
{
	"registries": {
		"@forge614-design": "https://<dominio>/r/0.1.0/{name}.json"
	}
}
```

Mantén todos los paquetes `@forge614-design` de un proyecto en la misma versión para evitar mezclar iconos con bases incompatibles. Si un cambio incompatible en el núcleo afecta iconos ya instalados, requiere una nueva versión mayor. El núcleo y sus fábricas se distribuyen bajo MIT; cada icono conserva la licencia y atribución de su origen, indicadas en [CREDITS.md](./CREDITS.md) y en su archivo.
