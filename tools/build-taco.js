// Converte o JSON bruto da TACO para o formato compacto usado pelo app.
// Uso: node tools/build-taco.js <caminho/tabela_alimentos.json>
// Fonte do arquivo bruto: https://github.com/marcelosanto/tabela_taco (MIT)
const fs = require('fs');
const path = require('path');

const input = process.argv[2];
if (!input) {
  console.error('Uso: node tools/build-taco.js <tabela_alimentos.json>');
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(input, 'utf8'));
const round = (n) => Math.round(n * 10) / 10;

const foods = raw.map((item) => {
  let incomplete = false;
  // "Tr" é traço (praticamente zero). Outros textos significam dado ausente.
  const read = (key) => {
    const value = item[key];
    if (typeof value === 'number') return round(Math.max(0, value));
    if (value !== 'Tr') incomplete = true;
    return 0;
  };
  const food = {
    id: `taco-${item.id}`,
    name: item.description,
    group: item.category,
    kcal: read('energy_kcal'),
    c: read('carbohydrate_g'),
    p: read('protein_g'),
    f: read('lipid_g'),
  };
  if (incomplete) food.incomplete = true;
  return food;
});

const out = path.join(__dirname, '..', 'app', 'data', 'taco.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ source: 'TACO 4ª edição (NEPA/UNICAMP)', basis: '100 g', foods }));
console.log(`${foods.length} alimentos (${foods.filter((f) => f.incomplete).length} com dados incompletos) -> ${out}`);
