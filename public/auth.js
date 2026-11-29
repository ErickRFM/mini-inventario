import { clienteSupabase } from "./supabase.js";

function errorSinCliente() {
  const error = new Error("Supabase no está configurado en este servidor.");
  error.field = "config";
  throw error;
}

function traducirErrorAuth(error, accion) {
  const code = error?.code ?? error?.error_code;
  const status = error?.status;
  if (code === "invalid_credentials") {
    const mensaje = new Error("Correo o contraseña incorrectos.");
    mensaje.field = "password";
    throw mensaje;
  }
  if (code === "user_already_exists") {
    const mensaje = new Error("Ya existe una cuenta con este correo.");
    mensaje.field = "email";
    throw mensaje;
  }
  if (code === "weak_password") {
    const mensaje = new Error("La contraseña es demasiado débil. Usa al menos 8 caracteres.");
    mensaje.field = "password";
    throw mensaje;
  }
  if (code === "email_address_invalid") {
    const mensaje = new Error("Introduce un correo válido.");
    mensaje.field = "email";
    throw mensaje;
  }
  if (code === "email_not_confirmed") {
    const mensaje = new Error("Confirma tu correo antes de iniciar sesión.");
    mensaje.field = "email";
    throw mensaje;
  }
  if (code === "over_email_send_rate_limit") {
    throw new Error("Se alcanzó el límite de correos de Supabase. Intenta más tarde.");
  }
  if (status === 400 && accion === "iniciar sesión") {
    const mensaje = new Error("Correo o contraseña incorrectos.");
    mensaje.field = "password";
    throw mensaje;
  }
  if (status === 422) {
    const mensaje = new Error("Ya existe una cuenta con este correo.");
    mensaje.field = "email";
    throw mensaje;
  }
  throw new Error(`No se pudo ${accion}. Intenta de nuevo.`);
}

function normalizarCredenciales(email, password, longitudMinima = 0) {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    const error = new Error("Introduce un correo válido.");
    error.field = "email";
    throw error;
  }
  if (typeof password !== "string" || password.length === 0 || password.length < longitudMinima) {
    const error = new Error(longitudMinima > 0
      ? `La contraseña debe tener al menos ${longitudMinima} caracteres.`
      : "Introduce tu contraseña.");
    error.field = "password";
    throw error;
  }
  return { email: email.trim().toLowerCase(), password };
}

export async function obtenerSesion() {
  if (!clienteSupabase) errorSinCliente();
  const { data, error } = await clienteSupabase.auth.getSession();
  if (error) traducirErrorAuth(error, "recuperar la sesión");
  return data.session;
}

export async function iniciarSesion(email, password) {
  if (!clienteSupabase) errorSinCliente();
  const credentials = normalizarCredenciales(email, password);
  const { data, error } = await clienteSupabase.auth.signInWithPassword(credentials);
  if (error) traducirErrorAuth(error, "iniciar sesión");
  return data.session;
}

export async function registrarUsuario(email, password) {
  if (!clienteSupabase) errorSinCliente();
  const credentials = normalizarCredenciales(email, password, 8);
  const { data, error } = await clienteSupabase.auth.signUp(credentials);
  if (error) traducirErrorAuth(error, "crear la cuenta");
  return { session: data.session, user: data.user };
}

export async function cerrarSesion() {
  if (!clienteSupabase) errorSinCliente();
  const { error } = await clienteSupabase.auth.signOut();
  if (error) traducirErrorAuth(error, "cerrar sesión");
}

export function observarSesion(callback) {
  if (!clienteSupabase) return () => {};
  const { data } = clienteSupabase.auth.onAuthStateChange((event, session) => {
    callback(session, event);
  });
  return () => data.subscription.unsubscribe();
}
