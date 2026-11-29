import {
  actualizarCantidad,
  agregarProducto,
  esStockBajo,
  listarProductos
} from "./productos.js";
import {
  cerrarSesion,
  iniciarSesion,
  observarSesion,
  obtenerSesion,
  registrarUsuario
} from "./auth.js";
import { clienteSupabase, errorClienteSupabase } from "./supabase.js";

const authView = document.querySelector("#auth-view");
const authLoading = document.querySelector("#auth-loading");
const authFeedback = document.querySelector("#auth-feedback");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const loginButton = document.querySelector("#login-button");
const registerButton = document.querySelector("#register-button");
const logoutButton = document.querySelector("#logout-button");
const sessionBar = document.querySelector("#session-bar");
const anonymousBadge = document.querySelector("#anonymous-badge");
const userEmail = document.querySelector("#user-email");
const appView = document.querySelector("#app-view");
const inventoryPanel = document.querySelector("#inventory-panel");
const form = document.querySelector("#product-form");
const formError = document.querySelector("#form-error");
const addButton = document.querySelector("#add-button");
const feedback = document.querySelector("#feedback");
const productList = document.querySelector("#product-list");
const emptyState = document.querySelector("#empty-state");
const emptyTitle = document.querySelector("#empty-title");
const emptyText = document.querySelector("#empty-text");
const totalProducts = document.querySelector("#total-products");
const lowStockCount = document.querySelector("#low-stock-count");
const totalUnits = document.querySelector("#total-units");
const listCount = document.querySelector("#list-count");

let sesionActiva = false;
let secuenciaRender = 0;
let usuarioActivoId = null;
let generacionSesion = 0;

function mostrarFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle("feedback-error", isError);
}

function mostrarFeedbackAuth(message, isError = false) {
  authFeedback.textContent = message;
  authFeedback.hidden = !message;
  authFeedback.classList.toggle("feedback-error", isError);
}

function limpiarInventario() {
  secuenciaRender += 1;
  productList.replaceChildren();
  totalProducts.textContent = "0";
  lowStockCount.textContent = "0";
  totalUnits.textContent = "0";
  listCount.textContent = "0";
  feedback.textContent = "";
  feedback.classList.remove("feedback-error");
  emptyTitle.textContent = "Tu inventario está vacío";
  emptyText.textContent = "Agrega tu primer producto con el formulario.";
  emptyState.hidden = true;
  inventoryPanel.removeAttribute("aria-busy");
  addButton.disabled = false;
}

function mostrarAutenticacion(message = "", isError = false) {
  generacionSesion += 1;
  usuarioActivoId = null;
  sesionActiva = false;
  limpiarInventario();
  form.reset();
  limpiarErrores();
  appView.hidden = true;
  authView.hidden = false;
  authLoading.hidden = true;
  sessionBar.hidden = true;
  anonymousBadge.hidden = false;
  loginForm.reset();
  registerForm.reset();
  for (const authForm of [loginForm, registerForm]) {
    for (const input of authForm.elements) input.removeAttribute("aria-invalid");
  }
  mostrarFeedbackAuth(message, isError);
}

function limpiarErrores() {
  formError.textContent = "";
  formError.hidden = true;
  for (const field of ["nombre", "sku", "cantidad", "minimo"]) {
    const input = form.elements[field];
    const error = document.querySelector(`#${field}-error`);
    input.removeAttribute("aria-invalid");
    error.textContent = "";
  }
}

function mostrarErrorFormulario(error) {
  limpiarErrores();
  formError.textContent = error.message;
  formError.hidden = false;
  if (error.field && form.elements[error.field]) {
    const input = form.elements[error.field];
    const fieldError = document.querySelector(`#${error.field}-error`);
    input.setAttribute("aria-invalid", "true");
    fieldError.textContent = error.message;
    input.focus();
  }
}

function mostrarErrorAuth(authForm, error) {
  for (const input of authForm.elements) input.removeAttribute("aria-invalid");
  mostrarFeedbackAuth(error.message, true);
  if (error.field && authForm.elements[error.field]) {
    const input = authForm.elements[error.field];
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", "auth-feedback");
    input.focus();
  }
}

