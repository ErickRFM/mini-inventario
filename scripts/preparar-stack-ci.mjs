// @ts-check
// Prepara en CI el Supabase local desechable que consumen las pruebas de Playwright
// y publica los valores resultantes en GITHUB_ENV. Nunca imprime llaves ni contraseñas.
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const VERSION_CLI = '3.4.0';
// Las pruebas solo necesitan Kong, GoTrue, PostgREST y PostgreSQL.
const CONTENEDORES_EXCLUIDOS = 'studio,edge-runtime,postgres-meta,logflare,vector,imgproxy,realtime,storage-api,mailpit';
const EMAIL = 'dia06-ci@miniinventario.test';
const PASSWORD = `Ci-${crypto.randomBytes(9).toString('base64url')}`;

function ocultar(texto) {
  return texto
    .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/g, '<llave-oculta>')
    .replace(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '<jwt-oculto>')
    .replace(/(postgres|postgresql):\/\/\S+@\S+/gi, '<url-de-db-oculta>');
}

function supabase(...args) {
  // En Windows Node exige shell para lanzar el shim .cmd de npx, así que se pasa
  // la orden como un solo texto: los argumentos de este script son fijos.
  const resultado = process.platform === 'win32'
    ? spawnSync(['npx', '-y', `supabase@${VERSION_CLI}`, ...args].join(' '), { encoding: 'utf8', shell: true })
    : spawnSync('npx', ['-y', `supabase@${VERSION_CLI}`, ...args], { encoding: 'utf8' });
  const salida = `${resultado.stdout ?? ''}${resultado.stderr ?? ''}`;
  if (resultado.error) throw new Error(`No se pudo ejecutar npx: ${resultado.error.message}`);
  if (resultado.status !== 0) {
    throw new Error(`\`supabase ${args.join(' ')}\` terminó con código ${resultado.status}:\n${ocultar(salida)}`);
  }
  return salida;
}

function parseJson(texto) {
  // El CLI añade avisos antes y después del JSON ("Stopped services: ...").
  return JSON.parse(texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1));
}

const VARIABLES = ['SUPABASE_URL', 'SUPABASE_KEY', 'TEST_EMAIL', 'TEST_PASSWORD'];
const SENSIBLES = ['SUPABASE_KEY', 'TEST_PASSWORD'];

function escribirEnv(clave, valor) {
  const archivo = process.env.GITHUB_ENV;
  if (!archivo) throw new Error(`Falta GITHUB_ENV; no se puede exportar ${clave}.`);
  // El runner repite en el log las variables que llegan desde GITHUB_ENV, así que
  // primero se registran como valores a ocultar; sin esto la contraseña quedaría visible.
  if (SENSIBLES.includes(clave)) console.log(`::add-mask::${valor}`);
  fs.appendFileSync(archivo, `${clave}=${valor}\n`);
}

async function preparar() {
  const secretos = VARIABLES.map((nombre) => process.env[`CI_${nombre}`]);
  if (secretos.every(Boolean)) {
    VARIABLES.forEach((nombre, indice) => escribirEnv(nombre, secretos[indice]));
    console.log('Se usaron los secretos del repositorio; no se arrancó Supabase local.');
    return;
  }
  if (secretos.some(Boolean)) {
    console.log(`Aviso: solo están definidos ${VARIABLES.filter((_, i) => secretos[i]).join(', ')}; se ignoran y se usa el stack local.`);
  }

  console.log(`Arrancando Supabase local sin: ${CONTENEDORES_EXCLUIDOS}`);
  supabase('start', '--exclude', CONTENEDORES_EXCLUIDOS);
  const estado = parseJson(supabase('status', '-o', 'json'));
  const url = estado.API_URL;
  const llave = estado.PUBLISHABLE_KEY || estado.ANON_KEY;
  const servicio = estado.SERVICE_ROLE_KEY;
  if (!url || !llave || !servicio) {
    throw new Error('supabase status no devolvió API_URL, la llave pública ni SERVICE_ROLE_KEY.');
  }

  const filas = await fetch(`${url}/rest/v1/productos?select=sku&limit=1`, {
    headers: { apikey: llave, Authorization: `Bearer ${servicio}` },
  });
  if (!filas.ok) {
    throw new Error(`La tabla productos no está disponible (HTTP ${filas.status}): ${ocultar(await filas.text())}`);
  }
  console.log('Migración aplicada: /rest/v1/productos responde con la llave de servicio.');

  const usuario = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: llave, Authorization: `Bearer ${servicio}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD, email_confirm: true }),
  });
  if (!usuario.ok && usuario.status !== 422) {
    throw new Error(`No se pudo crear el usuario de prueba (HTTP ${usuario.status}).`);
  }
  console.log(`Usuario de prueba listo (${usuario.status === 422 ? 'ya existía' : 'creado'}).`);

  escribirEnv('SUPABASE_URL', url);
  escribirEnv('SUPABASE_KEY', llave);
  escribirEnv('TEST_EMAIL', EMAIL);
  escribirEnv('TEST_PASSWORD', PASSWORD);
  console.log('Variables exportadas a GITHUB_ENV: SUPABASE_URL, SUPABASE_KEY, TEST_EMAIL, TEST_PASSWORD.');
}

try {
  await preparar();
} catch (error) {
  console.error(`[preparar-stack-ci] ${/** @type {Error} */ (error).message}`);
  process.exitCode = 1;
}
