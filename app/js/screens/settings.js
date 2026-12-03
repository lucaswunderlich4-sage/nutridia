import { toISO } from '../calc.js';
import { store } from '../store.js';
import { confirmSheet, h, toast } from '../ui.js';

async function exportBackup() {
  const data = await store.exportAll();
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const link = h('a', { href: url, download: `nutridia-backup-${toISO(new Date())}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
