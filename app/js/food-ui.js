// Telas em painel ligadas a alimentos: cadastro, quantidade e escolha para uma refeição.
import { macrosKcal, parseNum, scale, searchFoods } from './calc.js';
import { apiKey, readLabel } from './label.js';
import { newId, store } from './store.js';
import { confirmSheet, field, fmt, h, macroLine, numberField, sheet, toast } from './ui.js';

export function foodRow(food, onclick) {
  const isCustom = !food.id.startsWith('taco-');
  return h(
    'button',
    { class: 'row', type: 'button', onclick },
    h(
      'span',
      { class: 'row-main' },
      h('span', {}, food.name, isCustom && h('span', { class: 'tag' }, 'meu')),
      h('small', {}, `${macroLine(food)}${food.incomplete ? ' · dados incompletos' : ''}`),
    ),
    h('span', { class: 'row-side' }, h('strong', {}, fmt(food.kcal)), h('small', {}, 'kcal/100 g')),
  );
}

/** Foto da tabela nutricional -> formulário preenchido para o usuário conferir. */
export function scanLabel(onSaved) {
  const aborter = new AbortController();
  sheet(
    'Ler tabela nutricional',
    (body, close) => {
      if (!apiKey.get()) {
        body.append(
          h('p', {}, 'Para ler fotos, cadastre antes sua chave gratuita do Google em Ajustes.'),
          h('a', { class: 'btn', href: '#/ajustes', onclick: close }, 'Ir para Ajustes'),
        );
        return;
      }
      const status = h('p', { class: 'error', role: 'status' });
      const buttons = h('div', {});
      const onchange = async (event) => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        buttons.hidden = true;
        status.className = 'muted';
        status.textContent = 'Lendo o rótulo…';
        try {
          const draft = await readLabel(file, aborter.signal);
          if (aborter.signal.aborted) return;
          close();
          editFood(null, onSaved, draft);
        } catch (error) {
          buttons.hidden = false;
          status.className = 'error';
          status.textContent = error.message;
        }
      };
      const picker = (label, style, extra) => {
        const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange, ...extra });
        return [h('button', { class: style, type: 'button', onclick: () => input.click() }, label), input];
      };
      buttons.append(...picker('Tirar foto', 'btn', { capture: 'environment' }), ...picker('Escolher da galeria', 'btn ghost'));
      body.append(
        h('p', { class: 'muted' }, 'Enquadre só a tabela, de perto, sem reflexo. A foto é enviada ao Google para leitura.'),
        buttons,
        status,
      );
    },
    () => aborter.abort(),
  );
}

/** Cadastro/edição. Com um alimento da TACO, cria uma cópia editável. */
export function editFood(food, onSaved, draft) {
  const isCustom = food && !food.id.startsWith('taco-');
  sheet(isCustom ? 'Editar alimento' : 'Novo alimento', (body, close) => {
    // Valores vindos do alimento (por 100 g) ou do rótulo lido.
    const round = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : '');
    const initial = draft ?? {
      name: food?.name ?? '', per: 100, kcal: round(food?.kcal), c: round(food?.c), p: round(food?.p), f: round(food?.f),
      portionName: food?.portion?.name ?? '', portionGrams: round(food?.portion?.grams),
    };
    const name = field('Nome do alimento', { type: 'text', maxlength: 100, value: initial.name });
    const per = numberField('Os valores abaixo são para quantos gramas (ou ml)?', initial.per);
    const kcal = numberField('Calorias (kcal)', initial.kcal, { placeholder: 'calcula pelos macros' });
    const c = numberField('Carboidrato (g)', initial.c);
    const p = numberField('Proteína (g)', initial.p);
    const f = numberField('Gordura (g)', initial.f);
    const portionName = field('Porção usual (opcional)', {
      type: 'text', maxlength: 40, placeholder: 'ex.: unidade, fatia, scoop', value: initial.portionName,
    });
    const portionGrams = numberField('Gramas da porção', initial.portionGrams);
    const error = h('p', { class: 'error', role: 'alert' });

    const form = h(
      'form',
      {
        onsubmit: async (event) => {
          event.preventDefault();
          const amount = parseNum(per.input.value);
          const macros = { c: parseNum(c.input.value), p: parseNum(p.input.value), f: parseNum(f.input.value) };
          const energy = kcal.input.value.trim() ? parseNum(kcal.input.value) : macrosKcal(macros);
          if (!name.input.value.trim()) return (error.textContent = 'Informe o nome do alimento.');
          if (!amount) return (error.textContent = 'Informe a quantidade de referência em gramas.');
          if (macros.c + macros.p + macros.f > amount * 1.01) {
            return (error.textContent = 'A soma dos macros é maior que a quantidade de referência.');
          }
          const k = 100 / amount;
          const saved = {
            id: isCustom ? food.id : `meu-${newId()}`,
            name: name.input.value.trim(),
            group: 'Meus alimentos',
            kcal: energy * k,
            c: macros.c * k,
            p: macros.p * k,
            f: macros.f * k,
          };
          const grams = parseNum(portionGrams.input.value);
          if (grams) saved.portion = { name: portionName.input.value.trim() || 'porção', grams };
          await store.saveFood(saved);
          close();
          onSaved?.(saved);
          toast('Alimento salvo');
        },
      },
      name.el,
      per.el,
      kcal.el,
      h('div', { class: 'grid-3' }, c.el, p.el, f.el),
      h('div', { class: 'grid-2' }, portionName.el, portionGrams.el),
      error,
      h('button', { class: 'btn', type: 'submit' }, 'Salvar alimento'),
      isCustom &&
        h(
          'button',
          {
            class: 'btn ghost danger-text',
            type: 'button',
            onclick: async () => {
              const ok = await confirmSheet('Excluir alimento', `Excluir "${food.name}"? O que já foi lançado no diário é mantido.`, 'Excluir');
              if (!ok) return;
              await store.deleteFood(food.id);
              close();
              onSaved?.(null);
            },
          },
          'Excluir alimento',
        ),
    );
    if (draft) {
      body.append(
        h('p', { class: 'muted' }, 'Confira os valores com o rótulo antes de salvar.'),
        ...draft.warnings.map((warning) => h('p', { class: 'error', role: 'alert' }, warning)),
      );
    }
    body.append(form);
  });
}

