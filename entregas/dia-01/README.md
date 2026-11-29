# Mini Inventario — Día 1

- Fecha: 2026-11-27
- Repositorio: https://github.com/ErickRFM/mini-inventario
- Rama de la entrega: `dia-01/entrega`
- Pull request: [#1](https://github.com/ErickRFM/mini-inventario/pull/1) → `main`, abierto y **sin
  checks** (este head no tiene workflow de CI; se añadió el Día 6).
- Esta rama quedó en paralelo a `dia-02-planeacion`: las dos nacieron de `c9818db`, así que
  `entregas/dia-01/` **no aparece** en las ramas de los días 2 a 10. Para que la carpeta del curso
  llegue completa a `main`, el #1 se fusiona primero (o se rebasea `dia-02-planeacion` sobre él).

## Evidencia principal

![Prueba en limpio del repositorio clonado](captura-clonacion.png)

La captura muestra una clonación nueva en `C:\Users\erik5\OneDrive\Escritorio\prueba-inventario`, la rama `dia-01/entrega`, los archivos rastreados, el README completo, las versiones y el estado limpio del clon.

## Prompts clave

1. «Crea en esta carpeta un repositorio Git llamado mini-inventario. Usa gh para publicarlo como repositorio público en mi cuenta. Agrega un README corto que indique que el proyecto requiere Node.js 22 y Python 3.12, y un .gitignore para Node y Python que excluya .env, .venv y node_modules. Antes de ejecutar cada comando, explícame qué hace.»
2. «Crea el archivo de instrucciones de este proyecto (CLAUDE.md si eres Claude Code, AGENTS.md si eres Codex). Explica que Mini Inventario es una web de inventario, que el proyecto usa Node.js 22 y Python 3.12, que cada cambio va en una rama con pull request, que nunca se suben llaves ni archivos .env, y que debes pedir aprobación antes de borrar datos o desplegar. Máximo 20 líneas.»

## Bitácora

### Error del agente y corrección

La primera comprobación de seguridad usó `git check-ignore -v .env .venv node_modules`, pero solo devolvió `.env`. El agente detectó la salida incompleta: las dos rutas restantes eran directorios inexistentes y sus patrones terminan en `/`. Repitió la prueba con `.venv/archivo` y `node_modules/archivo`; entonces Git confirmó `.gitignore:7:.venv/` y `.gitignore:2:node_modules/`.

### Bloqueo de Scoop y corrección

`scoop bucket add versions` se detuvo en `Checking repo...`. El diagnóstico mostró un `git clone` esperando en `remote-https`, mientras `git ls-remote` sí respondía. Una clonación de prueba con HTTP/1.1 y credenciales deshabilitadas terminó correctamente. Se canceló solo la tarea bloqueada, se preservó su directorio parcial en `Temp` y se repitió el comando con esa configuración; el bucket quedó agregado.

### Captura y corrección

El primer script de captura falló porque `WaitForInputIdle` no está disponible para ese proceso de PowerShell. El segundo intento capturó el escritorio con una ventana de Mática encima. Finalmente se usó `PrintWindow` sobre la ventana titulada `Mini Inventario | Dia 1 | Prueba en limpio`, obteniendo el PNG de 1936 × 1048 que acompaña esta entrega.

### Comandos aprobados y rechazados

- Aprobados por corresponder a la actividad: `scoop install git gh pwsh`, `scoop install nodejs22 python312`, `gh repo create ... --public`, `git add`, `git commit`, `git push` y `gh repo clone`.
- Rechazados por quedar fuera del alcance: los `reg import` sugeridos por Scoop para asociaciones y menús contextuales, y `install-pep-514.reg`; no eran necesarios para el curso y modifican el registro de Windows.
- No se ejecutó ningún borrado de datos ni despliegue.

## Comprobaciones realizadas

| Comprobación | Resultado observado |
| --- | --- |
| `gh repo view ErickRFM/mini-inventario` | `isPrivate: false`, rama predeterminada `main`, permiso `ADMIN` |
| `node --version` | `v22.23.5` |
| `npm --version` | `10.9.9` |
| `python3 --version` | `Python 3.12.10` |
| `git ls-files` en el clon | `.gitignore`, `AGENTS.md`, `README.md` |
| `git check-ignore -v .venv/archivo node_modules/archivo` | Ambas rutas ignoradas por `.gitignore` |
| Líneas totales de `AGENTS.md` | 14, dentro del máximo de 20 |
| `git status --short --branch` en el clon | `## dia-01/entrega...origin/dia-01/entrega`, sin cambios pendientes |
| Captura | PNG real de 1936 × 1048, revisado visualmente |

Los avisos `UNDICI-EHPA` visibles junto a la versión de npm provienen del entorno y no impiden que `npm --version` devuelva `10.9.9`.

## Reproducir la prueba

```powershell
cd ..
gh repo clone ErickRFM/mini-inventario prueba-inventario
cd prueba-inventario
git switch dia-01/entrega
git ls-files
Get-Content README.md
node --version
npm --version
python3 --version
git status --short --branch
```

La entrega permanece en `dia-01/entrega` para revisión mediante pull request; no se fusiona a `main` sin CI verde.
