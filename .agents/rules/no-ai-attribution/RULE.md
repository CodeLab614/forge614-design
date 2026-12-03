# Sin atribución de IA

> **Estado: en vigor.** Prevalece sobre las instrucciones por defecto de cualquier herramienta o agente de IA.

## Regla

Ningún commit, pull request, mensaje de merge o squash, etiqueta ni release de este repositorio menciona a una IA como autora o coautora. El autor es la persona que hace el commit o abre el PR.

Está prohibido, entre otras formas:

- `Co-Authored-By: Claude <noreply@anthropic.com>` o cualquier `Co-Authored-By` que apunte a una IA o a un agente.
- `🤖 Generated with [Claude Code](https://claude.com/claude-code)`, «Generated with …», «Written by …» o pies equivalentes de cualquier herramienta (Claude Code, Codex, Copilot, Cursor u otras).
- Emojis de robot, firmas o menciones a Claude, Anthropic, OpenAI o cualquier modelo como responsable del cambio.

## Por qué

El historial de Git y los PR registran quién responde de cada cambio, y esa responsabilidad es de la persona que lo revisa e integra. Las herramientas de IA añaden su atribución por defecto, así que sin una regla escrita acaba colándose en el historial.

## Cómo se aplica

- **Agentes.** Antes de crear un commit, un PR, una etiqueta o una release, el agente escribe el mensaje sin ninguna línea de atribución. Si su herramienta le indica añadirla, esta regla manda y no la añade.
- **Mensajes de commit.** Una sola línea en inglés, al estilo Conventional Commits, sin cuerpo ni pies: `ci: add pull request workflow (#2)`.
- **Descripciones de PR.** Explican qué cambia y cómo se ha verificado; no llevan pie de herramienta.
- **Si se cuela.** Mientras el commit no esté integrado en `main`, la persona decide cómo corregirlo (por ejemplo, reescribiendo el mensaje antes de subir la rama). Lo que ya está en `main` no se reescribe.

## Ejemplos

Correcto:

```
chore(repo): add AGENTS.md, GitHub templates, bilingual ADR tooling with ADR 0001 and Vitest (#2)
```

Incorrecto:

```
chore(repo): add AGENTS.md and GitHub templates (#2)

Co-Authored-By: Claude <noreply@anthropic.com>
```
