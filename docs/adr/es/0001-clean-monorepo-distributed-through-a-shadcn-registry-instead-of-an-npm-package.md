# 0001 — Monorepo limpio y distribución por registry de shadcn en lugar de paquete npm

**Fecha:** 2026-12-02
**Estado:** propuesta
**Issue:** #2
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

Los componentes interactivos y los iconos se diseñan y se rehacen en cada proyecto (RapidAuth, aplicaciones internas y los que vengan). No existe una única fuente donde registrar un icono o pulir una microinteracción con GSAP una sola vez, previsualizarla y llevarla al proyecto que la necesite sin copiar código a mano ni acoplar las apps a paquetes privados.

Las plantillas full-stack disponibles arrastran base de datos, autenticación, correo e infraestructura que un sistema de diseño no necesita. La idea completa y sus alternativas se discutieron en la Discussion #1.

## Decisión

- `forge614-design` es un monorepo público con Bun workspaces y Turborepo, generado con `better-t-stack` sin backend (Next.js, Tailwind v4, Biome y Husky). Contiene `apps/docs` (la web interactiva), `packages/ui` (componentes animados con GSAP), `packages/icons` (iconos Web y React Native) y `scripts/`.
- La distribución se hace con un registry compatible con shadcn bajo el espacio `@forge614-design`: cada proyecto instala con la CLI de shadcn solo lo que usa (`component/<slug>`, `icon/<slug>`, `icon-native/<slug>`) y el código queda en su propio repositorio.
- No se publica ningún paquete en npm. Los paquetes del monorepo son privados y sirven para desarrollar, probar y generar el registry.
- Las dependencias se fijan a versión exacta (`bunfig.toml` con `exact = true`).

## Alternativas descartadas

- **Copiar componentes e iconos entre repositorios.** Es rápido al principio, pero cada copia diverge enseguida y obliga a corregir cada fallo y cada animación en cada app por separado.
- **Publicar paquetes en npm, públicos o privados.** Añade compilación y publicación, acopla las apps a actualizaciones en bloque y, si es privado, complica los builds y la CI con tokens.
- **Solo copiar y pegar desde la web, sin registry.** Sirve para explorar, pero es incómodo mantener sincronizados iconos y componentes con dependencias cruzadas entre varios proyectos.
- **Partir de una plantilla full-stack.** Trae base de datos, autenticación e infraestructura ajenas a un sistema de diseño, que habría que quitar y mantener fuera.

## Consecuencias

- Cada app conserva el código instalado en su propio Git y compila sin red ni tokens; a cambio, las actualizaciones se traen de forma explícita volviendo a ejecutar `shadcn add`.
- El registry necesita su propio generador y versionado (Fase 2), con una ruta inmutable por versión y otra para la última estable.
- La plataforma donde se publican la web y el registry (GitHub Pages o Vercel) sigue abierta en la Discussion #1.