/** Pergunta a quantidade, mostrando o resultado ao vivo. */
export function askQuantity({ name, per100, portion, grams, title, onSave, onRemove }) {
  sheet(title, (body, close) => {
    const input = numberField('Quantidade em gramas (ou ml)', Math.round((grams || portion?.grams || 100) * 10) / 10);
    const preview = h('div', { class: 'preview', 'aria-live': 'polite' });
    const update = () => {
      const n = scale(per100, parseNum(input.input.value));
      preview.replaceChildren(h('strong', {}, `${fmt(n.kcal)} kcal`), h('span', {}, macroLine(n)));
    };
    input.input.addEventListener('input', update);

    const portions =
      portion &&
      h(
        'div',
        { class: 'chips' },
        [0.5, 1, 2, 3].map((qty) =>
          h(
            'button',
            { class: 'chip', type: 'button', onclick: () => { input.input.value = String(qty * portion.grams).replace('.', ','); update(); } },
            `${fmt(qty, 1)} × ${portion.name}`,
          ),
        ),
      );

    body.append(
      h('p', { class: 'food-name' }, name),
      h(
        'form',
        {
          onsubmit: async (event) => {
            event.preventDefault();
            const value = parseNum(input.input.value);
            if (!value) return toast('Informe a quantidade');
            await onSave(value);
            close();
          },
        },
        input.el,
        portions,
        preview,
        h('button', { class: 'btn', type: 'submit' }, 'Salvar'),
        onRemove &&
          h('button', { class: 'btn ghost danger-text', type: 'button', onclick: async () => { await onRemove(); close(); } }, 'Remover da refeição'),
      ),
    );
    update();
  });
}

/** Busca para adicionar vários alimentos seguidos em uma refeição. */
export function pickFood(mealName, onAdd, onClose) {
  const dialog = sheet(
    `Adicionar em ${mealName}`,
    (body, close) => {
      let onlyMine = false;
      let renderId = 0;
      const search = h('input', { type: 'search', class: 'search', placeholder: 'Buscar alimento (ex.: arroz cozido)', 'aria-label': 'Buscar alimento' });
      const message = h('p', { class: 'list-title', role: 'status' });
      const list = h('div', { class: 'list' });

      // Se o alimento já foi usado, a quantidade da última vez vem preenchida.
      const choose = async (food) =>
        askQuantity({
          title: 'Quantidade',
          name: food.name,
          per100: food,
          portion: food.portion,
          grams: (await store.recents()).find((r) => r.foodId === food.id)?.grams,
          onSave: async (value) => {
            await onAdd(food, value);
            await store.addRecent(food.id, value);
            toast('Adicionado à refeição');
          },
        });

      /** A lista só aparece depois de digitar ou ao abrir "Meus alimentos". */
      const render = async () => {
        const id = ++renderId;
        const query = search.value.trim();
        if (!query && !onlyMine) {
          message.textContent = 'Digite o nome do alimento para buscar.';
          list.replaceChildren();
          return;
        }
        try {
          const foods = onlyMine ? await store.customFoods() : await store.allFoods();
          if (id !== renderId) return; // a busca mudou enquanto os dados carregavam
          const found = searchFoods(foods, query);
          if (found.length) message.textContent = '';
          else if (onlyMine && !query) message.textContent = 'Você ainda não cadastrou alimentos.';
          else message.textContent = onlyMine ? 'Nada encontrado nos seus alimentos.' : 'Nada encontrado. Cadastre como novo alimento.';
          list.replaceChildren(...found.map((food) => foodRow(food, () => choose(food))));
        } catch (error) {
          message.textContent = error.message;
        }
      };

      const created = (food) => {
        render();
        choose(food);
      };
      const mine = h(
        'button',
        {
          class: 'chip', type: 'button', 'aria-pressed': 'false',
          onclick: () => {
            onlyMine = !onlyMine;
            mine.classList.toggle('active', onlyMine);
            mine.setAttribute('aria-pressed', String(onlyMine));
            render();
          },
        },
        'Meus alimentos',
      );

      search.addEventListener('input', render);
      body.append(
        search,
        h(
          'div',
          { class: 'picker-actions' },
          mine,
          h('button', { class: 'chip', type: 'button', onclick: () => editFood(null, created) }, '+ Novo'),
          h('button', { class: 'chip', type: 'button', onclick: () => scanLabel(created) }, 'Foto do rótulo'),
        ),
        message,
        list,
        h('button', { class: 'btn sticky done', type: 'button', onclick: close }, 'Concluir'),
      );
      render();
    },
    onClose,
  );
  // Altura fixa: a tela não pula enquanto a lista aparece e some.
  dialog.classList.add('tall');
}
