const STORAGE_KEY = "mini-inventario.productos.v1";

function crearError(message, field) {
  const error = new Error(message);
  error.field = field;
  throw error;
}

function normalizarTexto(value, field, label, maxLength) {
  if (typeof value !== "string" || value.trim().length === 0) {
    crearError(`${label} es obligatorio.`, field);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    crearError(`${label} no puede superar ${maxLength} caracteres.`, field);
  }
  return normalized;
}

function normalizarEntero(value, field, label) {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) {
      crearError(`${label} debe ser un entero mayor o igual que cero.`, field);
    }
    return value;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
    crearError(`${label} debe ser un entero mayor o igual que cero.`, field);
  }
  const normalized = Number(value.trim());
  if (!Number.isSafeInteger(normalized)) {
    crearError(`${label} es demasiado grande.`, field);
  }
  return normalized;
}

function leerProductos() {
  let stored;
  try {
    stored = globalThis.localStorage.getItem(STORAGE_KEY);
  } catch {
    crearError("No se pudieron leer los productos guardados en este navegador.");
  }
  if (!stored) return [];

  let parsed;
  try {
    parsed = JSON.parse(stored);
  } catch {
    crearError("Los productos guardados están dañados. No se modificaron.");
  }
  if (!Array.isArray(parsed)) {
    crearError("Los productos guardados no tienen un formato válido. No se modificaron.");
  }

  return parsed.map((product) => {
    if (!product || typeof product.id !== "string" || product.id.length === 0) {
      crearError("Los productos guardados no tienen un formato válido. No se modificaron.");
    }
    return {
      id: product.id,
      nombre: normalizarTexto(product.nombre, "nombre", "El nombre", 120),
      sku: normalizarTexto(product.sku, "sku", "El SKU", 40).toUpperCase(),
      cantidad: normalizarEntero(product.cantidad, "cantidad", "La cantidad"),
      minimo: normalizarEntero(product.minimo, "minimo", "El mínimo"),
      created_at: typeof product.created_at === "string" ? product.created_at : ""
    };
  });
}

function guardarProductos(products) {
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
  } catch {
    crearError("No se pudieron guardar los productos en este navegador.");
  }
}

export function listarProductos() {
  return leerProductos();
}

export function agregarProducto(input) {
  const nombre = normalizarTexto(input?.nombre, "nombre", "El nombre", 120);
  const sku = normalizarTexto(input?.sku, "sku", "El SKU", 40).toUpperCase();
  const cantidad = normalizarEntero(input?.cantidad, "cantidad", "La cantidad");
  const minimo = normalizarEntero(input?.minimo, "minimo", "El mínimo");
  const products = leerProductos();

  if (products.some((product) => product.sku.toUpperCase() === sku)) {
    crearError("Este SKU ya existe en tu inventario.", "sku");
  }

  const product = {
    id: globalThis.crypto.randomUUID(),
    nombre,
    sku,
    cantidad,
    minimo,
    created_at: new Date().toISOString()
  };
  products.push(product);
  guardarProductos(products);
  return { ...product };
}

export function actualizarCantidad(id, amount) {
  const cantidad = normalizarEntero(amount, "cantidad", "La cantidad");
  const products = leerProductos();
  const index = products.findIndex((product) => product.id === id);
  if (index === -1) {
    crearError("El producto ya no está disponible.", "cantidad");
  }
  products[index] = { ...products[index], cantidad };
  guardarProductos(products);
  return { ...products[index] };
}

export function esStockBajo(product) {
  return product.cantidad < product.minimo;
}
