// Random player names such as "Swift Mango 482". The server accepts only
// names of this shape, so the public board can never show abusive text.

const ADJECTIVES = [
  'Swift', 'Silent', 'Turbo', 'Neon', 'Cosmic', 'Lucky', 'Frosty', 'Electric', 'Rapid', 'Golden',
  'Shadow', 'Blazing', 'Crimson', 'Dizzy', 'Fearless', 'Hyper', 'Mighty', 'Quantum', 'Sneaky', 'Velvet',
];
const NOUNS = [
  'Mango', 'Papaya', 'Lychee', 'Guava', 'Kiwi', 'Melon', 'Peach', 'Plum', 'Cherry', 'Fig',
  'Falcon', 'Tiger', 'Panther', 'Otter', 'Comet', 'Katana', 'Phoenix', 'Cobra', 'Raven', 'Lynx',
];

export const NAME_PATTERN = /^[A-Z][a-z]{2,11} [A-Z][a-z]{2,11} [0-9]{3}$/;

export function randomName(rng) {
  return `${rng.pick(ADJECTIVES)} ${rng.pick(NOUNS)} ${rng.int(100, 999)}`;
}
