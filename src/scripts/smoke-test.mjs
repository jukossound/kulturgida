// Prueba de extremo a extremo contra el sistema arrancado:  node scripts/smoke-test.mjs
// Crea un usuario de usar y tirar, recorre la API por el gateway y lo borra al final.
import { createHmac, randomUUID } from 'node:crypto';

const BASE = process.env.API_URL ?? 'http://localhost:8080/api/v1';
let failures = 0;

function check(name, ok, detail = '') {
  if (!ok) failures += 1;
  console.log(`${ok ? 'OK   ' : 'FALLO'} ${name}${ok ? '' : `  -> ${detail}`}`);
}
async function call(method, path, { body, token, headers } = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      ...(body && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* respuesta sin JSON */ }
  return { status: response.status, data };
}
const expectStatus = (name, r, status) =>
  check(name, r.status === status, `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);

// --- Catálogo
const page = (await call('GET', '/events?limit=5')).data;
check('hay eventos', page.total > 0, JSON.stringify(page).slice(0, 200));
const event = page.items[0];
const freeInBilbao = (await call('GET', '/events?town=bilbao&free=true&limit=50')).data;
check('filtro gratis + Bilbao', freeInBilbao.items.length > 0 &&
  freeInBilbao.items.every((e) => e.price.isFree && e.municipality.slug === 'bilbao'));
const range = (await call('GET', '/events?from=2026-12-19&to=2026-12-20&limit=100')).data;
check('filtro por fechas', range.items.every((e) => e.startDate <= '2026-12-20' && e.endDate >= '2026-12-19'));
check('búsqueda de texto', (await call('GET', '/events?q=jazz')).data.total > 0);
const near = (await call('GET', '/events?near=43.263,-2.935&radius=3&limit=100')).data;
check('búsqueda por cercanía', near.total > 0 && near.items.every((e) => e.location));
check('categorías y municipios', (await call('GET', '/categories')).data.length > 3 &&
  (await call('GET', '/towns')).data.length > 20);
expectStatus('parámetro no válido -> 422', await call('GET', '/events?limit=99999'), 422);
expectStatus('coordenadas imposibles -> 422', await call('GET', '/events?near=999,999'), 422);
expectStatus('evento inexistente -> 404', await call('GET', '/events/nope/full'), 404);

// --- Usuarios
const account = { email: `smoke-${randomUUID()}@example.com`, password: randomUUID(), displayName: 'Prueba' };
const registered = await call('POST', '/auth/register', { body: account });
if (registered.status === 429) {
  console.log('El gateway limita los accesos a 20 cada 15 minutos: espera o ejecuta  docker compose restart gateway');
  process.exit(1);
}
expectStatus('registro', registered, 201);
check('la contraseña no se devuelve', !JSON.stringify(registered.data).toLowerCase().includes('hash'));
expectStatus('email repetido -> 409', await call('POST', '/auth/register', { body: account }), 409);
expectStatus('contraseña corta -> 422',
  await call('POST', '/auth/register', { body: { ...account, password: '123' } }), 422);
expectStatus('contraseña incorrecta -> 401',
  await call('POST', '/auth/login', { body: { ...account, password: 'incorrecta' } }), 401);
const login = await call('POST', '/auth/login', { body: account });
expectStatus('login', login, 200);
const { token, user } = login.data;

expectStatus('mi perfil', await call('GET', '/me', { token }), 200);
const preferences = { categories: ['concierto'], towns: ['bilbao'] };
const updated = await call('PATCH', '/me', { token, body: { language: 'eu', preferences } });
check('guardar preferencias', updated.data.preferences?.towns?.[0] === 'bilbao' && updated.data.language === 'eu');
expectStatus('marcar "voy"', await call('PUT', `/me/agenda/${event.id}`, { token, body: { status: 'going' } }), 200);
expectStatus('guardar evento inexistente -> 404',
  await call('PUT', '/me/agenda/nope', { token, body: { status: 'going' } }), 404);
expectStatus('reseña', await call('PUT', `/events/${event.id}/reviews/mine`,
  { token, body: { rating: 5, comment: 'Muy bien' } }), 200);
expectStatus('reseña con nota 9 -> 422',
  await call('PUT', `/events/${event.id}/reviews/mine`, { token, body: { rating: 9 } }), 422);
const full = (await call('GET', `/events/${event.id}/full`, { token })).data;
check('vista combinada del gateway', full.event?.id === event.id && full.savedStatus === 'going' &&
  full.reviews?.count >= 1, JSON.stringify(full).slice(0, 300));

// --- Seguridad
expectStatus('agenda sin sesión -> 401', await call('GET', '/me/agenda'), 401);
expectStatus('cabecera x-user-id falsificada -> 401',
  await call('GET', '/me', { headers: { 'x-user-id': user.id } }), 401);
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const unsigned = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp: 4102444800 })}`;
const forged = `${unsigned}.${createHmac('sha256', 'otra-clave').update(unsigned).digest('base64url')}`;
expectStatus('token firmado con otra clave -> 401', await call('GET', '/me', { token: forged }), 401);
expectStatus('ruta interna no publicada -> 404', await call('POST', '/internal/ingest'), 404);

// --- Descubrimiento: mapa, tiempo y búsqueda por significado
const places = (await call('GET', '/events/map?town=bilbao')).data;
check('mapa agrupado por lugar', places.length > 0 && places.every((p) => p.count >= 1 && p.events.length <= 4));
const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const weather = await call('GET', `/weather?lat=43.26&lon=-2.93&date=${tomorrow}`);
check('tiempo previsto', weather.status === 200 && weather.data.max >= weather.data.min, JSON.stringify(weather.data));
const meaning = (await call('GET', '/search?q=musika%20klasikoa&town=bilbao')).data;
check('búsqueda por significado con filtro', meaning.total > 0 &&
  meaning.items.every((e) => e.municipality.slug === 'bilbao'), JSON.stringify(meaning).slice(0, 200));
const similar = (await call('GET', `/events/${event.id}/similar`)).data;
check('eventos parecidos', similar.length > 0 && similar.every((e) => e.id !== event.id));

// --- Asistente
expectStatus('asistente sin sesión -> 401', await call('POST', '/assistant/chat', { body: { message: 'hola' } }), 401);
const filters = await call('POST', '/assistant/query', { token, body: { text: 'teatro gratis en Bilbao' } });
if (filters.status === 503) {
  console.log('AVISO el modelo de lenguaje no responde: se saltan sus pruebas');
} else {
  check('frase -> filtros', filters.data.category === 'teatro' && filters.data.town === 'bilbao' && filters.data.free,
    JSON.stringify(filters.data));
  const chat = await call('POST', '/assistant/chat', { token, body: { message: 'Recomiéndame un concierto en Bilbao' } });
  if (chat.status === 503) console.log('AVISO cuota del modelo agotada: se salta la conversación');
  else check('el asistente cita eventos reales', chat.status === 200 && chat.data.events.length > 0,
    JSON.stringify(chat.data).slice(0, 300));
  const other = (await call('POST', '/auth/register',
    { body: { ...account, email: `smoke-${randomUUID()}@example.com` } })).data.token;
  expectStatus('conversación de otra persona -> 404', await call('POST', '/assistant/chat',
    { token: other, body: { message: 'hola', conversationId: chat.data.conversationId ?? 'ajena' } }), 404);
  await call('DELETE', '/me', { token: other });
}

// --- Limpieza
expectStatus('borrar cuenta', await call('DELETE', '/me', { token }), 204);
const after = (await call('GET', `/events/${event.id}/reviews`)).data;
check('sus reseñas se borran con la cuenta', !after.items.some((r) => r.author === 'Prueba'));

console.log(failures ? `\n${failures} prueba(s) fallida(s)` : '\nTodo correcto');
process.exit(failures ? 1 : 0);
