// Piezas que comparten todas las rutas.
import { PrismaClient } from '@prisma/client';
import { config } from './config.js';

export const prisma = new PrismaClient();

/** Error con código HTTP: se lanza en cualquier sitio y lo traduce el manejador de index.js */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** El gateway ya ha comprobado el JWT y nos dice quién es en la cabecera x-user-id. */
export function requireUser(req, _res, next) {
  req.userId = req.get('x-user-id');
  if (!req.userId) throw new HttpError(401, 'Hay que iniciar sesión');
  next();
}

/** Comunicación entre servicios: preguntamos al catálogo si el evento existe. */
export async function assertEventExists(eventId) {
  let response;
  try {
    response = await fetch(`${config.catalogueUrl}/events/${encodeURIComponent(eventId)}`, {
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new HttpError(503, 'El catálogo no está disponible');
  }
  if (response.status === 404) throw new HttpError(404, 'Evento no encontrado');
  if (!response.ok) throw new HttpError(503, 'El catálogo no está disponible');
}

/** Nunca se devuelve el usuario tal cual: passwordHash no debe salir del servicio. */
export function publicUser(user) {
  const { id, email, displayName, language, preferences } = user;
  return { id, email, displayName, language, preferences };
}
