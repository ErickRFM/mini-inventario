"""Comprueba los tres estados del recorte por usuario del rol `inventario_lector` (Día 8).

Caso 1 - fail-closed: sin `app.user_id`, la política RLS compara `user_id = NULL` y no devuelve
nada. El rol no "ve todo" por descuido.
Caso 2 - normal: con el GUC en el usuario del `.env`, aparecen sus filas.
Caso 3 - forja: con el GUC puesto a otro usuario, el rol sí ve las filas de ese otro usuario.
Se documenta a propósito: la frontera de seguridad es el valor del GUC, no la buena voluntad del
modelo. Por eso `MCP_USER_ID` vive en el `.env` y ninguna herramienta lo acepta como argumento.

La sonda del caso 3 la inserta y la borra este mismo script con la conexión de administración.
"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import dotenv_values
from psycopg import Connection

CLAVES = dotenv_values(Path(__file__).resolve().parent.parent / ".env")
OTRO_USUARIO = "285d68ea-5bfa-42f7-b49e-a03f11384eff"  # dia05-dos@miniinventario.test
SONDA = "FALLO-CERRADO-D8"


def admin():
    return Connection.connect(
        host=CLAVES.get("MCP_DB_HOST", "127.0.0.1"),
        port=int(CLAVES.get("MCP_DB_PORT", "54322")),
        dbname="postgres",
        user="postgres",
        password=os.environ.get("SUPABASE_DB_PASSWORD", "postgres"),
        autocommit=True,
    )


def lector():
    con = Connection.connect(
        host=CLAVES["MCP_DB_HOST"],
        port=int(CLAVES["MCP_DB_PORT"]),
        dbname="postgres",
        user=CLAVES["MCP_DB_USER"],
        password=CLAVES["MCP_DB_PASSWORD"],
        autocommit=True,
    )
    con.read_only = True
    return con


def contar(con, guc: str | None) -> list[str]:
    with con.cursor() as cur:
        if guc is not None:
            cur.execute("select set_config('app.user_id', %s, false)", (guc,))
        cur.execute("select sku from public.productos order by sku")
        return [r[0] for r in cur.fetchall()]


con_admin = admin()
with con_admin.cursor() as cur:
    cur.execute("delete from public.productos where sku = %s", (SONDA,))
    cur.execute(
        "insert into public.productos (user_id, nombre, sku, cantidad, minimo)"
        " values (%s, %s, %s, 4, 6)",
        (OTRO_USUARIO, "Sonda fail-closed Dia ocho", SONDA),
    )
print("sonda ajena sembrada en la base:", SONDA)

try:
    sesion = lector()
    print("\n1) sin GUC (fail-closed):", contar(sesion, None))
    print("2) GUC = usuario del .env:", contar(sesion, str(CLAVES["MCP_USER_ID"])))
    ajenas = contar(sesion, OTRO_USUARIO)
    print("3) GUC forjado a otro usuario:", ajenas)
    print("   -> la forja del GUC atraviesa el recorte:", SONDA in [a for a in ajenas])
    print("   -> por eso MCP_USER_ID no es un parámetro de ninguna herramienta.")
    sesion.close()
finally:
    with con_admin.cursor() as cur:
        cur.execute("delete from public.productos where sku = %s", (SONDA,))
        cur.execute("select count(*) from public.productos where sku = %s", (SONDA,))
        print("\nsonda eliminada, filas restantes:", cur.fetchone()[0])
    con_admin.close()
