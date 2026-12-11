import { newDay, parseNum, recipeSummary, scale } from '../calc.js';
import { askQuantity, pickFood } from '../food-ui.js';
import { newId, store } from '../store.js';
import { confirmSheet, field, fmt, h, macroLine, numberField, sheet, toast } from '../ui.js';
import { addItem, getSelected, setSelected } from './diary.js';

const round1 = (n) => Math.round(n * 10) / 10;
const stat = (label, value) => h('div', { class: 'stat-row' }, h('span', {}, label), h('strong', {}, value));

/** Escolhe data, refeição e quantidade (em gramas) da receita. */
function addToMealSheet(recipe) {
  const summary = recipeSummary(recipe);
  sheet('Adicionar à refeição', (body, close) => {
    const date = field('Data', { type: 'date', value: getSelected() });
    const meal = h('select', { 'aria-label': 'Refeição' });
    const grams = numberField('Quantidade da receita (g)', '', { placeholder: 'ex.: 250' });
    const preview = h('div', { class: 'preview', 'aria-live': 'polite' });

    const update = () => {
      const n = scale(summary.per100, parseNum(grams.input.value));
      preview.replaceChildren(h('strong', {}, `${fmt(n.kcal)} kcal`), h('span', {}, macroLine(n)));
    };
    const loadMeals = async () => {
      if (!date.input.value) return;
      const day = (await store.getDay(date.input.value)) ?? newDay(date.input.value);
      const keep = meal.value;
      meal.replaceChildren(...day.meals.map((m) => h('option', { value: m.id }, m.name)));
      if (day.meals.some((m) => m.id === keep)) meal.value = keep;
    };
    date.input.addEventListener('change', loadMeals);
    grams.input.addEventListener('input', update);

    const chip = (label, amount) =>
      h('button', { class: 'chip', type: 'button', onclick: () => { grams.input.value = String(round1(amount)).replace('.', ','); update(); } }, label);

    body.append(
      h('p', { class: 'food-name' }, recipe.name),
      h(
        'form',
        {
          onsubmit: async (event) => {
            event.preventDefault();
            const amount = parseNum(grams.input.value);
            if (!date.input.value || !meal.value) return toast('Escolha a data e a refeição');
            if (!amount) return toast('Informe a quantidade');
            try {
              await addItem(date.input.value, meal.value, {
                id: newId(),
                foodId: recipe.id,
                name: recipe.name,
                grams: amount,
                portion: { name: 'receita', grams: round1(summary.weight) },
                per100: summary.per100,
              });
            } catch (error) {
              return toast(error.message);
            }
            setSelected(date.input.value);
            close();
            location.hash = '#/'; // fecha os painéis e mostra o diário
            setTimeout(() => toast('Receita adicionada ao diário'), 150);
          },
        },
        date.el,
        h('label', { class: 'field' }, h('span', {}, 'Refeição'), meal),
        grams.el,
        h(
          'div',
          { class: 'chips' },
          chip(`Receita toda (${fmt(summary.weight)} g)`, summary.weight),
          chip('1/2', summary.weight / 2),
          chip('1/4', summary.weight / 4),
        ),
        preview,
        h('button', { class: 'btn', type: 'submit' }, 'Adicionar ao diário'),
      ),
    );
    loadMeals();
    update();
  });
}

