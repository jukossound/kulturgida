// Quién ha iniciado sesión. Avisa a la interfaz cuando cambia.
import type { User } from './types';

const KEY = 'kulturgida.session';

class Session {
  token: string | null = null;
  user: User | null = null;
  private listeners: (() => void)[] = [];

  constructor() {
    // sessionStorage aguanta al recargar la página y se borra al cerrar la pestaña.
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
      if (saved?.token && saved?.user) Object.assign(this, { token: saved.token, user: saved.user });
    } catch {
      sessionStorage.removeItem(KEY);
    }
  }

  open(token: string, user: User) {
    this.token = token;
    this.user = user;
    sessionStorage.setItem(KEY, JSON.stringify({ token, user }));
    this.listeners.forEach((notify) => notify());
  }

  updateUser(user: User) {
    if (this.token) this.open(this.token, user);
  }

  close() {
    this.token = this.user = null;
    sessionStorage.removeItem(KEY);
    this.listeners.forEach((notify) => notify());
  }

  onChange(listener: () => void) {
    this.listeners.push(listener);
  }
}

export const session = new Session();
