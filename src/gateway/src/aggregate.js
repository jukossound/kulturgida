// Agregación: una sola petición del navegador se convierte en varias internas en paralelo.
import { config } from './config.js';

const { catalogue, users } = config.services;

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw Object.assign(new Error(`${url}: ${response.status}`), { status: response.status });
  return response.json();
}

/** Lo secundario puede fallar sin romper la página: se devuelve null en su lugar. */
const optional = (promise) => promise.catch(() => null);

export async function fullEvent(req, res) {
  const id = encodeURIComponent(req.params.id);
  const userId = req.headers['x-user-id'];

  let event;
  try {
    event = await getJson(`${catalogue}/events/${id}`);
  } catch (error) {
    const notFound = error.status === 404;
    return res.status(notFound ? 404 : 502).json({
      error: notFound ? 'Evento no encontrado' : 'El catálogo no está disponible',
    });
  }

  const [venue, reviews, agenda] = await Promise.all([
    event.venueId ? optional(getJson(`${catalogue}/venues/${encodeURIComponent(event.venueId)}`)) : null,
    optional(getJson(`${users}/events/${id}/reviews`)),
    userId ? optional(getJson(`${users}/me/agenda`, { 'x-user-id': userId })) : null,
  ]);
  const savedStatus = agenda?.find((item) => item.eventId === event.id)?.status ?? null;
  res.json({ event, venue, reviews, savedStatus });
}