/** Editor da receita. Tudo é salvo na hora, então fechar não perde nada. */
function editRecipe(recipe, onClosed) {
  sheet(
    'Receita',
    (body, close) => {
      const save = () => store.saveRecipe(recipe);

      const name = field('Nome da receita', { type: 'text', maxlength: 80, value: recipe.name });
      name.input.addEventListener('input', () => {
        // Um nome vazio não é gravado: a receita mantém o último nome válido.
        if (name.input.value.trim()) {
          recipe.name = name.input.value.trim();
          save();
        }
      });

      const finalWeight = numberField('Peso final da receita pronta (g)', recipe.finalWeight || '', {
        placeholder: 'vazio = usa o peso calculado',
      });
      const ingredients = h('div', { class: 'list' });
      const stats = h('div', {});
      const addToMeal = h('button', { class: 'btn', type: 'button', onclick: () => addToMealSheet(recipe) }, 'Adicionar a uma refeição');

      const render = () => {
        const summary = recipeSummary(recipe);
        ingredients.replaceChildren(
          ...(recipe.ingredients.length
            ? recipe.ingredients.map((item) =>
                h(
                  'button',
                  {
                    class: 'row', type: 'button',
                    onclick: () =>
                      askQuantity({
                        title: 'Editar ingrediente',
                        name: item.name,
                        per100: item.per100,
                        portion: item.portion,
                        grams: item.grams,
                        removeLabel: 'Remover da receita',
                        onSave: async (grams) => { item.grams = grams; await save(); render(); },
                        onRemove: async () => { recipe.ingredients = recipe.ingredients.filter((i) => i.id !== item.id); await save(); render(); },
                      }),
                  },
                  h('span', { class: 'row-main' }, h('span', {}, item.name), h('small', {}, `${fmt(item.grams, 1)} g`)),
                  h('span', { class: 'row-side' }, h('strong', {}, fmt((item.per100.kcal * item.grams) / 100)), h('small', {}, 'kcal')),
                ),
              )
            : [h('p', { class: 'muted' }, 'Nenhum ingrediente ainda.')]),
        );
        stats.replaceChildren(
          stat('Peso calculado (soma dos ingredientes)', `${fmt(summary.projected, 1)} g`),
          stat('Peso usado nos cálculos', `${fmt(summary.weight, 1)} g (${summary.usesFinal ? 'informado' : 'calculado'})`),
          stat('Receita toda', `${fmt(summary.totals.kcal)} kcal`),
          h('p', { class: 'hint' }, macroLine(summary.totals)),
          stat('A cada 100 g', `${fmt(summary.per100.kcal)} kcal`),
          h('p', { class: 'hint' }, macroLine(summary.per100)),
        );
        addToMeal.disabled = summary.weight <= 0;
      };

      finalWeight.input.addEventListener('input', () => {
        recipe.finalWeight = parseNum(finalWeight.input.value);
        save();
        render();
      });

      body.append(
        name.el,
        h('h3', { class: 'section-title' }, 'Ingredientes'),
        ingredients,
        h(
          'button',
          {
            class: 'btn ghost', type: 'button',
            onclick: () =>
              pickFood(
                `Ingrediente de ${recipe.name}`,
                async (food, grams) => {
                  recipe.ingredients.push({
                    id: newId(), foodId: food.id, name: food.name, grams, portion: food.portion,
                    per100: { kcal: food.kcal, c: food.c, p: food.p, f: food.f },
                  });
                  await save();
                  render();
                },
                null,
                { quick: false, recipes: false, added: 'Ingrediente adicionado' },
              ),
          },
          '+ Adicionar ingrediente',
        ),
        h('h3', { class: 'section-title' }, 'Peso e calorias'),
        finalWeight.el,
        h('p', { class: 'hint' }, 'Pese a receita pronta e informe aqui para um cálculo mais preciso. Se deixar vazio, uso a soma dos ingredientes.'),
        stats,
        addToMeal,
        h(
          'button',
          {
            class: 'btn ghost danger-text', type: 'button',
            onclick: async () => {
              if (!(await confirmSheet('Excluir receita', `Excluir "${recipe.name}"? O que já foi lançado no diário é mantido.`, 'Excluir'))) return;
              await store.deleteRecipe(recipe.id);
              close();
            },
          },
          'Excluir receita',
        ),
        h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Concluir'),
      );
      render();
    },
    onClosed,
  );
}

function newRecipeSheet(refresh) {
  sheet('Nova receita', (body, close) => {
    const name = field('Nome da receita', { type: 'text', maxlength: 80, placeholder: 'ex.: Bolo de banana' });
    body.append(
      h(
        'form',
        {
          onsubmit: async (event) => {
            event.preventDefault();
            const title = name.input.value.trim();
            if (!title) return toast('Informe o nome da receita');
            const recipe = { id: `rec-${newId()}`, name: title, ingredients: [], finalWeight: 0 };
            await store.saveRecipe(recipe);
            close();
            refresh();
            editRecipe(recipe, refresh);
          },
        },
        name.el,
        h('button', { class: 'btn', type: 'submit' }, 'Criar e adicionar ingredientes'),
      ),
    );
  });
}

export async function recipesScreen(refresh) {
  const recipes = await store.recipes();
  return [
    h('div', { class: 'title-row' }, h('h2', {}, 'Receitas')),
    h('button', { class: 'btn', type: 'button', onclick: () => newRecipeSheet(refresh) }, '+ Adicionar receita'),
    recipes.length
      ? h(
          'div',
          { class: 'list' },
          recipes.map((recipe) => {
            const summary = recipeSummary(recipe);
            return h(
              'button',
              { class: 'row', type: 'button', onclick: () => editRecipe(recipe, refresh) },
              h(
                'span',
                { class: 'row-main' },
                h('span', {}, recipe.name),
                h('small', {}, `${recipe.ingredients.length} ingrediente(s) · ${fmt(summary.weight)} g`),
              ),
              h('span', { class: 'row-side' }, h('strong', {}, fmt(summary.totals.kcal)), h('small', {}, 'kcal no total')),
            );
          }),
        )
      : h('p', { class: 'muted' }, 'Você ainda não criou receitas. Uma receita soma os ingredientes e calcula as calorias por 100 g.'),
  ];
}
