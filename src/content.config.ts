import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const pizzas = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/pizzas' }),
  schema: z.object({
    name: z.string(),
    description: z.string(),
    price: z.string(),
    vegan: z.boolean(),
    veganOption: z.string().optional(),
    featured: z.boolean().default(false),
    order: z.number(),
    /** Hero recipe id, if this pie can be built in the 3D scene. */
    recipe: z.string().optional(),
    /** Path under /public. Missing = show a "photo needed" placeholder. */
    image: z.string().optional(),
    /** True until Harry confirms name, description and price. */
    placeholder: z.boolean().default(true),
  }),
});

const story = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/story' }),
  schema: z.object({
    title: z.string(),
    intro: z.string(),
    placeholder: z.boolean().default(true),
  }),
});

export const collections = { pizzas, story };
