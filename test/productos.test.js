import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  actualizarCantidad,
  agregarProducto,
  esStockBajo,
  listarProductos
} from "../public/productos.js";

let originalStorage;

beforeEach(() => {
  originalStorage = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    }
  };
});

afterEach(() => {
  if (originalStorage === undefined) {
    delete globalThis.localStorage;
  } else {
    globalThis.localStorage = originalStorage;
  }
});

test("agrega y persiste un producto normalizado", () => {
  const product = agregarProducto({
    nombre: "  Laptop  ",
    sku: "  lap-01 ",
    cantidad: "5",
    minimo: "3"
  });

  assert.equal(product.nombre, "Laptop");
  assert.equal(product.sku, "LAP-01");
  assert.equal(product.cantidad, 5);
  assert.equal(product.minimo, 3);
  assert.deepEqual(listarProductos(), [product]);
});

test("rechaza un SKU duplicado sin distinguir mayúsculas", () => {
  agregarProducto({ nombre: "Monitor", sku: "mon-01", cantidad: 2, minimo: 1 });
  assert.throws(
    () => agregarProducto({ nombre: "Otro", sku: "MON-01", cantidad: 1, minimo: 1 }),
    (error) => error.field === "sku" && /ya existe/.test(error.message)
  );
  assert.equal(listarProductos().length, 1);
});

test("rechaza campos obligatorios vacíos", () => {
  assert.throws(
    () => agregarProducto({ nombre: "", sku: "", cantidad: "", minimo: "" }),
    (error) => error.field === "nombre"
  );
});

test("rechaza cantidades negativas y decimales", () => {
  assert.throws(
    () => agregarProducto({ nombre: "Teclado", sku: "TEC-01", cantidad: -1, minimo: 0 }),
    (error) => error.field === "cantidad"
  );
  assert.throws(
    () => agregarProducto({ nombre: "Teclado", sku: "TEC-01", cantidad: 1.5, minimo: 0 }),
    (error) => error.field === "cantidad"
  );
});

test("actualiza la cantidad y conserva el resto del producto", () => {
  const product = agregarProducto({ nombre: "Silla", sku: "SIL-01", cantidad: 8, minimo: 2 });
  const updated = actualizarCantidad(product.id, "1");

  assert.equal(updated.cantidad, 1);
  assert.equal(updated.nombre, "Silla");
  assert.equal(updated.sku, "SIL-01");
  assert.equal(listarProductos()[0].cantidad, 1);
});

test("marca stock bajo solo cuando cantidad es menor que mínimo", () => {
  assert.equal(esStockBajo({ cantidad: 1, minimo: 2 }), true);
  assert.equal(esStockBajo({ cantidad: 2, minimo: 2 }), false);
  assert.equal(esStockBajo({ cantidad: 3, minimo: 2 }), false);
});

test("no sobrescribe datos dañados", () => {
  globalThis.localStorage.setItem("mini-inventario.productos.v1", "{roto");
  assert.throws(() => listarProductos(), /dañados/);
  assert.equal(globalThis.localStorage.getItem("mini-inventario.productos.v1"), "{roto");
});
