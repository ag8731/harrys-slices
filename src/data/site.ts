import { url } from '../lib/url';

/**
 * Everything business-specific lives here so it can be swapped in one place
 * once Harry confirms the real details. Items marked PLACEHOLDER are listed
 * in CONTENT-NEEDED.md.
 */
export const site = {
  name: "Harry's Slices",
  tagline: 'Wood-fired pizza. Plant-based favorites. Made right in front of you.',
  description:
    "Harry's Slices makes wood-fired pizza (with a soft spot for vegan pies) for weekly pickup and brings a live pizza oven to your party.",
  /** Shows a "preview" ribbon so nobody mistakes placeholder prices for real ones. */
  preview: true,
  // PLACEHOLDER: domain and inbox not set up yet
  email: 'hello@harrysslices.com',
  // PLACEHOLDER
  phone: '',
  // PLACEHOLDER
  serviceArea: 'the greater [Your City] area',
  // PLACEHOLDER
  pickupLocation: '[Pickup spot TBD]',
  // PLACEHOLDER: weekly pickup windows
  pickupWindows: ['Friday 5–8 pm', 'Saturday 5–8 pm'],
  /** Square Online ordering page. Leave empty until it exists. */
  orderUrl: '',
  social: {
    // PLACEHOLDER
    instagram: 'https://instagram.com/',
  },
  nav: [
    { href: url('/menu'), label: 'Menu' },
    { href: url('/parties'), label: 'Pizza Parties' },
    { href: url('/story'), label: 'Our Story' },
    { href: url('/contact'), label: 'Contact' },
  ],
} as const;

export type Site = typeof site;
