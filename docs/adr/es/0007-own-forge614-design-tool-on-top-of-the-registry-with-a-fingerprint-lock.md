# 0007 — Herramienta propia forge614-design sobre el registry, con lock de huellas

**Fecha:** 2026-12-13
**Estado:** propuesta
**Issue:** #12
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

El registry compatible con shadcn distribuye archivos, pero su flujo por sí solo no instala y mantiene el control que requiere un tema completo. El proyecto necesita registrar qué tema y versiones instaló cada consumidor, detectar componentes editados y conectar instalación, actualización y verificación en un flujo propio. La publicación de la herramienta en npm queda fuera de este issue.

## Decisión

- Crear `packages/cli`, un paquete privado del monorepo con nombre `forge614-design`, que trabaja sobre el registry existente.
- La herramienta instala el tema completo en el proyecto consumidor y configura allí sus instrucciones y hooks.
- Escribe `forge614-design.lock` con tema, versión del tema, versión y URL del registry, agentes, comando del hook y una huella SHA-256 por archivo instalado. Las huellas normalizan los finales de línea.
- La herramienta usa esas huellas para detectar archivos personalizados y comunicarlo durante las operaciones correspondientes.

## Alternativas descartadas

- **Usar únicamente la CLI de shadcn (enfoque A).** No puede garantizar el «siempre» que busca el proyecto ni avisar de forma fiable cuando se personaliza un archivo instalado.

## Consecuencias

El código instalado sigue viviendo en el proyecto consumidor y el registry conserva su función de distribución. El equipo asume el coste de mantener una CLI propia y su compatibilidad con el registry. En este proyecto el paquete es privado; publicar en npm se decidirá después.
