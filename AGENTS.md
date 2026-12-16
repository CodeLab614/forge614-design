# AGENTS.md

Punto de entrada para agentes de IA (Claude Code, Codex y cualquier otro) en `forge614-design`.

`forge614-design` es un sistema de diseño público que se distribuye con un registry compatible con shadcn (`@forge614-design`): iconos Web y React Native, componentes animados con GSAP y una web interactiva para probarlos. La idea completa está en la [Discussion #1](https://github.com/CodeLab614/forge614-design/discussions/1) y las decisiones que cuestan caro deshacer, en los [ADRs](docs/adr/README.md).

## Estructura

```
apps/web/         web interactiva (Next.js 16) — tiene su propio AGENTS.md sobre Next.js
packages/ui/      componentes reutilizables (primitivas shadcn; los animados con GSAP llegan en la Fase 3)
packages/icons/   iconos Web y React Native con la misma API; un archivo generado por variante
scripts/icons/    registro, generación y validación del sistema de iconos
packages/i18n/    idiomas es/en con catálogos, traductor ICU y capa React; el idioma sale de la cookie `locale`
packages/cli/     herramienta `forge614-design`: instala un tema, verificador, hooks de agentes y servidor MCP (ver su README.md)
packages/themes/  temas completos (manifiesto, tokens claro/oscuro, componentes, cn propio y pantalla de referencia); hoy `lienzo`
packages/config/  tsconfig base compartido
scripts/          utilidades del repositorio (scripts/adr/: ADRs bilingües; scripts/i18n/: `i18n:add` e `i18n:validate`)
docs/adr/         decisiones de arquitectura, en es/ y en/
```

## Comandos

| Comando                                                       | Qué hace                                                                                           |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `bun install`                                                 | Instala dependencias; siempre a versión exacta (`bunfig.toml`)                                     |
| `bun run dev:web`                                             | Levanta la web en `http://localhost:3001`                                                          |
| `bun run lint`                                                | Biome sin escribir: formato y lint                                                                 |
| `bun run format:check`                                        | Biome: solo formato, sin escribir                                                                  |
| `bun run check`                                               | Biome corrigiendo lo que se pueda corregir solo                                                    |
| `bun run check-types`                                         | TypeScript en todos los workspaces y en `scripts/`                                                 |
| `bun run test`                                                | Vitest                                                                                             |
| `bun run build`                                               | Build de todos los workspaces                                                                      |
| `bun run adr:new --es "<título>" --en "<title>" --issue <N>`  | Crea un ADR en los dos idiomas                                                                     |
| `bun run adr:index`                                           | Regenera los índices de ADRs (`--check` solo comprueba)                                            |
| `bun run i18n:add --key <clave> --es "<texto>" --en "<text>"` | Añade una traducción a todos los idiomas                                                           |
| `bun run i18n:validate`                                       | Comprueba catálogos y texto visible sin traducir                                                   |
| `bun run icon:register`                                       | Registra iconos; la primera variante requiere `--category`                                         |
| `bun run icons:import --batch <nombre>`                       | Prepara una tanda de marcas y genera un informe y una hoja de contactos; por defecto es simulación |
| `bun run icons:import --suggest "<marca>, <marca>"`           | Sugiere los slugs de Simple Icons y gilbarbara/logos                                               |
| `bun run icons:validate`                                      | Comprueba registro, atribución, sondas y artefactos de iconos                                      |
| `bun run registry:release --version <X.Y.Z>`                  | Publica una versión inmutable en el almacén compartido del registry                                |
| `bun run registry:materialize`                                | Genera `apps/web/public/r/` desde los manifiestos y el almacén                                     |
| `bun run registry:validate`                                   | Valida manifiestos, huellas, contenido y versiones publicadas del registry                         |
| `bun run deps:check`                                          | Comprueba que todas las dependencias van a versión exacta                                          |

Antes de dar un trabajo por terminado tienen que pasar en verde los mismos pasos que la CI (`.github/workflows/ci.yml`): `deps:check`, `lint`, `format:check`, `adr:index --check`, `i18n:validate`, `icons:validate`, `registry:validate`, `check-types`, `test` y `build`.

La herramienta `forge614-design` (`packages/cli`) todavía es privada y se ejecuta desde el repo:

```
bun packages/cli/src/bin.ts <comando> [opciones]
```

Sus comandos son `init`, `add`, `check`, `status`, `update`, `remove`, `doctor`, `mcp` y `hook`. Están descritos en `packages/cli/README.md`. La prueba de punta a punta usa las fixtures `packages/cli/fixtures/next-app` y `vite-app`, y el tema de prueba `packages/cli/fixtures/themes/lienzo-alt`, que nunca se publica.

`icon:register` admite `fill`, `outline`, `duo-tone` y `duo-tone-outline` en categorías ordinarias, y `mono` y `color` solo en `brands`.

`icon:register --slug <slug>` permite fijar un slug kebab-case en minúsculas distinto del derivado de `--name`. Las variantes siguientes deben reutilizar el mismo slug; el nombre del componente sigue procediendo de `--name`.

## Flujo de trabajo

1. Una idea nace en Discussions (categoría Ideas). Si se aprueba, se crea su issue con la plantilla «Plan».
2. El issue se escribe antes que el código: objetivo, contexto, decisiones, ADRs, fuera de alcance, bloques y estado actual.
3. Se trabaja en la rama del issue. **Un bloque es un commit**, y se trabaja un bloque cada vez.
4. Al aprobarse un bloque se marca su casilla y se actualiza «Estado actual» en el issue, para que cualquiera pueda retomar sin leer la conversación.
5. Un fallo o un arreglo pequeño va directo a un issue con la plantilla «Fallo».
6. Las decisiones que cuestan caro deshacer nacen como ADR con `bun run adr:new`, nunca a mano; el ADR enlaza su issue y nace en `propuesta`.

Mensajes de commit de una sola línea, en inglés y al estilo Conventional Commits, con el issue al final y sin atribución de IA: `chore(monorepo): ... (#2)`.

## Reglas del repositorio

Las reglas que necesitan explicación propia viven en `.agents/rules/<nombre>/RULE.md`.

- **[Sin atribución de IA](.agents/rules/no-ai-attribution/RULE.md).** Ningún commit, PR, mensaje de merge, etiqueta ni release menciona a una IA como autora o coautora: nada de `Co-Authored-By` de un agente ni «Generated with …».
- **Versiones exactas.** Ninguna dependencia lleva `^` ni `~`. Las versiones compartidas viven en el catálogo de `package.json` (`workspaces.catalog`).
- **Biome es el único formateador y linter.** Si hace falta silenciar una regla, se usa `biome-ignore` con su motivo, en la línea exacta.
- **El código va en inglés** (identificadores, ficheros, rutas, ramas y commits); la documentación para personas puede ir en español.
- **Ningún texto visible fijo:** se añade con `bun run i18n:add`.
- **Iconos:** se añaden con `bun run icon:register`, nunca a mano; cada icono lleva su atribución.
- **Interfaz:** tema oscuro limpio, sin bordes, líneas separadoras ni sombras; la separación se consigue con contraste de fondo y espacio. Las animaciones con GSAP respetan `prefers-reduced-motion` y se limpian con `gsap.context()`.
- **Respeta los cambios que no son tuyos:** ejecuta `git status` antes de empezar y no reviertas trabajo ajeno.
