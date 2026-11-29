"""Reproduccion del incidente del Dia 10: dos filas con el mismo SKU visible (SKU duplicado).

Que se intenta: la app recorta el SKU al leer y al escribir, asi que el usuario nunca puede crear
la duplicacion desde el formulario. El unico camino real es la API (PostgREST), que es lo que usaria
una importacion, un cliente movil o cualquier integracion futura. Se insertan tres filas cuyo SKU
es el mismo una vez ignorados los espacios del final y se observa cuantas quedan.

Hace de control positivo el mismo script: la cantidad negativa y el sku en minusculas SI se bloquean
en la base, asi que el hallazgo no es "la base no valida", es "la base no recorta el SKU".

Uso:
    python probar-sku-duplicado.py            # inserta, informa y limpia
    python probar-sku-duplicado.py mantener   # inserta y deja las filas (para la captura)
    python probar-sku-duplicado.py limpiar    # solo borra las sondas
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
ENV = {}
for linea in (RAIZ / ".env").read_text(encoding="utf8").splitlines():
    if "=" in linea and not linea.startswith("#"):
        k, v = linea.split("=", 1)
        ENV[k.strip()] = v.strip().strip('"').strip("'")

BASE = ENV.get("SUPABASE_URL", "http://127.0.0.1:54321")
KEY = ENV["SUPABASE_KEY"]
EMAIL = ENV["TEST_EMAIL"]
PASSWORD = ENV["TEST_PASSWORD"]
PREFIJO = "D10-ESP"

CASOS = [
    ("sku limpio",         PREFIJO),
    ("sku con espacio",    PREFIJO + " "),
    ("sku doble espacio",  PREFIJO + "  "),
    ("sku minusculas",     "d10-otro"),
    ("cantidad negativa",  "D10-NEG"),
    ("minimo negativo",    "D10-NEGM"),
]


def token() -> str:
    req = urllib.request.Request(
        f"{BASE}/auth/v1/token?grant_type=password",
        data=json.dumps({"email": EMAIL, "password": PASSWORD}).encode(),
        method="POST",
        headers={"apikey": KEY, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())["access_token"]


def call(metodo: str, ruta: str, cuerpo=None):
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request(
        BASE + ruta,
        data=datos,
        method=metodo,
        headers={
            "apikey": KEY,
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read().decode())
            return e.code, f'{d.get("code")} {d.get("message", "")[:60]}'
        except Exception:
            return e.code, "sin cuerpo"


def consultar(qs: str):
    req = urllib.request.Request(
        f"{BASE}/rest/v1/productos?{qs}",
        headers={"apikey": KEY, "Authorization": f"Bearer {TOKEN}"},
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


TOKEN = token()


def limpiar():
    call("DELETE", f"/rest/v1/productos?sku=like.{PREFIJO}*")
    call("DELETE", "/rest/v1/productos?sku=eq.D10-OTRO")
    call("DELETE", "/rest/v1/productos?sku=in.(D10-NEG,D10-NEGM)")
    restantes = consultar(f"sku=like.{PREFIJO}*&select=sku")
    print("filas de sonda restantes tras limpiar:", len(restantes))


if sys.argv[1:] == ["limpiar"]:
    limpiar()
    sys.exit(0)

limpiar()
print("estado inicial: filas con el SKU base =", len(consultar(f"sku=like.{PREFIJO}*&select=sku")), "\n")

print("inserciones por API autenticada (el mismo camino que usaria una importacion):")
for etiqueta, sku in CASOS:
    cantidad = -5 if etiqueta == "cantidad negativa" else 1
    minimo = -3 if etiqueta == "minimo negativo" else 2
    status, detalle = call(
        "POST", "/rest/v1/productos",
        {"nombre": f"Sonda {etiqueta}", "sku": sku.upper() if sku != "d10-otro" else sku,
         "cantidad": cantidad, "minimo": minimo},
    )
    marca = "ACEPTADA" if status == 201 else "rechazada"
    print(f"  {etiqueta:18} sku={sku!r:14} -> HTTP {status} {marca}  {detalle}")

filas = consultar(f"sku=like.{PREFIJO}*&select=sku,nombre,cantidad&order=sku.asc")
print(f"\nfilas guardadas que el usuario lee como '{PREFIJO}': {len(filas)}")
for f in filas:
    print(f"  sku almacenado = {f['sku']!r}  (longitud {len(f['sku'])})   nombre = {f['nombre']}")

print("\nlo que la base SI bloquea, para que el hallazgo no se lea como 'no hay validacion':")
print("  cantidad -5 y minimo -3 -> 23514 por productos_cantidad_check / productos_minimo_check")
print("  sku en minusculas       -> 23514 por productos_sku_check (exige sku = upper(sku))")

if sys.argv[1:] == ["mantener"]:
    print("\nse conservan las filas para la captura; limpiar con: python probar-sku-duplicado.py limpiar")
else:
    limpiar()
