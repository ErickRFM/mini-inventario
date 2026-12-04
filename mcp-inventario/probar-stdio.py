"""Habla el protocolo MCP por stdin/stdout con server.py, como lo haria un conector real.

No usa fastmcp.Client: escribe los mensajes JSON-RPC a mano y lee las respuestas. Sirve para
demostrar que `python mcp-inventario/server.py` es un servidor stdio valido y que un modelo ve las
dos herramientas sin necesitar codigo nuestro en el medio.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PYTHON = AQUI / ".venv" / "Scripts" / "python.exe"
if not PYTHON.exists():
    PYTHON = Path(sys.executable)

MENSAJES = [
    {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
        "protocolVersion": "2025-03-26",
        "capabilities": {},
        "clientInfo": {"name": "stdio-a-pano", "version": "0"},
    }},
    {"jsonrpc": "2.0", "method": "notifications/initialized"},
    {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
    {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {
        "name": "stock_bajo", "arguments": {}}},
    {"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {
        "name": "buscar_producto", "arguments": {"nombre": "%"}}},
    {"jsonrpc": "2.0", "id": 5, "method": "tools/call", "params": {
        "name": "ejecutar_sql", "arguments": {"sql": "drop table productos"}}},
]


def principal():
    proc = subprocess.Popen(
        [str(PYTHON), str(AQUI / "server.py")],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        cwd=str(AQUI), text=True, encoding="utf-8", bufsize=1,
    )
    for mensaje in MENSAJES:
        proc.stdin.write(json.dumps(mensaje) + "\n")
        proc.stdin.flush()
        if "id" not in mensaje:
            continue
        linea = proc.stdout.readline()
        try:
            respuesta = json.loads(linea)
        except json.JSONDecodeError:
            print(f"\n== id={mensaje['id']} -> respuesta no JSON: {linea.strip()[:200]}")
            continue
        if respuesta.get("id") == 1:
            info = respuesta["result"]
            print("servidor:", info["serverInfo"], "protocolo:", info["protocolVersion"])
        elif respuesta.get("id") == 2:
            print("herramientas:", [h["name"] for h in respuesta["result"]["tools"]])
        elif respuesta.get("id") in (3, 4):
            nombre = mensaje["params"]["name"]
            args = mensaje["params"]["arguments"]
            if "result" in respuesta:
                datos = respuesta["result"].get("structuredContent") or respuesta["result"]["content"]
                print(f"\ncall {nombre}({args}) ->")
                print("   ", json.dumps(datos, ensure_ascii=False)[:420])
                print("    isError:", respuesta["result"].get("isError"))
            else:
                print(f"\ncall {nombre}({args}) -> ERROR:", respuesta["error"])
        else:
            print(f"\n== id={respuesta.get('id')}", json.dumps(respuesta, ensure_ascii=False)[:300])
    proc.stdin.close()
    proc.terminate()
    print("\nproceso del servidor terminado por el lado del cliente: ok")


principal()
