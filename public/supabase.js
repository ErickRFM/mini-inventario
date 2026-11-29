const config = globalThis.__SUPABASE_CONFIG__ ?? null;
const library = globalThis.supabase;

export const configuracionSupabase = config;
export const errorClienteSupabase = !library
  ? "No se pudo cargar el cliente de Supabase."
  : null;

export const clienteSupabase = config && library
  ? library.createClient(config.url, config.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    })
  : null;
