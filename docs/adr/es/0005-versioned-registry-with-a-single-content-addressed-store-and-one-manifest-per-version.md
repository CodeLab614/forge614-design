# 0005 — Registry versionado con almacén único por huella y una lista por versión

**Fecha:** 2026-12-10
**Estado:** propuesta
**Issue:** #10
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

Hoy cada versión publicada se guarda como una carpeta completa dentro de `apps/web/public/r/<versión>/`. La decisión del Issue #4 garantiza que una versión publicada no se sobrescribe y que sus URLs no llevan `v`, pero cada versión repite casi todos sus archivos. Entre `0.1.0` y `0.2.0`, 440 de 444 archivos son idénticos byte a byte; solo cambian `icon-core.json`, `icon-base.json`, `icon-native-base.json` y `registry.json`. Mantener copias completas hace crecer el repositorio sin aportar cambios equivalentes.

## Decisión

Fuera de `public`, el repositorio mantiene un único almacén `apps/web/registry/store/<sha256>.json` con cada contenido distinto una sola vez. Cada `apps/web/registry/versions/<versión>.json` enumera, en orden, las rutas publicadas relativas y la huella SHA-256 de sus bytes; incluye `registry.json`.

La publicación compila y formatea en staging como hasta ahora, agrega solo objetos ausentes y crea el manifiesto de versión de forma atómica. Una versión existente no se sobrescribe. `registry:materialize` recrea `public/r` antes de `dev` y `build`, y elimina dentro de esa carpeta cualquier salida obsoleta. Los lectores de versiones, el índice de iconos y el validador usan el almacén y los manifiestos.

Las URLs versionadas y sin versión, así como los bytes exactos que sirven, se conservan. Una versión publicada nunca cambia.

## Alternativas descartadas

- **Copias completas por versión (actual):** repite archivos idénticos y aumenta innecesariamente el tamaño del repositorio.
- **Carpetas con solo cambios y búsqueda hacia atrás:** requiere marcas de borrado, hace frágil la reconstrucción y permite que cambiar una versión antigua afecte a todas las posteriores.
- **Reconstruir desde etiquetas de Git:** ya se descartó en el Issue #4; las etiquetas no son el formato de publicación ni una fuente independiente del historial del repositorio.

## Consecuencias

El repositorio conserva una sola copia por contenido y un manifiesto pequeño por versión. La materialización añade una etapa automática al desarrollo y a la compilación, por lo que ambos modos y `next start` siguen sirviendo el árbol público esperado. El almacén no se formatea ni se modifica después de calcular su huella; la validación detecta objetos ausentes, alterados y huérfanos. `public/r` pasa a ser una salida generada y deja de versionarse. Las versiones existentes deben migrarse comprobando rutas y SHA-256 contra sus archivos originales antes de retirar las carpetas.
