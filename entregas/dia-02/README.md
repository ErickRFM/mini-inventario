# Mini Inventario — Día 2

- Fecha: 2026-11-27
- Repositorio: https://github.com/ErickRFM/mini-inventario
- Rama: `dia-02-planeacion`
- Pull request: [#7](https://github.com/ErickRFM/mini-inventario/pull/7) → `main`, abierto y **sin
  checks** (el workflow de CI se creó el Día 6 y no está en este head).
- Issues: #2 a #6

## Evidencia

![Issues y documentos de planeación del Día 2](captura-issues.png)

La captura real de 1550 × 830 muestra los cinco issues abiertos, los documentos `docs/diseno.md` y `docs/requisitos.md`, y la rama `dia-02-planeacion`.

## Prompts clave

1. «Vamos a planear Mini Inventario, una web donde una persona inicia sesión, registra productos con nombre, SKU, cantidad y cantidad mínima, y ve cuáles están por debajo del mínimo. No escribas código. Hazme preguntas sobre lo que no esté claro y luego propone 5 historias de usuario, cada una con criterios de aceptación que se puedan comprobar.»
2. «Propón el diseño técnico de Mini Inventario y guárdalo en docs/diseno.md. Usa Node.js con Express para servir la página, HTML y JavaScript sin framework, y Supabase para base de datos e inicio de sesión. Define la tabla productos con id, user_id, nombre, sku, cantidad, minimo y created_at. Explica qué valida cada capa.»
3. «Crea un issue en GitHub por cada historia de docs/requisitos.md usando gh. Pon los criterios de aceptación como lista de tareas. Muéstrame cada comando antes de ejecutarlo.»

## Planeación

La etapa de planeación fue de solo lectura: no se modificaron archivos hasta cerrar el alcance y crear la rama. Las decisiones principales son:

- Inventario privado por usuario, sin roles ni espacios compartidos.
- Inicio de sesión con Supabase Auth; las cuentas se aprovisionan fuera del MVP.
- SKU recortado, en mayúsculas y único por usuario.
- Cantidades enteras no negativas.
- Stock bajo solo cuando `cantidad < minimo`.
- Fuera de alcance: borrado, importación, categorías, proveedores y múltiples almacenes.

## Correcciones propias

1. **Se eliminó el API de negocio en Express con `service_role`.** La propuesta inicial agregaba un backend privilegiado para todo el CRUD. Se corrigió para que Express solo sirva la web y el navegador use Supabase con RLS. Así se reduce la superficie de ataque, no se manejan secretos privilegiados y no se agrega una capa de sesión innecesaria.
2. **Se cambió `cantidad <= minimo` por `cantidad < minimo`.** La propuesta inicial alertaba también cuando el producto estaba exactamente en el mínimo. El requisito dice «por debajo del mínimo», por lo que la igualdad no debe activar la alerta.

## Issues creados

| Issue | Historia | Criterios |
| --- | --- | --- |
| [#2](https://github.com/ErickRFM/mini-inventario/issues/2) | HU-01 — Iniciar sesión | 4 |
| [#3](https://github.com/ErickRFM/mini-inventario/issues/3) | HU-02 — Registrar un producto | 4 |
| [#4](https://github.com/ErickRFM/mini-inventario/issues/4) | HU-03 — Consultar el inventario | 4 |
| [#5](https://github.com/ErickRFM/mini-inventario/issues/5) | HU-04 — Actualizar existencias | 4 |
| [#6](https://github.com/ErickRFM/mini-inventario/issues/6) | HU-05 — Detectar productos por debajo del mínimo | 4 |

## Bitácora

### Error del agente y detección

La primera regla de stock propuesta fue `cantidad <= minimo`. Se detectó al contrastarla con el requisito literal «por debajo del mínimo»: la igualdad no está por debajo. Se corrigió a `cantidad < minimo` y se actualizaron los criterios HU-05, el diseño y el issue #6.

### Comando aprobado y explicación

Se aprobó ejecutar el siguiente comando porque crea únicamente el issue de inicio de sesión con el cuerpo extraído de `docs/requisitos.md`; no modifica código ni servicios:

```powershell
gh issue create --repo ErickRFM/mini-inventario --title "HU-01 — Iniciar sesión" --body-file "C:\Users\erik5\AppData\Local\Temp\mini-inventario-issues\hu-01.md"
```

Se mostraron y ejecutaron los cinco comandos equivalentes, uno para cada historia.

### Herramienta rechazada

No se creó un proyecto de Supabase, no se aplicaron migraciones y no se desplegó nada. Esas acciones modifican un servicio externo y no forman parte de la etapa de planeación; además, el diseño prohíbe usar una clave `service_role` en el navegador o el repositorio.

## Cómo se comprobó

| Comprobación | Resultado |
| --- | --- |
| Encabezados `### HU-` en `docs/requisitos.md` | 5 historias |
| Casillas `- [ ]` en `docs/requisitos.md` | 20 criterios, 4 por historia |
| Issues abiertos obtenidos con `gh issue list` | 5 issues |
| Criterios en el cuerpo de cada issue | 4 casillas por issue |
| Campos de `productos` en `docs/diseno.md` | `id`, `user_id`, `nombre`, `sku`, `cantidad`, `minimo`, `created_at` |
| Tecnología y validaciones | Express, HTML/JS sin framework, Supabase, RLS y restricciones de Postgres documentados |
| Correcciones propias | 2, con motivo |
| Diagramas Mermaid | 2: tabla y flujo de inicio de sesión |
| Captura | PNG real de 1550 × 830, revisado visualmente |

Comando usado para verificar los issues:

```powershell
gh issue list --repo ErickRFM/mini-inventario --state open --limit 50 --json number,title,body,url
```

La entrega se publica en `dia-02-planeacion` mediante pull request. No se fusiona a `main` sin CI verde.
