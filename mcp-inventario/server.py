"""Servidor MCP de solo lectura para el inventario de Mini Inventario (Día 8).

Reglas de diseño que no se negocian:

* Entra a Postgres con el rol `inventario_lector`, que solo tiene SELECT sobre `productos`.
  No usa la llave de servicio ni la de anon de Supabase.
* El usuario que se atiende viene de `MCP_USER_ID` y se fija con `set_config('app.user_id', …)`.
  La política RLS `productos_lector_usuario` es la que recorta las filas; el servidor no escribe
  un `WHERE user_id = …` que un descuido pueda olvidar.
* No existe ninguna herramienta que acepte SQL. Dos herramientas, dos consultas fijas, ambas con
  `LIMIT 50` y parámetros ligados.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

from dotenv import dotenv_values
from fastmcp import FastMCP
from psycopg import Connection, rows

registro = logging.getLogger("inventario-lectura")

CONFIG = dotenv_values(Path(__file__).resolve().parent.parent / ".env")

USER_ID = str(CONFIG.get("MCP_USER_ID", "")).strip()
LIMIT = 50
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

mcp = FastMCP(
    "inventario-lectura",
    instructions=(
        "Herramientas de lectura del inventario de un solo usuario. Solo dos herramientas: "
        "buscar_producto y stock_bajo. No ejecuta SQL arbitrario ni escribe datos."
    ),
)


def _con() -> Connection:
    if not UUID_RE.match(USER_ID):
        raise RuntimeError("MCP_USER_ID no es un UUID válido; el servidor se niega a conectar.")
    con = Connection.connect(
        host=CONFIG.get("MCP_DB_HOST", "127.0.0.1"),
        port=int(CONFIG.get("MCP_DB_PORT", "54322")),
        dbname=CONFIG.get("MCP_DB_NAME", "postgres"),
        user=CONFIG.get("MCP_DB_USER", "inventario_lector"),
        password=CONFIG.get("MCP_DB_PASSWORD", ""),
        row_factory=rows.dict_row,
        options="-c statement_timeout=3000 -c idle_session_timeout=60000",
    )
    con.read_only = True
    with con.cursor() as cur:
        cur.execute("select set_config('app.user_id', %s, false)", (USER_ID,))
    return con


def _escapar_like(texto: str) -> str:
    return texto.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")


def _filas(sql: str, params: tuple) -> list[dict]:
    con = _con()
    try:
        with con.cursor() as cur:
            cur.execute(sql, params)
            return list(cur.fetchall())
    finally:
        con.close()


@mcp.tool
def buscar_producto(nombre: str) -> dict:
    """Busca productos del usuario por fragmento del nombre, sin distinguir mayúsculas.

    Devuelve como máximo 50 filas con nombre, sku, cantidad y mínimo. No acepta SQL,
    ni nombres de columna, ni expresiones regulares: solo el fragmento a buscar.
    """
    fragmento = nombre.strip()
    if not fragmento:
        return {"error": "El nombre no puede ir vacío.", "filas": []}
    registro.info("buscar_producto: %d caracteres", len(fragmento))
    sql = """
        select nombre, sku, cantidad, minimo
        from public.productos
        where nombre ilike '%%' || %s || '%%'
        order by nombre
        limit %s
    """
    return {"filas": _filas(sql, (_escapar_like(fragmento), LIMIT)), "limite": LIMIT}


@mcp.tool
def stock_bajo() -> dict:
    """Lista los productos del usuario cuya cantidad está por debajo del mínimo.

    Ordenados por la falta más grande primero, con la unidad que falta. Máximo 50 filas.
    """
    sql = """
        select nombre, sku, cantidad, minimo, (minimo - cantidad) as faltan
        from public.productos
        where cantidad < minimo
        order by (minimo - cantidad) desc, nombre
        limit %s
    """
    return {"filas": _filas(sql, (LIMIT,)), "limite": LIMIT}


if __name__ == "__main__":
    mcp.run()
