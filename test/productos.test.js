import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LIMITE_ENTERO,
  actualizarCantidad,
  agregarProducto,
  esStockBajo,
  listarProductos
} from "../public/productos.js";

const columnas = "id,nombre,sku,cantidad,minimo,created_at";

function producto(overrides = {}) {
  return {
    id: "producto-1",
    nombre: "Laptop",
    sku: "LAP-01",
    cantidad: 5,
    minimo: 3,
    created_at: "2026-11-27T12:00:00Z",
    ...overrides
  };
}

function crearCliente({ rows = [], data = null, error = null } = {}) {
  const calls = [];
  const query = {
    select(value) {
      calls.push(["select", value]);
      return query;
    },
    insert(value) {
      calls.push(["insert", value]);
      return query;
    },
    update(value) {
      calls.push(["update", value]);
      return query;
    },
    eq(column, value) {
      calls.push(["eq", column, value]);
      return query;
    },
    order(column, options) {
      calls.push(["order", column, options]);
      return Promise.resolve({ data: rows, error });
    },
    single() {
      calls.push(["single"]);
      return Promise.resolve({ data, error });
    }
  };
  return {
    client: {
      from(table) {
        calls.push(["from", table]);
        return query;
      }
    },
    calls
  };
}

test("lista productos con las columnas necesarias y el orden más reciente", async () => {
  const { client, calls } = crearCliente({
    rows: [producto({ nombre: "  Laptop  ", sku: "lap-01" })]
  });

  const products = await listarProductos(client);

  assert.deepEqual(products, [producto()]);
  assert.deepEqual(calls, [
    ["from", "productos"],
    ["select", columnas],
    ["order", "created_at", { ascending: false }]
  ]);
});

test("agrega un producto normalizado sin permitir user_id desde el navegador", async () => {
  const { client, calls } = crearCliente({ data: producto() });

  const created = await agregarProducto({
    nombre: "  Laptop  ",
    sku: "  lap-01 ",
    cantidad: "5",
    minimo: "3",
    user_id: "otro-usuario"
  }, client);

  assert.deepEqual(created, producto());
  assert.deepEqual(calls, [
    ["from", "productos"],
    ["insert", { nombre: "Laptop", sku: "LAP-01", cantidad: 5, minimo: 3 }],
    ["select", columnas],
    ["single"]
  ]);
});

test("rechaza campos obligatorios vacíos", async () => {
  const { client } = crearCliente();
  await assert.rejects(
    agregarProducto({ nombre: " ", sku: "", cantidad: "", minimo: "" }, client),
    (error) => error.field === "nombre"
  );
});

test("rechaza cantidades negativas, decimales y fuera del entero de Postgres", async () => {
  const { client } = crearCliente();
  for (const cantidad of ["-1", "1.5", String(LIMITE_ENTERO + 1)]) {
    await assert.rejects(
      agregarProducto({ nombre: "Teclado", sku: "TEC-01", cantidad, minimo: 0 }, client),
      (error) => error.field === "cantidad"
    );
  }
});

test("rechaza un SKU que supera 40 caracteres después de convertir a mayúsculas", async () => {
  const { client } = crearCliente();
  await assert.rejects(
    agregarProducto({ nombre: "Cable", sku: "ß".repeat(40), cantidad: 1, minimo: 0 }, client),
    (error) => error.field === "sku" && /40 caracteres/.test(error.message)
  );
});

test("traduce un SKU duplicado a un error del campo sku", async () => {
  const { client } = crearCliente({ error: { code: "23505" } });
  await assert.rejects(
    agregarProducto({ nombre: "Monitor", sku: "MON-01", cantidad: 2, minimo: 1 }, client),
    (error) => error.field === "sku" && /ya existe/.test(error.message)
  );
});

test("traduce un rechazo de RLS sin revelar detalles internos", async () => {
  const { client } = crearCliente({ error: { code: "42501", message: "detalle interno" } });
  await assert.rejects(
    agregarProducto({ nombre: "Monitor", sku: "MON-01", cantidad: 2, minimo: 1 }, client),
    (error) => error.message === "No tienes permiso para realizar esta operación."
  );
});

test("actualiza solo la cantidad del producto seleccionado", async () => {
  const { client, calls } = crearCliente({ data: producto({ cantidad: 1 }) });

  const updated = await actualizarCantidad("producto-1", "1", client);

  assert.equal(updated.cantidad, 1);
  assert.equal(updated.nombre, "Laptop");
  assert.deepEqual(calls, [
    ["from", "productos"],
    ["update", { cantidad: 1 }],
    ["eq", "id", "producto-1"],
    ["select", columnas],
    ["single"]
  ]);
});

test("informa cuando la actualización ya no encuentra el producto", async () => {
  const { client } = crearCliente({ data: null, error: { code: "PGRST116" } });
  await assert.rejects(
    actualizarCantidad("producto-1", "1", client),
    (error) => error.field === "cantidad" && /ya no está disponible/.test(error.message)
  );
});

test("rechaza respuestas dañadas de Supabase", async () => {
  const { client } = crearCliente({ rows: [{ id: "incompleto" }] });
  await assert.rejects(listarProductos(client), /El nombre es obligatorio/);
});

test("exige un cliente de Supabase", async () => {
  await assert.rejects(listarProductos(null), /no está configurado/);
});

test("marca stock bajo solo cuando cantidad es menor que mínimo", () => {
  assert.equal(esStockBajo({ cantidad: 1, minimo: 2 }), true);
  assert.equal(esStockBajo({ cantidad: 2, minimo: 2 }), false);
  assert.equal(esStockBajo({ cantidad: 3, minimo: 2 }), false);
});
