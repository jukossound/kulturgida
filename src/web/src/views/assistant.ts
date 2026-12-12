// Chat con el asistente. La respuesta trae texto y los eventos reales de los que habla.
import { api, ApiError } from '../api';
import { eventCard } from '../card';
import { h } from '../dom';
import { errorMessage } from '../errors';
import { t } from '../i18n';
import type { View } from '../main';
import { session } from '../session';
import type { EventSummary } from '../types';
import { openLogin } from './login';

interface Message { from: 'me' | 'bot' | 'error'; text: string; events?: EventSummary[] }

// Fuera de la función para que la conversación siga ahí al volver de ver un evento.
let messages: Message[] = [];
let conversationId: string | null = null;
let busy = false;
let draw = () => {};
session.onChange(() => reset());

function reset() {
  messages = [];
  conversationId = null;
}

async function send(text: string) {
  if (busy || !text.trim()) return;
  if (!session.token) return openLogin(t('loginNeeded'));
  const owner = session.token;
  messages.push({ from: 'me', text });
  busy = true;
  draw();
  try {
    const answer = await api.chat(text, conversationId);
    if (session.token !== owner) return;
    conversationId = answer.conversationId;
    messages.push({ from: 'bot', text: answer.reply, events: answer.events });
  } catch (error) {
    const unavailable = error instanceof ApiError && [502, 503, 504].includes(error.status);
    messages.push({ from: 'error', text: unavailable ? t('errorAi') : errorMessage(error) });
  } finally {
    busy = false;
    draw();
  }
}

export function assistantView(): View {
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
  const input = h('input', { type: 'text', placeholder: t('chatPlaceholder'), 'aria-label': t('chatPlaceholder'), maxlength: 500, autocomplete: 'off' });
  const button = h('button', { class: 'primary' }, t('send'));
  const restart = h('button', { class: 'link', onclick: () => { reset(); draw(); } }, t('newChat'));
  const form = h('form', { class: 'chat-form', onsubmit: (event: SubmitEvent) => {
    event.preventDefault();
    const { value } = input;
    if (busy || !value.trim()) return;
    if (session.token) input.value = '';
    void send(value);
  } }, input, button);

  draw = () => {
    button.disabled = restart.disabled = busy;
    restart.hidden = !messages.length;
    log.replaceChildren(
      ...(messages.length
        ? messages.map((m) => h('div', { class: `message ${m.from}` },
            m.text.split('\n').filter((line) => line.trim()).map((line) => h('p', {}, line)),
            !!m.events?.length && h('div', { class: 'cards' }, m.events.map((e) => eventCard(e)))))
        : [h('div', { class: 'intro' }, h('p', {}, t('chatIntro')),
            h('div', { class: 'chips' }, [t('example1'), t('example2'), t('example3')].map((x) =>
              h('button', { class: 'chip', onclick: () => void send(x) }, x))))]),
      ...(busy ? [h('div', { class: 'message bot thinking' }, h('p', {}, t('thinking')))] : []));
    log.lastElementChild?.scrollIntoView({ block: messages.at(-1)?.from === 'bot' && !busy ? 'start' : 'nearest' });
  };

  const element = h('section', { class: 'page assistant' },
    h('div', { class: 'title-row' }, h('h1', {}, t('assistant')), restart), log, form, h('small', {}, t('chatWarning')));
  return { element, shown: () => { draw(); input.focus({ preventScroll: true }); } };
}
