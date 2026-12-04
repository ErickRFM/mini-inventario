"""Consulta el inventario por terminal a traves del servidor MCP (Dia 8).

Uso:
    python mcp-inventario/preguntar.py stock
    python mcp-inventario/preguntar.py buscar "cinta"

Levanta el servidor in-process y lo usa como lo usaria un cliente MCP: lista herramientas,
elige una y muestra las filas. Sirve para comparar responder la misma pregunta con y sin MCP.
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fastmcp import Client  # noqa: E402

from server import mcp  # noqa: E402


async def principal(orden: str, argumento: str | None):
    async with Client(mcp) as cliente:
        disponibles = [h.name for h in await cliente.list_tools()]
        print("herramientas disponibles:", ", ".join(disponibles))
        if orden == "stock":
            resultado = await cliente.call_tool("stock_bajo", {})
        elif orden == "buscar" and argumento:
            resultado = await cliente.call_tool("buscar_producto", {"nombre": argumento})
        else:
            print('uso: preguntar.py stock | preguntar.py buscar "texto"')
            return
        datos = resultado.data
        filas = datos.get("filas", [])
        print(json.dumps(filas, ensure_ascii=False, indent=2))
        if orden == "stock":
            total = sum(f["faltan"] for f in filas)
            print(f"productos por debajo del minimo: {len(filas)}  |  unidades por reponer: {total}")
        else:
            print(f"coincidencias: {len(filas)}  (limite {datos.get('limite')})")


if __name__ == "__main__":
    asyncio.run(principal(sys.argv[1] if len(sys.argv) > 1 else "", sys.argv[2] if len(sys.argv) > 2 else None))
