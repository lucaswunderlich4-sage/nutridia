// Única camada que conhece onde os dados ficam (IndexedDB, no próprio aparelho).
// Para sincronizar na nuvem no futuro, basta trocar este arquivo.

const DB_NAME = 'nutridia';
const DB_VERSION = 2;
const STORES = { foods: 'id', days: 'date', settings: 'key', recipes: 'id' };

let dbPromise;
let tacoPromise;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      for (const [name, keyPath] of Object.entries(STORES)) {
        if (!request.result.objectStoreNames.contains(name)) {
          request.result.createObjectStore(name, { keyPath });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function run(storeName, mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = action(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

const get = (store, key) => run(store, 'readonly', (s) => s.get(key));
const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
const put = (store, value) => run(store, 'readwrite', (s) => s.put(value));
const remove = (store, key) => run(store, 'readwrite', (s) => s.delete(key));

async function getSetting(key, fallback) {
  return (await get('settings', key))?.value ?? fallback;
}
const setSetting = (key, value) => put('settings', { key, value });

export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadTaco() {
  tacoPromise ??= fetch('data/taco.json')
    .then((res) => {
      if (!res.ok) throw new Error(`Falha ao carregar a TACO (${res.status})`);
      return res.json();
    })
    .then((data) => data.foods)
    .catch((error) => {
      tacoPromise = undefined;
      throw error;
    });
  return tacoPromise;
}

export const store = {
  async allFoods() {
    const [custom, taco] = await Promise.all([getAll('foods'), loadTaco()]);
    return [...custom, ...taco];
  },
  customFoods: () => getAll('foods'),
  saveFood: (food) => put('foods', food),
  deleteFood: (id) => remove('foods', id),

  recipes: async () => (await getAll('recipes')).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  saveRecipe: (recipe) => put('recipes', recipe),
  deleteRecipe: (id) => remove('recipes', id),

  getDay: (date) => get('days', date),
  saveDay: (day) => put('days', day),

  goals: () => getSetting('goals', []),
  async saveGoal(goal) {
    const goals = (await this.goals()).filter((g) => g.from !== goal.from);
    await setSetting('goals', [...goals, goal]);
  },
  weight: () => getSetting('weight', 0),
  saveWeight: (kg) => setSetting('weight', kg),

  recents: () => getSetting('recents', []),
  async addRecent(foodId, grams) {
    const others = (await this.recents()).filter((r) => r.foodId !== foodId);
    await setSetting('recents', [{ foodId, grams }, ...others].slice(0, 30));
  },

  async exportAll() {
    const [foods, days, settings, recipes] = await Promise.all([getAll('foods'), getAll('days'), getAll('settings'), getAll('recipes')]);
    return { app: 'nutridia', version: DB_VERSION, exportedAt: new Date().toISOString(), foods, days, settings, recipes };
  },

  /** Substitui todos os dados. A transação única garante tudo ou nada. */
  async importAll(backup) {
    // Backups feitos antes das receitas não têm essa lista.
    const rows = (name) => backup?.[name] ?? (name === 'recipes' ? [] : null);
    const valid =
      backup?.app === 'nutridia' &&
      Object.entries(STORES).every(
        ([name, key]) => Array.isArray(rows(name)) && rows(name).every((row) => typeof row?.[key] === 'string'),
      ) &&
      rows('days').every((d) => Array.isArray(d.meals) && d.meals.every((m) => Array.isArray(m.items))) &&
      rows('recipes').every((r) => Array.isArray(r.ingredients));
    if (!valid) throw new Error('Este arquivo não é um backup válido do app.');

    const db = await open();
    await new Promise((resolve, reject) => {
      const names = Object.keys(STORES);
      const tx = db.transaction(names, 'readwrite');
      for (const name of names) {
        const target = tx.objectStore(name);
        target.clear();
        for (const row of rows(name)) target.put(row);
      }
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },
};
