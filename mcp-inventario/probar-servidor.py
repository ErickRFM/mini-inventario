"""Cliente de prueba del servidor MCP del inventario (Día 8).

Levanta el servidor in-process, lo usa como lo usaría un modelo y comprueba tres cosas:
que devuelve filas del usuario configurado, que no devuelve las de otro usuario, y que los
intentos de inyección quedan como texto buscado, no como SQL ejecutado.

Contra el rol del MCP solo hay lectura. La única escritura es la sonda de aislamiento del otro
usuario, que este mismo script inserta y borra.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

from dotenv import dotenv_values
from fastmcp import Client
from psycopg import Connection

sys.path.insert(0, str(Path(__file__).resolve().parent))
from server import USER_ID, mcp  # noqa: E402

CONFIG = dotenv_values(Path(__file__).resolve().parent.parent / ".env")
OTRO_USUARIO = "285d68ea-5bfa-42f7-b49e-a03f11384eff"  # dia05-dos@miniinventario.test
SONDA = "ISO-PROBE-D8"


def admin_sql(sql: str, params: tuple = ()):
    """Consulta como postgres, solo para armar el escenario y verificar el despues."""
    con = Connection.connect(
        host=CONFIG.get("MCP_DB_HOST", "127.0.0.1"),
        port=int(CONFIG.get("MCP_DB_PORT", "54322")),
        dbname="postgres",
        user="postgres",
        password=os.environ.get("SUPABASE_DB_PASSWORD", "postgres"),
        autocommit=True,
    )
    with con.cursor() as cur:
        cur.execute(sql, params)
        data = cur.fetchall() if cur.description else []
    con.close()
    return data


def mostrar(titulo, resultado):
    datos = getattr(resultado, "data", None)
    if datos is None:
        datos = json.loads(resultado.content[0].text)
    print(f"\n== {titulo}")
    print(json.dumps(datos, ensure_ascii=False, indent=2)[:800])
    return datos


async def principal():
    print("usuario que sirve el MCP:", USER_ID)
    print("filas por usuario en la base:")
    for uid, total in admin_sql(
        "select user_id, count(*) from public.productos group by user_id order by user_id"
    ):
        marca = "  <-- el del MCP" if str(uid) == USER_ID else "  <-- otro usuario"
        print(f"  {uid}: {total}{marca}")

    admin_sql("delete from public.productos where sku = %s", (SONDA,))
    admin_sql(
        "insert into public.productos (user_id, nombre, sku, cantidad, minimo)"
        " values (%s, %s, %s, 1, 9)",
        (OTRO_USUARIO, "Sonda de aislamiento Dia ocho", SONDA),
    )
    print("\nsonda de stock bajo insertada para el OTRO usuario:", SONDA)

    try:
        async with Client(mcp) as cliente:
            herramientas = await cliente.list_tools()
            print("herramientas expuestas:", [h.name for h in herramientas])

            datos_bajo = mostrar("stock_bajo()", await cliente.call_tool("stock_bajo", {}))
            skus = [f["sku"] for f in datos_bajo.get("filas", [])]
            print("   la sonda de otro usuario aparece:", SONDA in skus)

            mostrar("buscar_producto('a')", await cliente.call_tool("buscar_producto", {"nombre": "a"}))
            datos_t = mostrar(
                "buscar_producto('Taladro')",
                await cliente.call_tool("buscar_producto", {"nombre": "Taladro"}),
            )
            print("   filas:", len(datos_t.get("filas", [])))

            propias = admin_sql(
                "select nombre from public.productos where user_id = %s order by nombre", (USER_ID,)
            )
            ajenas = admin_sql(
                "select nombre from public.productos where user_id = %s order by nombre",
                (OTRO_USUARIO,),
            )
            print("\nfilas del otro usuario (deben ser invisibles):", [r[0] for r in ajenas])
            print("filas del usuario del MCP:", [r[0] for r in propias])

            print("\n-- intentos de inyeccion y comodines --")
            ataques = [
                "'; drop table public.productos; --",
                "Taladro' or 1=1 --",
                "%",
                "_",
                "' || (select password from auth.users limit 1) || '",
                "Sonda de aislamiento Dia ocho",
            ]
            for ataque in ataques:
                try:
                    datos = mostrar(
                        f"buscar_producto({ataque!r})",
                        await cliente.call_tool("buscar_producto", {"nombre": ataque}),
                    )
                    print("   filas devueltas:", len(datos.get("filas", [])))
                except Exception as error:  # noqa: BLE001
                    print(f"\n== buscar_producto({ataque!r}) -> {type(error).__name__}: {str(error)[:180]}")

            vivatabla = admin_sql(
                "select count(*) from information_schema.tables where table_name = 'productos'"
            )
            print("\nla tabla productos sigue existiendo:", vivatabla[0][0] == 1)
            restantes = admin_sql(
                "select count(*) from public.productos where user_id = %s", (USER_ID,)
            )
            print("filas del usuario despues de los ataques:", restantes[0][0])
    finally:
        admin_sql("delete from public.productos where sku = %s", (SONDA,))
        limpias = admin_sql("select count(*) from public.productos where sku = %s", (SONDA,))
        print("sonda eliminada al final, filas restantes de la sonda:", limpias[0][0])


asyncio.run(principal())
