# 0002 — Una sola web con servidor e idiomas por cookie

**Fecha:** 2026-12-04
**Estado:** propuesta
**Issue:** #4
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

La web debe reunir el escaparate, la documentación, los iconos y las páginas de cada tema. Hay que decidir cómo alojarla y cómo mostrarla en español e inglés.

## Decisión

- Una sola aplicación en `apps/web` (antes `apps/docs`) sirve `/`, `/docs/...`, `/icons`, `/<tema>/...` y `/r/...`.
- Se aloja en una plataforma con servidor, como Vercel o AWS; GitHub Pages queda descartado.
- Se usan español e inglés con el sistema de idiomas de forge614. El servidor lee el idioma de la cookie `locale`.
- No se añade un prefijo de idioma a las rutas ni se consulta `Accept-Language`.

## Alternativas descartadas

- **Dos aplicaciones, una para la web y otra para la documentación.** Duplicarían despliegues y separarían páginas que forman parte del mismo producto.
- **El idioma en la URL.** Se necesitaría para servir desde hosting estático y para indexar también el inglés; no es necesario con servidor y se ha decidido indexar solo el español.
- **`next-intl`.** Como explica el ADR 0008 de forge614, es exclusivo de Next.js; el sistema propio permite compartir el núcleo de i18n y adaptar la capa de React.

## Consecuencias

- Google indexa solo el contenido en español; el inglés depende de la cookie `locale`.
- El registry se sirve en el mismo dominio que la web.
- La web y el registry se publican en un solo despliegue.
