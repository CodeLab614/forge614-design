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

| Variante         | Nombre de archivo            |
| ---------------- | ---------------------------- |
| `Fill`           | `<slug>-fill.ts`             |
| `Outline`        | `<slug>-outline.ts`          |
| `DuoTone`        | `<slug>-duo-tone.ts`         |
| `DuoToneOutline` | `<slug>-duo-tone-outline.ts` |

`Outline` admite `strokeWidth`. Las variantes de dos tonos admiten `color` y `secondaryColor`.

## Registrar un icono

`bun run icon:register` pregunta los datos que falten en una terminal y lee el SVG desde stdin si se le pasa una tubería. La primera variante necesita una categoría (`--category`) y atribución (`--source`, `--author`, `--license` y `--url`); con una tubería también hay que pasar `--name` y `--variant`, y la CLI falla con un error en lugar de preguntar si falta una flag. Las variantes posteriores reutilizan la categoría y atribución registradas. También se puede pasar `--original` y `--dry-run`. Las variantes usan los valores `fill`, `outline`, `duo-tone` y `duo-tone-outline`; las categorías aceptadas son `arrows`, `status`, `actions`, `navigation`, `communication`, `devices`, `people`, `charts`, `commerce`, `weather` y `brands`; las licencias aceptadas son `CC-BY-4.0`, `MIT` y `CC0-1.0`.

```bash
cat users.svg | bun run icon:register --name Users --variant duo-tone --category people --source Iconsax --author Vuesax --license MIT --url https://iconsax.io/
```

Sin `--force`, para cambiar un icono hay que borrar su SVG y volver a registrarlo. Si era la única variante, se conserva `attribution.json`; al registrarla otra vez, la atribución válida se reutiliza sin repetir sus flags.

Cada archivo generado incluye la línea `// <Name> — adaptado de <source>[ «<original>»] (<author>) · <license> · <url>`; el nombre original solo aparece si se indicó.

## Validar

```bash
bun run icons:validate
```

Comprueba el registro, sus atribuciones y los archivos generados.

Consulta [CREDITS.md](./CREDITS.md) para conocer los conjuntos de origen y sus licencias.
