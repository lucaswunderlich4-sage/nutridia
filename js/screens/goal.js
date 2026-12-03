import {
  DEFAULT_SPLIT, KCAL_PER_G, MIN_KCAL,
  goalFor, gramsFromPercent, macrosKcal, parseNum, percentFromGrams, toISO,
} from '../calc.js';
import { store } from '../store.js';
import { fmt, h, numberField, toast } from '../ui.js';

const MACROS = [['c', 'Carboidrato'], ['p', 'Proteína'], ['f', 'Gordura']];
const round1 = (n) => Math.round(n * 10) / 10;

export async function goalScreen() {
  const today = toISO(new Date());
  const [goals, weight] = await Promise.all([store.goals(), store.weight()]);
  const current = goalFor(goals, today);

  let mode = current?.mode ?? 'pct';
  const kcal = numberField('Meta diária (kcal)', current ? Math.round(current.kcal) : '', { placeholder: 'ex.: 2000' });
  const body = numberField('Seu peso em kg (opcional, para g/kg)', weight || '');
  const inputs = {};
  const details = {};
  const status = h('div', { class: 'preview', 'aria-live': 'polite' });
  const error = h('p', { class: 'error', role: 'alert' });
  const save = h('button', { class: 'btn', type: 'submit' }, 'Salvar meta');
  const rows = h('div', {});
  const toggle = h('div', { class: 'chips center' });

  const read = () => Object.fromEntries(MACROS.map(([key]) => [key, parseNum(inputs[key].value)]));

  /** Converte o que está na tela para o formato completo da meta. */
  const compute = () => {
    if (mode === 'pct') {
      const pct = read();
      const energy = parseNum(kcal.input.value);
      return { kcal: energy, pct, ...gramsFromPercent(energy, pct) };
    }
    const grams = read();
    return { kcal: macrosKcal(grams), pct: percentFromGrams(grams), ...grams };
  };

  const update = () => {
    const goal = compute();
    const perKg = parseNum(body.input.value);
    for (const [key] of MACROS) {
      const first = mode === 'pct' ? `${fmt(goal[key])} g` : `${fmt(goal.pct[key])}%`;
      const parts = [first, `${fmt(goal[key] * KCAL_PER_G[key])} kcal`];
      if (perKg) parts.push(`${fmt(goal[key] / perKg, 2)} g/kg`);
      details[key].textContent = parts.join(' · ');
    }
    const total = goal.pct.c + goal.pct.p + goal.pct.f;
    status.replaceChildren(
      h('strong', {}, `${fmt(goal.kcal)} kcal`),
      h('span', {}, mode === 'pct' ? `Total dos percentuais: ${fmt(total, 1)}%` : 'Calorias calculadas pelos gramas'),
    );
    let message = '';
    if (goal.kcal < MIN_KCAL) message = `A meta precisa ser de pelo menos ${MIN_KCAL} kcal.`;
    else if (mode === 'pct' && Math.abs(total - 100) > 0.5) message = 'Os percentuais precisam somar 100%.';
    error.textContent = message;
    save.disabled = Boolean(message);
  };

  const draw = (values) => {
    rows.replaceChildren(
      ...MACROS.map(([key, label]) => {
        const f = numberField(`${label} (${mode === 'pct' ? '%' : 'g'})`, values[key] ? round1(values[key]) : '');
        inputs[key] = f.input;
        f.input.addEventListener('input', update);
        details[key] = h('small', { class: 'muted' });
        return h('div', { class: 'macro-input' }, f.el, details[key]);
      }),
    );
    kcal.el.hidden = mode !== 'pct';
    toggle.replaceChildren(
      ...[['pct', 'Percentual (%)'], ['g', 'Gramas (g)']].map(([value, label]) =>
        h('button', { class: `chip${mode === value ? ' active' : ''}`, type: 'button', 'aria-pressed': String(mode === value), onclick: () => switchMode(value) }, label),
      ),
    );
    update();
  };

  const switchMode = (next) => {
    if (next === mode) return;
    const goal = compute();
    mode = next;
    if (next === 'pct' && goal.kcal) kcal.input.value = String(Math.round(goal.kcal));
    draw(next === 'pct' ? goal.pct : goal);
  };

  kcal.input.addEventListener('input', update);
  body.input.addEventListener('input', update);

  const form = h(
    'form',
    {
      onsubmit: async (event) => {
        event.preventDefault();
        if (save.disabled) return;
        await store.saveGoal({ from: today, mode, ...compute() });
        await store.saveWeight(parseNum(body.input.value));
        toast('Meta salva');
        location.hash = '#/';
      },
    },
    kcal.el,
    h('h3', {}, 'Macronutrientes'),
    toggle,
    rows,
    body.el,
    status,
    error,
    save,
    h('button', {
      class: 'link center-block', type: 'button',
      onclick: () => {
        if (!parseNum(kcal.input.value)) kcal.input.value = String(Math.round(compute().kcal) || 2000);
        mode = 'pct';
        draw(DEFAULT_SPLIT);
      },
    }, `Usar divisão padrão (${DEFAULT_SPLIT.c}/${DEFAULT_SPLIT.p}/${DEFAULT_SPLIT.f})`),
  );

  draw(current ? (mode === 'pct' ? current.pct : current) : DEFAULT_SPLIT);

  return [
    h('div', { class: 'title-row' }, h('h2', {}, 'Meta')),
    form,
    h('p', { class: 'muted small-text' }, 'A meta vale a partir de hoje. Os dias anteriores mantêm a meta que tinham.'),
  ];
}
