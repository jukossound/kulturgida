// Utilidades para construir la página sin framework.
type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown>;

/**
 * Crea un elemento: h('button', { class: 'primary', onclick: guardar }, 'Guardar').
 * Los textos se insertan como texto, nunca como HTML: aunque un evento trajera
 * "<script>", se vería escrito en pantalla en lugar de ejecutarse.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Child | Child[])[]) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value as EventListener);
    else if (name === 'class') element.className = String(value);
    else if (name === 'value') (element as HTMLInputElement).value = String(value);
    else element.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) element.append(child instanceof Node ? child : String(child));
  }
  return element;
}

/** Solo enlaces web: descarta cosas como "javascript:...". */
export function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
}

let timer = 0;
export function toast(message: string) {
  const box = document.getElementById('toast')!;
  box.textContent = message;
  box.classList.add('visible');
  clearTimeout(timer);
  timer = window.setTimeout(() => box.classList.remove('visible'), 3500);
}
