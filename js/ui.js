// Utilitários de interface. Tudo é criado via DOM (sem innerHTML com dados do usuário).

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const fmt = (n, digits = 0) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: digits });

export const macroLine = (n) => `C ${fmt(n.c)} g · P ${fmt(n.p)} g · G ${fmt(n.f)} g`;

export function field(label, props) {
  const input = h('input', { autocomplete: 'off', ...props });
  return { input, el: h('label', { class: 'field' }, h('span', {}, label), input) };
}

export const numberField = (label, value, props = {}) =>
  field(label, {
    type: 'text',
    inputmode: 'decimal',
    value: value || value === 0 ? String(value).replace('.', ',') : '',
    onfocus: (e) => e.target.select(),
    ...props,
  });

/** Painel que sobe de baixo. O botão voltar do Android fecha o <dialog>. */
export function sheet(title, build, onClose) {
  const body = h('div', { class: 'sheet-body' });
  const dialog = h(
    'dialog',
    { class: 'sheet' },
    h(
      'header',
      { class: 'sheet-head' },
      h('h2', {}, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fechar', onclick: () => dialog.close() }, '✕'),
    ),
    body,
  );
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
  });
  document.body.append(dialog);
  build(body, () => dialog.close());
  dialog.showModal();
  return dialog;
}

export function confirmSheet(title, message, actionLabel) {
  return new Promise((resolve) => {
    let answer = false;
    sheet(
      title,
      (body, close) => {
        body.append(
          h('p', { class: 'muted' }, message),
          h('button', { class: 'btn danger', onclick: () => { answer = true; close(); } }, actionLabel),
          h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
        );
      },
      () => resolve(answer),
    );
  });
}

export function toast(message) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, message);
  // Dentro do diálogo aberto, senão o aviso fica escondido atrás dele.
  const host = [...document.querySelectorAll('dialog[open]')].pop() ?? document.body;
  host.append(el);
  setTimeout(() => el.remove(), 2200);
}
