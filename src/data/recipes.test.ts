import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../lib/random';
import { RECIPES, findRecipe, isVegan, pickRecipe, toppingSentence } from './recipes';

describe('recipes', () => {
  it('have unique ids', () => {
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
  });

  it('includes both of the topping styles from the brief', () => {
    expect(RECIPES.some((r) => r.toppings.includes('pepperoni') && r.toppings.includes('sausage'))).toBe(true);
    expect(RECIPES.some((r) => r.toppings.includes('ricotta') && r.finish.includes('hot-honey'))).toBe(true);
  });

  it('flags vegan pies from their ingredients', () => {
    expect(isVegan(findRecipe('vegan-margherita')!)).toBe(true);
    expect(isVegan(findRecipe('pepperoni-sausage')!)).toBe(false);
    expect(isVegan(findRecipe('ricotta-hot-honey')!)).toBe(false);
  });
});

describe('pickRecipe', () => {
  it('favors vegan pies', () => {
    const rng = mulberry32(123);
    let vegan = 0;
    const runs = 4000;
    for (let i = 0; i < runs; i++) if (isVegan(pickRecipe(rng))) vegan++;
    // 3 vegan pies at weight 2, 2 others at weight 1 -> 6/8 = 75%
    expect(vegan / runs).toBeGreaterThan(0.7);
    expect(vegan / runs).toBeLessThan(0.8);
  });

  it('can reach every recipe', () => {
    const rng = mulberry32(5);
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) seen.add(pickRecipe(rng).id);
    expect(seen.size).toBe(RECIPES.length);
  });

  it('never returns the excluded recipe', () => {
    const rng = mulberry32(8);
    for (let i = 0; i < 300; i++) expect(pickRecipe(rng, 'vegan-margherita').id).not.toBe('vegan-margherita');
  });
});

describe('toppingSentence', () => {
  it('joins labels naturally', () => {
    expect(toppingSentence(findRecipe('pepperoni-sausage')!)).toBe('Pepperoni & fennel sausage.');
    expect(toppingSentence(findRecipe('ricotta-hot-honey')!)).toBe('Whipped ricotta.');
  });
});
