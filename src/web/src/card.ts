// Tarjeta de evento: la misma en la lista, la agenda, el asistente y los similares.
import { h, safeUrl } from './dom';
import { place, price, text, when } from './format';
import type { EventSummary } from './types';

export function picture(url: string | null | undefined, category: string, slug: string) {
  const fallback = () => h('div', { class: 'picture fallback', 'data-category': slug, 'aria-hidden': 'true' }, category);
  const src = safeUrl(url ?? null);
  if (!src) return fallback();
  const image = h('img', { class: 'picture', src, alt: '', loading: 'lazy' });
  image.addEventListener('error', () => image.replaceWith(fallback()));
  return image;
}

export function eventCard(event: EventSummary, ...extra: HTMLElement[]) {
  return h('article', { class: 'card' },
    h('a', { href: `#/event/${encodeURIComponent(event.id)}` },
      picture(event.images[0], text(event.category), event.category.slug),
      h('div', { class: 'card-body' },
        h('p', { class: 'when' }, when(event), event.schedule && event.schedule.length < 20 ? ` · ${event.schedule}` : ''),
        h('h3', {}, text(event.title)),
        h('p', { class: 'where' }, place(event)),
        h('p', { class: 'tags' },
          h('span', {}, text(event.category)),
          h('span', { class: event.price.isFree ? 'free' : '' }, price(event))))),
    ...extra);
}
