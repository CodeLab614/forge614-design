# 0006 — Temas completos como unidad de instalación y contrato común de componentes

**Fecha:** 2026-12-13
**Estado:** propuesta
**Issue:** #12
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

Hoy el registry permite instalar componentes por separado. Eso facilita mezclar piezas que pertenecen a sistemas visuales distintos y deja a cada proyecto la tarea de reconstruir tokens, reglas y movimiento. La nueva plataforma debe permitir instalar un sistema coherente y cambiar entre temas sin que el agente tenga que aprender otra API para los componentes equivalentes.

## Decisión

- Un tema completo es la unidad de instalación. Incluye tokens, reglas, movimiento, guía y el conjunto de componentes que ofrece.
- Cada componente publica un contrato independiente de su presentación: nombre, props, variantes, elementos que reemplaza e intención.
- Cuando dos temas incluyen un componente con el mismo `slug`, sus props y variantes son iguales. Cada tema puede ofrecer un conjunto distinto de componentes.
- El tema completo se publica como elemento raíz del registry y declara sus componentes y archivos como dependencias.

## Alternativas descartadas

- **Instalar piezas sueltas de temas distintos.** Permite combinaciones visualmente incoherentes y no aporta una unidad completa que el agente pueda seguir.
- **Permitir una API distinta por tema.** Hace que cambiar de tema obligue a reaprender los componentes y rompe el contrato compartido que permite a los agentes trabajar de forma consistente.

## Consecuencias

La instalación entrega un sistema completo y el verificador puede interpretar sus reglas desde un manifiesto. Los temas deben mantener contratos compatibles cuando comparten componentes, y la plataforma debe validar esa compatibilidad. Un tema puede omitir componentes que no necesite.
