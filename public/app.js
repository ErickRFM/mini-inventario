import {
  actualizarCantidad,
  agregarProducto,
  esStockBajo,
  listarProductos
} from "./productos.js";

const form = document.querySelector("#product-form");
const formError = document.querySelector("#form-error");
const feedback = document.querySelector("#feedback");
const productList = document.querySelector("#product-list");
const emptyState = document.querySelector("#empty-state");
const emptyTitle = document.querySelector("#empty-title");
const emptyText = document.querySelector("#empty-text");
const totalProducts = document.querySelector("#total-products");
const lowStockCount = document.querySelector("#low-stock-count");
const totalUnits = document.querySelector("#total-units");
const listCount = document.querySelector("#list-count");

function mostrarFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle("feedback-error", isError);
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

  editForm.addEventListener("submit", (event) => {
    event.preventDefault();
    error.textContent = "";
    input.removeAttribute("aria-invalid");
    try {
      actualizarCantidad(product.id, input.value);
      renderizar();
      mostrarFeedback(`Cantidad de ${product.nombre} actualizada.`);
      document.getElementById(`cantidad-${product.id}`)?.focus();
    } catch (updateError) {
      error.textContent = updateError.message;
      input.setAttribute("aria-invalid", "true");
      input.focus();
    }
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

function renderizar() {
  let products;
  try {
    products = listarProductos();
  } catch (error) {
    productList.replaceChildren();
    totalProducts.textContent = "0";
    lowStockCount.textContent = "0";
    totalUnits.textContent = "0";
    listCount.textContent = "0";
    emptyTitle.textContent = "No se pudo cargar el inventario";
    emptyText.textContent = error.message;
    emptyState.hidden = false;
    mostrarFeedback(error.message, true);
    return;
  }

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

form.addEventListener("submit", (event) => {
  event.preventDefault();
  limpiarErrores();
  try {
    const product = agregarProducto(Object.fromEntries(new FormData(form)));
    form.reset();
    renderizar();
    mostrarFeedback(`${product.nombre} se agregó al inventario.`);
    form.elements.nombre.focus();
  } catch (error) {
    mostrarErrorFormulario(error);
  }
});

for (const field of ["nombre", "sku", "cantidad", "minimo"]) {
  form.elements[field].addEventListener("input", () => {
    form.elements[field].removeAttribute("aria-invalid");
    document.querySelector(`#${field}-error`).textContent = "";
    formError.hidden = true;
  });
}

renderizar();
