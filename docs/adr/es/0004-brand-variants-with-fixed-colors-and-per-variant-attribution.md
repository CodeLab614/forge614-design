# 0004 — Variantes de marca con colores fijos y atribución por variante

**Fecha:** 2026-12-09
**Estado:** propuesta
**Issue:** #5
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

El contrato de iconos solo distingue variantes de dibujo y permite como máximo dos tonos configurables. Los logotipos de marca pueden tener una versión monocroma y otra con varios colores originales, y sus fuentes pueden tener atribuciones distintas. La categoría `brands` ya identifica esas entradas en el catálogo.

## Decisión

Las marcas usan `Mono` y `Color`; registran solo las versiones disponibles. Los iconos ordinarios conservan `Fill`, `Outline`, `DuoTone` y `DuoToneOutline`.

`Mono` reutiliza la geometría y las props de `Fill`, incluida `color`. `Color` conserva rellenos sólidos hexadecimales, admite cualquier cantidad de colores y solo expone `size` y `label` (más `className` en web). El color no cambia con props, tema ni contexto.

El registro rechaza en `Color` los gradientes, máscaras, `clip-path`, opacidad, `<defs>`, trazos y `currentColor`. La atribución por defecto vive en `attribution.json`; `variants` puede sobrescribirla por slug. El catálogo y el registry publican la atribución efectiva de cada variante.

`Wordmark` y `WordmarkColor` quedan reservadas para una decisión futura, cuando una marca requiera proporciones no cuadradas.

## Alternativas descartadas

Tratar cada versión como un icono distinto duplicaría marcas en el catálogo y no agruparía sus versiones en una ficha. Se conserva una sola entrada por marca, discriminada por la categoría `brands`.

## Consecuencias

El contrato público incorpora variantes de marca y una nueva fábrica de color para web y React Native. El registry incorpora piezas `mono` y `color` sin publicar una nueva versión congelada. El alcance inicial no decide cómo representar gradientes ni logotipos con texto; se revisarán cuando aparezcan fuentes reales que los necesiten.
