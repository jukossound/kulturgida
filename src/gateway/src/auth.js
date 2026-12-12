// Comprobación del JWT en un único sitio: los servicios de detrás ya no tienen que hacerlo.
import jwt from 'jsonwebtoken';
import { config } from './config.js';

/** Mira si la petición trae un token válido y, si es así, anota quién es en x-user-id. */
export function identify(req, res, next) {
  delete req.headers['x-user-id']; // nadie de fuera puede hacerse pasar por otro usuario

  const header = req.headers.authorization;
  if (!header) return next(); // visita anónima: puede ver lo público

  try {
    const token = header.replace(/^Bearer /, '');
    // Se fija el algoritmo para que no se acepte un token firmado de otra manera.
    const { sub } = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    req.headers['x-user-id'] = sub;
  } catch {
    return res.status(401).json({ error: 'La sesión no es válida o ha caducado' });
  }
  next();
}

/** Corta el paso si nadie ha iniciado sesión. */
export function requireLogin(req, res, next) {
  if (req.headers['x-user-id']) return next();
  res.status(401).json({ error: 'Hay que iniciar sesión' });
}
