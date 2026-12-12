// Ventana de acceso: email y contraseña, o Google.
import { api, ApiError } from '../api';
import { h } from '../dom';
import { errorMessage } from '../errors';
import { getLanguage, t } from '../i18n';
import { session } from '../session';

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: Record<string, unknown>): void;
}
declare global {
  interface Window { google?: { accounts: { id: GoogleIdentity } } }
}

let script: Promise<void> | null = null;
/** El botón lo pone Google con su propio script; solo se descarga al abrir esta ventana. */
function loadGoogle(): Promise<void> {
  script ??= new Promise<void>((resolve, reject) => {
    const tag = h('script', { src: 'https://accounts.google.com/gsi/client', async: true });
    tag.onload = () => resolve();
    tag.onerror = () => { script = null; reject(new Error('google')); };
    document.head.append(tag);
  });
  return script;
}

export function openLogin(message?: string) {
  const dialog = h('dialog', { class: 'login' });
  let registering = false;

  const error = h('p', { class: 'error', role: 'alert' });
  const email = h('input', { type: 'email', required: true, autocomplete: 'email', maxlength: 254 });
  const password = h('input', { type: 'password', required: true, maxlength: 72 });
  const name = h('input', { type: 'text', maxlength: 60, autocomplete: 'name' });
  const nameRow = h('label', {}, t('name'), name);
  const help = h('small', {}, t('passwordHelp'));
  const title = h('h2');
  const submit = h('button', { class: 'primary wide' });
  const toggle = h('button', { type: 'button', class: 'link', onclick: () => { registering = !registering; draw(); } });
  const googleBox = h('div', { class: 'google' });

  function draw() {
    title.textContent = submit.textContent = registering ? t('register') : t('login');
    toggle.textContent = registering ? t('toLogin') : t('toRegister');
    nameRow.hidden = help.hidden = !registering;
    name.required = registering;
    password.minLength = registering ? 8 : 0;
    password.autocomplete = registering ? 'new-password' : 'current-password';
    error.textContent = '';
  }

  async function enter(action: () => ReturnType<typeof api.login>) {
    error.textContent = '';
    submit.disabled = true;
    try {
      const { token, user } = await action();
      dialog.close();
      session.open(token, user);
    } catch (reason) {
      const status = reason instanceof ApiError ? reason.status : -1;
      error.textContent = status === 401 ? t('errorCredentials') : status === 409 ? t('errorEmailTaken') : errorMessage(reason);
    } finally {
      submit.disabled = false;
    }
  }

  const form = h('form', {
    onsubmit: (event: SubmitEvent) => {
      event.preventDefault();
      void enter(() => registering
        ? api.register(email.value, password.value, name.value.trim())
        : api.login(email.value, password.value));
    },
  }, nameRow, h('label', {}, t('email'), email), h('label', {}, t('password'), password, help), error, submit);

  dialog.append(
    h('button', { class: 'close', 'aria-label': t('close'), onclick: () => dialog.close() }, '×'),
    title,
    ...(message ? [h('p', {}, message)] : []),
    googleBox, form, toggle,
  );
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  draw();
  document.body.append(dialog);
  dialog.showModal();

  void (async () => {
    const { googleClientId } = await api.authConfig();
    if (!googleClientId) return;
    await loadGoogle();
    const google = window.google!.accounts.id;
    google.initialize({ client_id: googleClientId, callback: ({ credential }) => void enter(() => api.google(credential)) });
    const button = h('div');
    googleBox.append(button, h('p', { class: 'or' }, t('or')));
    google.renderButton(button, { theme: 'outline', size: 'large', width: 300, locale: getLanguage() });
  })().catch(() => undefined); // sin Google se puede entrar igualmente con contraseña
}

/** Ejecuta la acción si hay sesión; si no, pide entrar. */
export function withLogin(action: () => void) {
  if (session.token) action();
  else openLogin(t('loginNeeded'));
}
