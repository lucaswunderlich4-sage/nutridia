import { toISO } from '../calc.js';
import { apiKey, testKey } from '../label.js';
import { store } from '../store.js';
import { confirmSheet, field, h, toast } from '../ui.js';

async function exportBackup() {
  const data = await store.exportAll();
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const link = h('a', { href: url, download: `nutridia-backup-${toISO(new Date())}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function keyStatus(key) {
  const result = h('p', { class: 'key-result', role: 'status' });
  const button = h(
    'button',
    {
      class: 'btn ghost', type: 'button',
      onclick: async () => {
        button.disabled = true;
        result.className = 'key-result muted';
        result.textContent = 'Testando…';
        try {
          await testKey();
          result.className = 'key-result ok';
          result.textContent = '✓ O Google aceitou a chave.';
        } catch (error) {
          result.className = 'key-result error';
          result.textContent = error.message;
        }
        button.disabled = false;
      },
    },
    'Testar chave',
  );
  return h(
    'div',
    { class: 'key-status' },
    h('strong', {}, '✓ Chave salva neste aparelho'),
    h('small', {}, `Termina em …${key.slice(-4)}`),
    button,
    result,
  );
}

function photoCard(refresh) {
  const saved = apiKey.get();
  const key = field(saved ? 'Trocar a chave (cole a nova)' : 'Sua chave da API Gemini', {
    type: 'password', spellcheck: 'false', autocapitalize: 'off',
  });
  return h(
    'section',
    { class: 'card' },
    h('h3', {}, 'Leitura de rótulo por foto'),
    h('p', { class: 'muted' }, 'Crie uma chave gratuita no Google AI Studio (sem ativar cobrança) e cole abaixo. Não compartilhe a chave. No plano gratuito, o Google pode usar as fotos enviadas para melhorar os produtos: fotografe só o rótulo.'),
    h('a', { class: 'link', href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'Abrir o Google AI Studio'),
    saved && keyStatus(saved),
    h(
      'form',
      {
        onsubmit: (event) => {
          event.preventDefault();
          const value = key.input.value.trim();
          if (!value) return toast('Cole a chave primeiro');
          apiKey.set(value);
          toast('Chave salva');
          refresh();
        },
      },
      key.el,
      h('button', { class: 'btn', type: 'submit' }, 'Salvar chave'),
    ),
    saved && h('button', { class: 'btn ghost danger-text', type: 'button', onclick: () => { apiKey.clear(); toast('Chave removida'); refresh(); } }, 'Remover chave'),
  );
}

export async function settingsScreen(refresh) {
  const file = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async (event) => {
      const chosen = event.target.files[0];
      event.target.value = '';
      if (!chosen) return;
      const ok = await confirmSheet('Restaurar backup', 'Os dados atuais deste aparelho serão substituídos pelos do arquivo.', 'Substituir meus dados');
      if (!ok) return;
      try {
        await store.importAll(JSON.parse(await chosen.text()));
        toast('Backup restaurado');
        refresh();
      } catch (error) {
        toast(error instanceof SyntaxError ? 'Arquivo inválido' : error.message);
      }
    },
  });

  return [
    h('div', { class: 'title-row' }, h('h2', {}, 'Ajustes')),
    photoCard(refresh),
    h(
      'section',
      { class: 'card' },
      h('h3', {}, 'Backup'),
      h('p', { class: 'muted' }, 'Seus dados ficam só neste aparelho. Salve um backup de vez em quando: limpar os dados do navegador ou trocar de celular apaga tudo.'),
      h('button', { class: 'btn', type: 'button', onclick: exportBackup }, 'Salvar backup'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => file.click() }, 'Restaurar backup'),
      file,
    ),
    h(
      'section',
      { class: 'card' },
      h('h3', {}, 'Fonte dos alimentos'),
      h('p', { class: 'muted' }, 'Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição, NEPA/UNICAMP. 597 alimentos, valores por 100 g. Arquivo convertido a partir do projeto aberto marcelosanto/tabela_taco (MIT).'),
    ),
  ];
}
