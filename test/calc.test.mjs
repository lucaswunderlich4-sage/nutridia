import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import {
  addDays, dayTotals, goalFor, gramsFromPercent, macrosKcal, newDay,
  parseNum, percentFromGrams, searchFoods,
} from '../app/js/calc.js';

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
