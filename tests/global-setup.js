// @ts-check
import fs from 'node:fs';
import path from 'node:path';

export default async function globalSetup() {
  const url = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_KEY;
  const email = process.env.TEST_EMAIL;
  const password = process.env.TEST_PASSWORD;
  const faltantes = Object.entries({ SUPABASE_URL: url, SUPABASE_KEY: anon, TEST_EMAIL: email, TEST_PASSWORD: password })
    .filter(([, valor]) => !valor)
    .map(([clave]) => clave);
  if (faltantes.length > 0) {
    throw new Error(`Faltan variables de entorno para las pruebas: ${faltantes.join(', ')}`);
  }

  const respuesta = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!respuesta.ok) {
    throw new Error(`El usuario de prueba no pudo autenticarse (HTTP ${respuesta.status}).`);
  }
  const sesion = await respuesta.json();

  const projectRef = new URL(url).hostname.split('.')[0];
  const appOrigin = new URL(process.env.APP_URL ?? 'http://127.0.0.1:3000').origin;
  const archivo = path.resolve('tests/.auth/sesion.json');
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(
    archivo,
    JSON.stringify({
      cookies: [],
      origins: [{ origin: appOrigin, localStorage: [{ name: `sb-${projectRef}-auth-token`, value: JSON.stringify(sesion) }] }],
    }),
  );
}
