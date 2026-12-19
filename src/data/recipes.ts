import type { Rng } from '../lib/random';

/**
 * Pizzas the homepage hero can build. One is picked at random on each page
 * load, weighted toward the vegan pies since those are Harry's specialty.
 */

export const SAUCES = {
  tomato: {
    label: 'San Marzano tomato',
    caption: 'San Marzano tomatoes, crushed by hand with a pinch of sea salt.',
    color: '#a3261a',
    vegan: true,
  },
  'garlic-oil': {
    label: 'Garlic & olive oil',
    caption: 'A white pie: roasted garlic and good olive oil.',
    color: '#e9d39c',
    vegan: true,
  },
  pesto: {
    label: 'Basil pesto',
    caption: 'Basil pesto blended fresh, pine nuts and all.',
    color: '#4c7a26',
    vegan: true,
  },
} as const;

export const CHEESES = {
  'fior-di-latte': {
    label: 'Fior di latte',
    caption: 'Torn fresh fior di latte mozzarella.',
    color: '#faf6ec',
    vegan: false,
  },
  'cashew-mozz': {
    label: 'House cashew mozzarella',
    caption: 'House-made cashew mozzarella. It melts, it stretches, it is 100% plant-based.',
    color: '#f3e7cb',
    vegan: true,
  },
} as const;

export const TOPPINGS = {
  pepperoni: { label: 'Pepperoni', vegan: false },
  sausage: { label: 'Fennel sausage', vegan: false },
  mushroom: { label: 'Cremini mushrooms', vegan: true },
  'red-pepper': { label: 'Roasted red peppers', vegan: true },
  'yellow-pepper': { label: 'Sweet yellow peppers', vegan: true },
  'red-onion': { label: 'Red onion', vegan: true },
  olive: { label: 'Kalamata olives', vegan: true },
  'cherry-tomato': { label: 'Blistered cherry tomatoes', vegan: true },
  ricotta: { label: 'Whipped ricotta', vegan: false },
} as const;

export const FINISHES = {
  basil: { label: 'Fresh basil', vegan: true },
  'hot-honey': { label: 'Hot honey', vegan: false },
  'chili-flakes': { label: 'Chili flakes', vegan: true },
} as const;

export type SauceId = keyof typeof SAUCES;
export type CheeseId = keyof typeof CHEESES;
export type ToppingId = keyof typeof TOPPINGS;
export type FinishId = keyof typeof FINISHES;

export interface Recipe {
  id: string;
  name: string;
  tagline: string;
  sauce: SauceId;
  cheese: CheeseId;
  toppings: ToppingId[];
  /** Added after the bake, on the peel. */
  finish: FinishId[];
}

export const RECIPES: Recipe[] = [
  {
    id: 'vegan-margherita',
    name: 'Vegan Margherita',
    tagline: 'Tomato, cashew mozz, basil. The one that started it all.',
    sauce: 'tomato',
    cheese: 'cashew-mozz',
    toppings: [],
    finish: ['basil'],
  },
  {
    id: 'mushroom-pepper',
    name: 'Mushroom & Roasted Pepper',
    tagline: 'Earthy creminis, sweet peppers, red onion. Fully plant-based.',
    sauce: 'tomato',
    cheese: 'cashew-mozz',
    toppings: ['mushroom', 'red-pepper', 'yellow-pepper', 'red-onion'],
    finish: [],
  },
  {
    id: 'pesto-garden',
    name: 'Pesto Garden',
    tagline: 'Pesto base, cherry tomatoes, olives and onion. Vegan and bright.',
    sauce: 'pesto',
    cheese: 'cashew-mozz',
    toppings: ['cherry-tomato', 'olive', 'red-onion'],
    finish: ['basil'],
  },
  {
    id: 'pepperoni-sausage',
    name: 'Pepperoni & Sausage',
    tagline: 'The crowd-pleaser: cupped pepperoni and fennel sausage.',
    sauce: 'tomato',
    cheese: 'fior-di-latte',
    toppings: ['pepperoni', 'sausage'],
    finish: ['chili-flakes'],
  },
  {
    id: 'ricotta-hot-honey',
    name: 'Ricotta & Hot Honey',
    tagline: 'White pie, whipped ricotta, a drizzle of chili-spiked honey.',
    sauce: 'garlic-oil',
    cheese: 'fior-di-latte',
    toppings: ['ricotta'],
    finish: ['hot-honey', 'chili-flakes'],
  },
];

export function isVegan(recipe: Recipe): boolean {
  return (
    SAUCES[recipe.sauce].vegan &&
    CHEESES[recipe.cheese].vegan &&
    recipe.toppings.every((t) => TOPPINGS[t].vegan) &&
    recipe.finish.every((f) => FINISHES[f].vegan)
  );
}

export function recipeWeight(recipe: Recipe): number {
  return isVegan(recipe) ? 2 : 1;
}

export function findRecipe(id: string | null | undefined): Recipe | undefined {
  return id ? RECIPES.find((r) => r.id === id) : undefined;
}

/** Weighted random pick. Pass `excludeId` so "Shuffle" never repeats the current pie. */
export function pickRecipe(rng: Rng, excludeId?: string): Recipe {
  const pool = RECIPES.filter((r) => r.id !== excludeId);
  const total = pool.reduce((sum, r) => sum + recipeWeight(r), 0);
  let roll = rng() * total;
  for (const recipe of pool) {
    roll -= recipeWeight(recipe);
    if (roll < 0) return recipe;
  }
  return pool[pool.length - 1];
}

/** "Cremini mushrooms, roasted red peppers & red onion" */
export function toppingSentence(recipe: Recipe): string {
  const labels = recipe.toppings.map((t, i) => {
    const label: string = TOPPINGS[t].label;
    return i === 0 ? label : label.toLowerCase();
  });
  if (labels.length === 0) return 'Nothing else. When the dough is this good, you keep it simple.';
  if (labels.length === 1) return `${labels[0]}.`;
  return `${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}.`;
}