async function conOperacion(button, action) {
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    return await action();
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

function sesionSigueActiva(generacion) {
  return sesionActiva && generacion === generacionSesion;
}

function crearEditor(product) {
  const editForm = document.createElement("form");
  editForm.className = "inline-edit";
  editForm.setAttribute("aria-label", `Actualizar cantidad de ${product.nombre}`);

  const field = document.createElement("div");
  field.className = "field";

  const label = document.createElement("label");
  const inputId = `cantidad-${product.id}`;
  label.htmlFor = inputId;
  label.textContent = "Nueva cantidad";

  const input = document.createElement("input");
  input.id = inputId;
  input.name = "cantidad";
  input.type = "number";
  input.min = "0";
  input.max = "2147483647";
  input.step = "1";
  input.inputMode = "numeric";
  input.value = String(product.cantidad);
  input.required = true;

  const error = document.createElement("p");
  error.className = "inline-edit-error";
  error.setAttribute("role", "alert");
  input.setAttribute("aria-describedby", `${inputId}-error`);
  error.id = `${inputId}-error`;

  const actions = document.createElement("div");
  actions.className = "inline-edit-actions";

  const button = document.createElement("button");
  button.type = "submit";
  button.className = "button button-secondary";
  button.textContent = "Guardar";

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "button button-secondary";
  cancelButton.textContent = "Cancelar";

  field.append(label, input);
  actions.append(button, cancelButton);
  editForm.append(field, actions, error);

  cancelButton.addEventListener("click", () => {
    input.value = String(product.cantidad);
    input.removeAttribute("aria-invalid");
    error.textContent = "";
    input.focus();
  });

  editForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const generacion = generacionSesion;
    error.textContent = "";
    input.removeAttribute("aria-invalid");
    await conOperacion(button, async () => {
      try {
        await actualizarCantidad(product.id, input.value, clienteSupabase);
        if (!sesionSigueActiva(generacion)) return;
        await renderizar();
        if (!sesionSigueActiva(generacion)) return;
        mostrarFeedback(`Cantidad de ${product.nombre} actualizada.`);
        document.getElementById(`cantidad-${product.id}`)?.focus();
      } catch (updateError) {
        if (!sesionSigueActiva(generacion)) return;
        error.textContent = updateError.message;
        input.setAttribute("aria-invalid", "true");
        input.focus();
      }
    });
  });

  return editForm;
}

function crearTarjeta(product) {
  const lowStock = esStockBajo(product);
  const card = document.createElement("article");
  card.className = `product-card${lowStock ? " product-card-low" : ""}`;

  const header = document.createElement("div");
  header.className = "product-header";

  const title = document.createElement("h3");
  title.className = "product-name";
  title.textContent = product.nombre;

  const status = document.createElement("span");
  status.className = `status-badge${lowStock ? " status-badge-low" : ""}`;
  status.textContent = lowStock ? "Stock bajo" : "Stock correcto";

  const details = document.createElement("dl");
  details.className = "product-details";

  for (const [labelText, value] of [
    ["SKU", product.sku],
    ["Cantidad", product.cantidad],
    ["Mínimo", product.minimo]
  ]) {
    const group = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = labelText;
    description.textContent = String(value);
    group.append(term, description);
    details.append(group);
  }

  header.append(title, status);
  card.append(header, details, crearEditor(product));
  return card;
}

function renderizarProductos(products) {
  const lowStockProducts = products.filter(esStockBajo);
  totalProducts.textContent = String(products.length);
  lowStockCount.textContent = String(lowStockProducts.length);
  totalUnits.textContent = String(products.reduce((total, product) => total + product.cantidad, 0));
  listCount.textContent = String(products.length);
  productList.replaceChildren(...products.map(crearTarjeta));
  emptyTitle.textContent = "Tu inventario está vacío";
  emptyText.textContent = "Agrega tu primer producto con el formulario.";
  emptyState.hidden = products.length > 0;
}

async function renderizar() {
  if (!sesionActiva || !clienteSupabase) return;
  const secuencia = ++secuenciaRender;
  inventoryPanel.setAttribute("aria-busy", "true");
  addButton.disabled = true;
  emptyState.hidden = false;
  emptyTitle.textContent = "Cargando inventario…";
  emptyText.textContent = "Consultando tus productos en Supabase.";
  try {
    const products = await listarProductos(clienteSupabase);
    if (secuencia !== secuenciaRender || !sesionActiva) return;
    renderizarProductos(products);
    mostrarFeedback("");
  } catch (error) {
    if (secuencia !== secuenciaRender || !sesionActiva) return;
    productList.replaceChildren();
    totalProducts.textContent = "0";
    lowStockCount.textContent = "0";
    totalUnits.textContent = "0";
    listCount.textContent = "0";
    emptyTitle.textContent = "No se pudo cargar el inventario";
    emptyText.textContent = error.message;
    emptyState.hidden = false;
    mostrarFeedback(error.message, true);
  } finally {
    if (secuencia === secuenciaRender && sesionActiva) {
      inventoryPanel.removeAttribute("aria-busy");
      addButton.disabled = false;
    }
  }
}

