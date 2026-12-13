# Decisiones de arquitectura (ADRs)

Un ADR explica qué se decidió, por qué, qué alternativas se descartaron y qué consecuencias tiene. Cada decisión tiene un número permanente y existe en español (aquí) y en inglés ([`../en/`](../en/README.md)), con el mismo nombre de fichero.

## Cómo se lee

- **Estado.** `propuesta` mientras su issue está abierto; `aceptada` cuando el trabajo que la aplica se integra; `rechazada` si se descarta, y `reemplazada` cuando otro ADR la sustituye.
- **Un ADR aceptado no se edita.** Si la decisión cambia, nace otro que dice «Reemplaza a NNNN», y el viejo pasa a `reemplazada` con «Reemplazada por» apuntando al nuevo.
- **Issue.** El issue de GitHub en el que se tomó la decisión.

## Cómo se crea

Nunca a mano:

```bash
bun run adr:new --es "Título de la decisión" --en "Decision title" --issue <N>
```

Toma el número siguiente, crea las dos versiones (el nombre del fichero sale del título en inglés), las deja en propuesta y regenera los índices. `bun run adr:index --check` comprueba que los ADRs cumplen el formato, que las dos versiones coinciden y que los índices están al día.

## Índice

El índice lo genera `bun run adr:index`: no lo edites a mano.

<!-- adr-index:start -->

| ADR  | Título                                                                                                                                                                    | Estado    | Fecha      | Issue |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------- | ----- |
| 0001 | [Monorepo limpio y distribución por registry de shadcn en lugar de paquete npm](0001-clean-monorepo-distributed-through-a-shadcn-registry-instead-of-an-npm-package.md)   | propuesta | 2026-12-02 | #2    |
| 0002 | [Una sola web con servidor e idiomas por cookie](0002-a-single-web-app-on-a-server-with-cookie-based-locale.md)                                                           | propuesta | 2026-12-04 | #4    |
| 0003 | [Iconos con un archivo generado por variante y atribución incluida](0003-icons-with-one-generated-file-per-variant-and-embedded-attribution.md)                           | propuesta | 2026-12-04 | #4    |
| 0004 | [Variantes de marca con colores fijos y atribución por variante](0004-brand-variants-with-fixed-colors-and-per-variant-attribution.md)                                    | propuesta | 2026-12-09 | #5    |
| 0005 | [Registry versionado con almacén único por huella y una lista por versión](0005-versioned-registry-with-a-single-content-addressed-store-and-one-manifest-per-version.md) | propuesta | 2026-12-10 | #10   |
| 0006 | [Temas completos como unidad de instalación y contrato común de componentes](0006-complete-themes-as-the-unit-of-installation-with-a-shared-component-contract.md)        | propuesta | 2026-12-13 | #12   |
| 0007 | [Herramienta propia forge614-design sobre el registry, con lock de huellas](0007-own-forge614-design-tool-on-top-of-the-registry-with-a-fingerprint-lock.md)              | propuesta | 2026-12-13 | #12   |
| 0008 | [Cumplimiento por verificador y hooks de agente, no solo instrucciones](0008-enforcement-through-a-verifier-and-agent-hooks-not-instructions-alone.md)                    | propuesta | 2026-12-13 | #12   |

<!-- adr-index:end -->
