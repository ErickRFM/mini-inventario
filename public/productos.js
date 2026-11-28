const LIMITE_ENTERO = 2147483647;

function crearError(message, field) {
  const error = new Error(message);
  error.field = field;
  throw error;
}

function normalizarTexto(value, field, label, maxLength = Infinity) {
  if (typeof value !== "string" || value.trim().length === 0) {
    crearError(`${label} es obligatorio.`, field);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    crearError(`${label} no puede superar ${maxLength} caracteres.`, field);
  }
  return normalized;
}

function normalizarSku(value) {
  const sku = normalizarTexto(value, "sku", "El SKU").toUpperCase();
  if (sku.length > 40) {
    crearError("El SKU no puede superar 40 caracteres.", "sku");
  }
  return sku;
}

function normalizarEntero(value, field, label) {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0 || value > LIMITE_ENTERO) {
      crearError(`${label} debe ser un entero entre 0 y ${LIMITE_ENTERO}.`, field);
    }
    return value;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
    crearError(`${label} debe ser un entero mayor o igual que cero.`, field);
  }
  const normalized = Number(value.trim());
  if (!Number.isSafeInteger(normalized) || normalized > LIMITE_ENTERO) {
    crearError(`${label} no puede superar ${LIMITE_ENTERO}.`, field);
  }
  return normalized;
}

function normalizarProducto(product) {
  if (!product || typeof product.id !== "string" || product.id.length === 0) {
    throw new Error("Supabase devolvió un producto con formato inválido.");
  }
  return {
    id: product.id,
    nombre: normalizarTexto(product.nombre, "nombre", "El nombre", 120),
    sku: normalizarSku(product.sku),
    cantidad: normalizarEntero(product.cantidad, "cantidad", "La cantidad"),
    minimo: normalizarEntero(product.minimo, "minimo", "El mínimo"),
    created_at: typeof product.created_at === "string" ? product.created_at : ""
  };
}

function traducirErrorSupabase(error, accion) {
  if (error?.code === "23505") {
    crearError("Este SKU ya existe en tu inventario.", "sku");
  }
  if (error?.code === "42501") {
    crearError("No tienes permiso para realizar esta operación.");
  }
  if (error?.code === "22023" || error?.code === "22003") {
    crearError(`El valor no puede superar ${LIMITE_ENTERO}.`);
  }
  if (error?.code === "23514") {
    crearError("Los datos no cumplen las reglas del inventario.");
  }
  if (error?.code === "PGRST301" || error?.code === "PGRST302") {
    crearError("Tu sesión ya no es válida. Inicia sesión de nuevo.");
  }
  if (error?.code === "PGRST116" && accion === "actualizar la cantidad") {
    crearError("El producto ya no está disponible.", "cantidad");
  }
  throw new Error(`No se pudo ${accion}. Intenta de nuevo.`);
}

function exigirCliente(client) {
  if (!client) {
    crearError("Supabase no está configurado en este servidor.");
  }
}

export async function listarProductos(client) {
  exigirCliente(client);
  const { data, error } = await client
    .from("productos")
    .select("id,nombre,sku,cantidad,minimo,created_at")
    .order("created_at", { ascending: false });
  if (error) traducirErrorSupabase(error, "cargar el inventario");
  if (!Array.isArray(data)) throw new Error("Supabase devolvió una respuesta inválida.");
  return data.map(normalizarProducto);
}

export async function agregarProducto(input, client) {
  exigirCliente(client);
  const product = {
    nombre: normalizarTexto(input?.nombre, "nombre", "El nombre", 120),
    sku: normalizarSku(input?.sku),
    cantidad: normalizarEntero(input?.cantidad, "cantidad", "La cantidad"),
    minimo: normalizarEntero(input?.minimo, "minimo", "El mínimo")
  };
  const { data, error } = await client
    .from("productos")
    .insert(product)
    .select("id,nombre,sku,cantidad,minimo,created_at")
    .single();
  if (error) traducirErrorSupabase(error, "agregar el producto");
  return normalizarProducto(data);
}

export async function actualizarCantidad(id, amount, client) {
  exigirCliente(client);
  if (typeof id !== "string" || id.length === 0) {
    crearError("El producto ya no está disponible.", "cantidad");
  }
  const cantidad = normalizarEntero(amount, "cantidad", "La cantidad");
  const { data, error } = await client
    .from("productos")
    .update({ cantidad })
    .eq("id", id)
    .select("id,nombre,sku,cantidad,minimo,created_at")
    .single();
  if (error) traducirErrorSupabase(error, "actualizar la cantidad");
  if (!data) crearError("El producto ya no está disponible.", "cantidad");
  return normalizarProducto(data);
}

export function esStockBajo(product) {
  return product.cantidad < product.minimo;
}

export { LIMITE_ENTERO, normalizarEntero };