async function mostrarInventario(session) {
  if (!session) {
    mostrarAutenticacion();
    return;
  }
  const nuevoUsuarioId = session.user?.id ?? "";
  if (nuevoUsuarioId !== usuarioActivoId) {
    generacionSesion += 1;
    usuarioActivoId = nuevoUsuarioId;
    limpiarInventario();
    form.reset();
    limpiarErrores();
  }
  sesionActiva = true;
  secuenciaRender += 1;
  authView.hidden = true;
  appView.hidden = false;
  sessionBar.hidden = false;
  anonymousBadge.hidden = true;
  userEmail.textContent = session.user?.email ?? "";
  await renderizar();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  mostrarFeedbackAuth("");
  const boton = loginButton;
  const otroBoton = registerButton;
  boton.disabled = true;
  otroBoton.disabled = true;
  try {
    const session = await iniciarSesion(
      loginForm.elements.email.value,
      loginForm.elements.password.value
    );
    loginForm.reset();
    await mostrarInventario(session);
  } catch (error) {
    mostrarErrorAuth(loginForm, error);
  } finally {
    boton.disabled = false;
    otroBoton.disabled = false;
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  mostrarFeedbackAuth("");
  const boton = registerButton;
  const otroBoton = loginButton;
  boton.disabled = true;
  otroBoton.disabled = true;
  try {
    const { session } = await registrarUsuario(
      registerForm.elements.email.value,
      registerForm.elements.password.value
    );
    registerForm.reset();
    if (session) {
      await mostrarInventario(session);
    } else {
      mostrarAutenticacion("Cuenta creada. Revisa tu correo y confirma la cuenta antes de iniciar sesión.");
    }
  } catch (error) {
    mostrarErrorAuth(registerForm, error);
  } finally {
    boton.disabled = false;
    otroBoton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  await conOperacion(logoutButton, async () => {
    try {
      await cerrarSesion();
      mostrarAutenticacion("Sesión cerrada correctamente.");
    } catch (error) {
      mostrarFeedback(error.message, true);
    }
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const generacion = generacionSesion;
  limpiarErrores();
  await conOperacion(addButton, async () => {
    try {
      const product = await agregarProducto(Object.fromEntries(new FormData(form)), clienteSupabase);
      if (!sesionSigueActiva(generacion)) return;
      form.reset();
      await renderizar();
      if (!sesionSigueActiva(generacion)) return;
      mostrarFeedback(`${product.nombre} quedó registrado en la tabla.`);
      form.elements.nombre.focus();
    } catch (error) {
      if (!sesionSigueActiva(generacion)) return;
      mostrarErrorFormulario(error);
    }
  });
});

for (const field of ["nombre", "sku", "cantidad", "minimo"]) {
  form.elements[field].addEventListener("input", () => {
    form.elements[field].removeAttribute("aria-invalid");
    document.querySelector(`#${field}-error`).textContent = "";
    formError.hidden = true;
  });
}

for (const authForm of [loginForm, registerForm]) {
  for (const input of authForm.elements) {
    input.addEventListener("input", () => input.removeAttribute("aria-invalid"));
  }
}

async function iniciarAplicacion() {
  if (!clienteSupabase) {
    mostrarAutenticacion(errorClienteSupabase ?? "Supabase no está configurado en este servidor.", true);
    return;
  }
  try {
    const session = await obtenerSesion();
    await mostrarInventario(session);
  } catch (error) {
    mostrarAutenticacion(error.message, true);
  }
  observarSesion((session, event) => {
    if (session) {
      void mostrarInventario(session);
    } else if (event !== "INITIAL_SESSION") {
      mostrarAutenticacion("Tu sesión finalizó. Inicia sesión de nuevo.");
    }
  });
}

iniciarAplicacion();
