import express from "express";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
function esUrlSupabaseValida(value) {
  try {
    const url = new URL(value);
    const esLocal = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return url.protocol === "https:" || (url.protocol === "http:" && esLocal);
  } catch {
    return false;
  }
}

function esClavePublica(value) {
  if (value.startsWith("sb_secret_")) return false;
  if (value.startsWith("sb_publishable_")) return true;
  const partes = value.split(".");
  if (partes.length !== 3) return false;
  try {
    const claims = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8"));
    return claims.role === "anon";
  } catch {
    return false;
  }
}

function leerConfiguracionSupabase() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_KEY?.trim();
  if (!url || !key) return null;
  if (!esUrlSupabaseValida(url) || !esClavePublica(key)) {
    throw new Error("Configuración pública de Supabase inválida");
  }
  return { url, key };
}

function serializarConfiguracion(value) {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

const app = express();
const port = Number.parseInt(process.env.PORT || "3000", 10);

app.disable("x-powered-by");
app.use((_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  next();
});

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/config.js", (_request, response) => {
  response.setHeader("Cache-Control", "no-store");
  try {
    const config = leerConfiguracionSupabase();
    response.type("application/javascript").send(`window.__SUPABASE_CONFIG__ = ${serializarConfiguracion(config)};`);
  } catch {
    response.status(503).type("text/plain").send("Configuración de Supabase no disponible");
  }
});

app.get("/vendor/supabase.js", (_request, response) => {
  response.type("application/javascript").sendFile(
    path.join(currentDirectory, "node_modules", "@supabase", "supabase-js", "dist", "umd", "supabase.js")
  );
});

app.use(express.static(path.join(currentDirectory, "public")));

app.use((_request, response) => {
  response.status(404).type("text/plain").send("No encontrado");
});

export { app };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  app.listen(port, () => {
    console.log(`Mini Inventario disponible en http://localhost:${port}`);
  });
}
