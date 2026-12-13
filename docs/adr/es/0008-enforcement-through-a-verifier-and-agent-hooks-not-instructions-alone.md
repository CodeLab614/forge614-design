# 0008 — Cumplimiento por verificador y hooks de agente, no solo instrucciones

**Fecha:** 2026-12-13
**Estado:** propuesta
**Issue:** #12
**Reemplaza a:** —
**Reemplazada por:** —

## Contexto

Las instrucciones en `AGENTS.md`, `DESIGN.md` o skills aportan contexto, pero no impiden que un agente genere componentes o estilos fuera del tema. La plataforma necesita frenar los desvíos habituales con el mismo resultado ante el mismo código, y ofrecer una comprobación que también pueda ejecutarse en automatización.

## Decisión

- La herramienta incluye un verificador determinista `check` que evalúa el código de la aplicación frente a las reglas y tokens del tema.
- Los hooks de los agentes elegidos ejecutan la comprobación en el proyecto y frenan las desviaciones normales. Viven en archivos del proyecto, se versionan y no modifican la configuración global de la persona.
- `doctor` avisa si los hooks se desactivaron o modificaron.
- La garantía razonable tiene dos niveles: los hooks frenan los desvíos normales; la garantía dura es ejecutar `check` en CI o en un pre-commit que el agente no controla.
- Los archivos de tema instalados se identifican mediante el lock y se comparan por huella; las personalizaciones se notifican.

## Alternativas descartadas

- **Solo instrucciones** (`AGENTS.md`, `DESIGN.md` y skills). Son contexto que el agente puede ignorar y no dan una barrera ejecutable.
- **Un revisor con IA como mecanismo principal.** No es determinista y puede llegar a conclusiones distintas ante el mismo cambio.
- **Hooks en la configuración global del usuario.** No acompañan al proyecto al clonarlo y cambian ajustes ajenos al repositorio.

## Consecuencias

Los hooks reducen los errores de flujo normales, pero no inspeccionan todos los comandos de terminal. CI o el pre-commit deben ejecutar `check` cuando se necesite la garantía dura. La cobertura de los hooks varía según los eventos que exponga cada agente, y `doctor` debe describir esa capacidad.
