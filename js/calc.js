// Regras de cálculo, sem dependência de tela ou banco (testáveis com Node).

export const KCAL_PER_G = { c: 4, p: 4, f: 9 };
export const MIN_KCAL = 500;
export const DEFAULT_SPLIT = { c: 50, p: 20, f: 30 };
export const DEFAULT_MEALS = [
  { id: 'cafe', name: 'Café da manhã' },
  { id: 'almoco', name: 'Almoço' },
  { id: 'jantar', name: 'Jantar' },
];

const ZERO = () => ({ kcal: 0, c: 0, p: 0, f: 0 });

/** Aceita vírgula decimal. Vazio ou inválido vira 0. */
export function parseNum(text) {
  const n = Number(String(text ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function macrosKcal({ c, p, f }) {
  return c * KCAL_PER_G.c + p * KCAL_PER_G.p + f * KCAL_PER_G.f;
}

export function gramsFromPercent(kcal, pct) {
  return {
    c: (kcal * pct.c) / 100 / KCAL_PER_G.c,
    p: (kcal * pct.p) / 100 / KCAL_PER_G.p,
    f: (kcal * pct.f) / 100 / KCAL_PER_G.f,
  };
}

export function percentFromGrams(grams) {
  const total = macrosKcal(grams);
  if (!total) return { c: 0, p: 0, f: 0 };
  return {
    c: ((grams.c * KCAL_PER_G.c) / total) * 100,
    p: ((grams.p * KCAL_PER_G.p) / total) * 100,
    f: ((grams.f * KCAL_PER_G.f) / total) * 100,
  };
}

export function scale(per100, grams) {
  const k = grams / 100;
  return { kcal: per100.kcal * k, c: per100.c * k, p: per100.p * k, f: per100.f * k };
}

export function sumItems(items) {
  return items.reduce((total, item) => {
    const n = scale(item.per100, item.grams);
    total.kcal += n.kcal;
    total.c += n.c;
    total.p += n.p;
    total.f += n.f;
    return total;
  }, ZERO());
}

export function dayTotals(day) {
  return sumItems(day.meals.flatMap((meal) => meal.items));
}

export function newDay(date) {
  return { date, meals: DEFAULT_MEALS.map((m) => ({ ...m, items: [] })) };
}

/**
 * Cada meta vale a partir da data em que foi salva, para não reescrever o passado.
 * Dias anteriores à primeira meta usam a primeira.
 */
export function goalFor(goals, date) {
  if (!goals.length) return null;
  const sorted = [...goals].sort((a, b) => a.from.localeCompare(b.from));
  return sorted.filter((g) => g.from <= date).pop() ?? sorted[0];
}

export function normalize(text) {
  return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Todas as palavras precisam aparecer; os alimentos do usuário vêm primeiro, depois os que começam com o termo. */
export function searchFoods(foods, query, limit = 60) {
  const words = normalize(query).split(/[\s,]+/).filter(Boolean);
  const mine = (food) => (food.id.startsWith('taco-') ? 1 : 0);
  const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
  if (!words.length) return [...foods].sort((a, b) => mine(a) - mine(b) || byName(a, b)).slice(0, limit);
  const rank = (name) => (name.startsWith(words[0]) ? 0 : 1);
  return foods
    .map((food) => ({ food, name: normalize(food.name) }))
    .filter(({ name }) => words.every((w) => name.includes(w)))
    .sort((a, b) => mine(a.food) - mine(b.food) || rank(a.name) - rank(b.name) || byName(a.food, b.food))
    .slice(0, limit)
    .map(({ food }) => food);
}

/** Data local no formato AAAA-MM-DD (toISOString usaria UTC e erraria à noite). */
export function toISO(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, days) {
  const date = fromISO(iso);
  date.setDate(date.getDate() + days);
  return toISO(date);
}

export const QUICK_NAME = 'Kcal rápida';

/**
 * Receita: soma dos ingredientes e valores por 100 g.
 * Se o usuário informou o peso final da receita pronta, ele vale mais que a soma dos ingredientes.
 */
export function recipeSummary(recipe) {
  const totals = sumItems(recipe.ingredients);
  const projected = recipe.ingredients.reduce((sum, item) => sum + item.grams, 0);
  const usesFinal = recipe.finalWeight > 0;
  const weight = usesFinal ? recipe.finalWeight : projected;
  const k = weight ? 100 / weight : 0;
  return {
    totals,
    projected,
    weight,
    usesFinal,
    per100: { kcal: totals.kcal * k, c: totals.c * k, p: totals.p * k, f: totals.f * k },
  };
}
