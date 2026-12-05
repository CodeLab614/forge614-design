# 0003 — Iconos con un archivo generado por variante y atribución incluida

**Fecha:** 2026-12-04
**Estado:** propuesta
**Issue:** #4
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

Los iconos proceden de conjuntos de terceros cuyas licencias exigen conservar la atribución. El registry debe permitir copiar archivos sueltos a cada proyecto y ofrecer la misma API para web y React Native. Un archivo agregado por plataforma separa la atribución del icono que se copia.

## Decisión

- El árbol de `icons/<slug>/<variante>.svg` es el registro de fuentes y `icons/<slug>/attribution.json` conserva la atribución de cada icono.
- Se genera un archivo por variante y plataforma con nombre semántico (`users-fill.ts`). Su cabecera indica que el icono se adaptó y conserva nombre, fuente, autor, licencia y URL: `// <Name> — adaptado de <source>[ «<original>»] (<author>) · <license> · <url>`.
- Las fábricas y `resolve` forman el núcleo compartido que sirve de base a las piezas del registry.
- Web y React Native comparten `size` y `label`, además de los nombres `color` y `secondaryColor` cuando corresponde. Web usa `currentColor` y la variable `--icon-secondary` como defaults; React Native conserva los colores del SVG.
- El registry ofrece dos piezas por variante: `icon/<slug>-<variante>` para web y `icon-native/<slug>-<variante>` para React Native.

## Alternativas descartadas

- **Tres archivos agregados, como en forge614.** La atribución no viaja con la variante copiada.
- **Un archivo por icono con todas sus variantes.** Obliga a instalar las cuatro variantes aunque se use solo una.
- **Un archivo autónomo por variante, sin núcleo compartido.** Repite unas cien líneas de implementación en cada archivo.
- **Un registry JSON separado.** Duplicaría la información que ya representa el árbol de archivos.

## Consecuencias

- Copiar una variante instala también la pieza base compartida que necesita.
- Cada proyecto instala solo la variante que usa.
- La atribución acompaña al archivo copiado y no se pierde al separarlo del paquete.
- `icons:validate` comprueba la atribución y detecta deriva entre fuentes y archivos generados.
