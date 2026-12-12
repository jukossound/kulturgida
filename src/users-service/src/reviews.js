// Reseñas de un evento: leerlas es público, escribirlas exige sesión.
import { Router } from 'express';
import { z } from 'zod';
import { assertEventExists, prisma, requireUser } from './shared.js';

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).default(''),
});

const view = (r) => ({
  id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, author: r.user.displayName,
});
const withAuthor = { user: { select: { displayName: true } } };

export const reviews = Router({ mergeParams: true });

reviews.get('/', async (req, res) => {
  const where = { eventId: req.params.eventId };
  const [items, stats] = await Promise.all([
    prisma.review.findMany({ where, include: withAuthor, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.review.aggregate({ where, _avg: { rating: true }, _count: true }),
  ]);
  res.json({ average: stats._avg.rating, count: stats._count, items: items.map(view) });
});

reviews.put('/mine', requireUser, async (req, res) => {
  const data = reviewSchema.parse(req.body);
  const { eventId } = req.params;
  await assertEventExists(eventId);
  const review = await prisma.review.upsert({
    where: { userId_eventId: { userId: req.userId, eventId } },
    update: data,
    create: { ...data, userId: req.userId, eventId },
    include: withAuthor,
  });
  res.json(view(review));
});

reviews.delete('/mine', requireUser, async (req, res) => {
  await prisma.review.deleteMany({ where: { userId: req.userId, eventId: req.params.eventId } });
  res.status(204).end();
});
