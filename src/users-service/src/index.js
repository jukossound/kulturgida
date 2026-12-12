// Servicio de usuarios: arranque, rutas y traducción de errores a respuestas HTTP.
import { readFileSync } from 'node:fs';
import express from 'express';
import { parse } from 'yaml';
import { ZodError } from 'zod';
import { auth } from './auth.js';
import { config } from './config.js';
import { me } from './me.js';
import { reviews } from './reviews.js';
import { prisma } from './shared.js';

const openapi = parse(readFileSync(new URL('./openapi.yaml', import.meta.url), 'utf8'));
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));

app.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: 'ok' });
});
app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use('/auth', auth);
app.use('/me', me);
app.use('/events/:eventId/reviews', reviews);
app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// Express reconoce el manejador de errores porque tiene cuatro parámetros.
app.use((error, _req, res, _next) => {
  if (error instanceof ZodError) {
    const details = error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return res.status(422).json({ error: 'Datos no válidos', details });
  }
  if (error.code === 'P2002') return res.status(409).json({ error: 'Ese email ya está registrado' });
  if (error.code === 'P2025' || error.code === 'P2003') {
    return res.status(401).json({ error: 'La cuenta ya no existe' });
  }
  const status = error.status ?? 500;
  if (status >= 500) console.error(error);
  // De un fallo inesperado no se cuentan detalles hacia fuera: se quedan en el log.
  res.status(status).json({ error: status === 500 ? 'Error interno' : error.message });
});

const server = app.listen(config.port, () => console.log(`users-service en el puerto ${config.port}`));
process.on('SIGTERM', () => server.close(() => prisma.$disconnect()));
