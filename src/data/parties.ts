// PLACEHOLDER: all packages and prices need Harry's real numbers.

export const PACKAGES = [
  {
    name: 'Backyard',
    guests: 'up to 20 guests',
    price: 'from $450',
    hours: '2 hours of pizza',
    features: ['3 pizza styles (vegan options included)', 'Oven, setup & cleanup', 'Paper plates & napkins'],
    highlight: false,
  },
  {
    name: 'Party',
    guests: '20–40 guests',
    price: 'from $800',
    hours: '2.5 hours of pizza',
    features: ['5 pizza styles + a build-your-own bar', 'Kids (and adults) can stretch their own', 'Oven, setup & cleanup'],
    highlight: true,
  },
  {
    name: 'Big Night',
    guests: '40+ guests',
    price: 'custom quote',
    hours: '3+ hours of pizza',
    features: ['Full custom menu', 'Salads & dessert pizza add-ons', 'Weddings, office parties, fundraisers'],
    highlight: false,
  },
] as const;

export const STEPS = [
  { title: 'Request a date', body: 'Tell us when, where and roughly how many hungry people.' },
  { title: 'Get a quote', body: 'Harry replies within a day or two with a menu and a price.' },
  { title: 'Lock it in', body: 'A deposit holds your date. The rest is due on the day.' },
  { title: 'Eat pizza', body: 'The oven arrives, gets roaring hot, and the pies start flying.' },
] as const;

export const FAQ = [
  {
    q: 'How much space does the oven need?',
    a: 'About a parking space worth of flat ground, outdoors, away from anything flammable. A driveway or patio is perfect.',
  },
  { q: 'Can you handle allergies?', a: 'Vegan is our specialty, and gluten-free crusts are available on request. Tell us about allergies when you book.' },
  { q: 'How far do you travel?', a: 'PLACEHOLDER: anywhere in the service area for free, with a small travel fee beyond that.' },
  { q: 'What if it rains?', a: 'The oven doesn’t mind a drizzle. We bring a canopy. For real storms we’ll reschedule together.' },
  { q: 'How far ahead should I book?', a: 'Weekends fill up fast. Three to four weeks ahead is ideal, but ask anyway if it’s sooner.' },
] as const;
