// Fechas, precios y textos en el idioma elegido.
import { getLanguage, t } from './i18n';
import type { EventSummary, Text } from './types';

/** Los eventos solo vienen en euskera y castellano; en inglés se muestra el castellano. */
export function text(value: Text | null | undefined): string {
  if (!value) return '';
  return (getLanguage() === 'eu' ? value.eu ?? value.es : value.es ?? value.eu) ?? '';
}

/** Fecha local en formato AAAA-MM-DD (toISOString daría la de Londres, que de noche es otro día). */
export function isoDate(date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
export const addDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return isoDate(date);
};
/** Este fin de semana: si hoy es domingo, solo hoy; si no, del próximo (o actual) sábado al domingo. */
export function weekend(): [string, string] {
  const day = new Date().getDay();
  return day === 0 ? [isoDate(), isoDate()] : [addDays(6 - day), addDays(7 - day)];
}

const locales = { es: 'es-ES', eu: 'eu-ES', en: 'en-GB' };
export const locale = () => locales[getLanguage()];

export function day(iso: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  const date = new Date(`${iso}T12:00:00`);
  if (date.getFullYear() !== new Date().getFullYear()) options = { ...options, year: 'numeric' };
  return new Intl.DateTimeFormat(locale(), options).format(date);
}

export function when(event: EventSummary): string {
  const today = isoDate();
  if (event.startDate === event.endDate) {
    return event.startDate === today ? t('today') : event.startDate === addDays(1) ? t('tomorrow') : day(event.startDate);
  }
  return event.startDate <= today ? `${t('until')} ${day(event.endDate)}` : `${day(event.startDate)} – ${day(event.endDate)}`;
}

export function price(event: EventSummary): string {
  if (event.price.isFree) return t('free');
  return event.price.text ?? t('priceUnknown');
}
export const place = (event: EventSummary) =>
  [event.venueName, text(event.municipality)].filter(Boolean).join(', ') || (event.online ? 'Online' : '');
