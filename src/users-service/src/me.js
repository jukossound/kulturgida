// Todo lo que cuelga de /me: perfil, preferencias y agenda de quien ha iniciado sesión.
import { Router } from 'express';
import { z } from 'zod';
import { config } from './config.js';
import { assertEventExists, HttpError, prisma, publicUser, requireUser } from './shared.js';

const slugs = z.array(z.string().max(100)).max(50);
const profileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(60),
    language: z.enum(['es', 'eu', 'en']),
    preferences: z.object({ categories: slugs, towns: slugs }),
  })
  .partial();
const statusSchema = z.object({ status: z.enum(['favorite', 'going']) });

export const me = Router();
me.use(requireUser);

me.get('/', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (!user) throw new HttpError(401, 'La cuenta ya no existe');
  res.json(publicUser(user));
});

me.patch('/', async (req, res) => {
  const data = profileSchema.parse(req.body);
  res.json(publicUser(await prisma.user.update({ where: { id: req.userId }, data })));
});

// RGPD: derecho de supresión. Agenda y reseñas se borran en cascada.
me.delete('/', async (req, res) => {
  await prisma.user.delete({ where: { id: req.userId } });
  // Sus charlas con el asistente viven en otro servicio. Si está caído, caducan solas a los 30 días.
  await fetch(`${config.discoveryUrl}/internal/conversations`, {
    method: 'DELETE',
    headers: { 'x-user-id': req.userId },
    signal: AbortSignal.timeout(3000),
  }).catch((error) => console.error(`No se han borrado las conversaciones: ${error.message}`));
  res.status(204).end();
});

me.get('/agenda', async (req, res) => {
  const items = await prisma.savedEvent.findMany({
    where: { userId: req.userId },
    select: { eventId: true, status: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(items);
});

// PUT y no POST: repetir la misma petición deja el mismo resultado (es idempotente).
me.put('/agenda/:eventId', async (req, res) => {
  const { status } = statusSchema.parse(req.body);
  const { eventId } = req.params;
  await assertEventExists(eventId);
  const item = await prisma.savedEvent.upsert({
    where: { userId_eventId: { userId: req.userId, eventId } },
    update: { status },
    create: { userId: req.userId, eventId, status },
    select: { eventId: true, status: true, createdAt: true },
  });
  res.json(item);
});

me.delete('/agenda/:eventId', async (req, res) => {
  await prisma.savedEvent.deleteMany({ where: { userId: req.userId, eventId: req.params.eventId } });
  res.status(204).end();
});
