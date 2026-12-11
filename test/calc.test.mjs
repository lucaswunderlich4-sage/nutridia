import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import {
  addDays, dayTotals, goalFor, gramsFromPercent, macrosKcal, newDay,
  parseNum, percentFromGrams, recipeSummary, scale, searchFoods,
} from '../app/js/calc.js';
import { extractText, toDraft } from '../app/js/label.js';

const taco = JSON.parse(fs.readFileSync(new URL('../app/data/taco.json', import.meta.url))).foods;

test('percentual vira gramas e volta para as mesmas calorias', () => {
  const grams = gramsFromPercent(2000, { c: 50, p: 20, f: 30 });
  assert.equal(grams.c, 250);
  assert.equal(grams.p, 100);
  assert.ok(Math.abs(grams.f - 66.667) < 0.01);
  assert.ok(Math.abs(macrosKcal(grams) - 2000) < 1e-9);
});

test('metas zeradas não geram NaN', () => {
  assert.deepEqual(percentFromGrams({ c: 0, p: 0, f: 0 }), { c: 0, p: 0, f: 0 });
});

test('entrada numérica aceita vírgula e rejeita lixo', () => {
  assert.equal(parseNum('12,5'), 12.5);
  assert.equal(parseNum(''), 0);
  assert.equal(parseNum('abc'), 0);
  assert.equal(parseNum('-3'), 0);
});

test('totais do dia respeitam a quantidade', () => {
  const day = newDay('2026-12-02');
  assert.deepEqual(day.meals.map((m) => m.name), ['Café da manhã', 'Almoço', 'Jantar']);
  day.meals[1].items.push({ grams: 150, per100: { kcal: 100, c: 20, p: 4, f: 1 } });
  assert.deepEqual(dayTotals(day), { kcal: 150, c: 30, p: 6, f: 1.5 });
});

test('meta nova não altera os dias anteriores', () => {
  const goals = [{ from: '2026-12-10', kcal: 1800 }, { from: '2026-12-01', kcal: 2000 }];
  assert.equal(goalFor(goals, '2026-12-05').kcal, 2000);
  assert.equal(goalFor(goals, '2026-12-10').kcal, 1800);
  assert.equal(goalFor(goals, '2026-11-01').kcal, 2000);
  assert.equal(goalFor([], '2026-12-05'), null);
});

test('busca ignora acentos e ordem das palavras', () => {
  assert.ok(searchFoods(taco, 'feijao cozido').some((f) => f.name === 'Feijão, carioca, cozido'));
  assert.ok(searchFoods(taco, 'cozido arroz')[0].name.startsWith('Arroz'));
  assert.equal(searchFoods(taco, 'xyzxyz').length, 0);
});

test('TACO completa e sem valores inválidos', () => {
  assert.equal(taco.length, 597);
  assert.equal(new Set(taco.map((f) => f.id)).size, 597);
  for (const food of taco) {
    for (const key of ['kcal', 'c', 'p', 'f']) {
      assert.ok(Number.isFinite(food[key]) && food[key] >= 0, `${food.name}: ${key}`);
    }
  }
});

test('datas atravessam mês e ano', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('rótulo lido vira rascunho com porção por unidade', () => {
  const draft = toDraft({ is_label: true, basis_amount: 100, kcal: 400, carbs_g: 60, protein_g: 10, fat_g: 13, portion_amount: 30, portion_name: 'biscoitos', portion_count: 3 });
  assert.equal(draft.portionGrams, 10);
  assert.deepEqual(draft.warnings, []);
});

test('rótulo com campo ilegível ou incoerente gera aviso', () => {
  assert.match(toDraft({ is_label: true, basis_amount: 30, kcal: 120, carbs_g: 3, fat_g: 2 }).warnings[0], /proteína/);
  assert.match(toDraft({ is_label: true, basis_amount: 100, kcal: 900, carbs_g: 10, protein_g: 10, fat_g: 1 }).warnings[0], /não batem/);
  assert.throws(() => toDraft({ is_label: false }), /tabela nutricional/);
});

test('texto da resposta é lido nos dois formatos da API', () => {
  const content = [{ type: 'text', text: '{"a":1}' }];
  assert.equal(extractText({ steps: [{ type: 'thought' }, { type: 'model_output', content }] }), '{"a":1}');
  assert.equal(extractText({ outputs: content }), '{"a":1}');
});

test('alimentos do usuário aparecem antes, mesmo casando no meio do nome', () => {
  const mine = { id: 'meu-1', name: 'Abóbora marca Palmora' };
  assert.equal(searchFoods([...taco, mine], 'pa')[0], mine);
});

test('receita usa o peso calculado quando o peso final está vazio', () => {
  const recipe = {
    finalWeight: 0,
    ingredients: [
      { grams: 200, per100: { kcal: 100, c: 20, p: 5, f: 1 } },
      { grams: 100, per100: { kcal: 400, c: 10, p: 30, f: 20 } },
    ],
  };
  const s = recipeSummary(recipe);
  assert.equal(s.projected, 300);
  assert.equal(s.weight, 300);
  assert.equal(s.usesFinal, false);
  assert.equal(s.totals.kcal, 600);
  assert.equal(s.per100.kcal, 200);
});

test('peso final informado muda as calorias por 100 g, não o total', () => {
  const ingredients = [{ grams: 300, per100: { kcal: 200, c: 30, p: 6, f: 3 } }];
  const s = recipeSummary({ ingredients, finalWeight: 200 }); // perdeu água no forno
  assert.equal(s.totals.kcal, 600);
  assert.equal(s.weight, 200);
  assert.equal(s.usesFinal, true);
  assert.equal(s.per100.kcal, 300);
  assert.equal(scale(s.per100, 100).kcal, 300);
  assert.equal(recipeSummary({ ingredients: [], finalWeight: 0 }).per100.kcal, 0);
});

test('kcal rápida entra no total do dia pelos macros', () => {
  const day = newDay('2026-12-11');
  const macros = { c: 50, p: 20, f: 10 };
  day.meals[2].items.push({ grams: 100, quick: true, per100: { kcal: macrosKcal(macros), ...macros } });
  assert.equal(dayTotals(day).kcal, 370);
  assert.equal(dayTotals(day).p, 20);
});
