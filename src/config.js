// Tunable constants. The world is always WORLD_HEIGHT units tall; its width
// follows the screen's aspect ratio, so physics feel identical on any display.

export const WORLD_HEIGHT = 1000;
export const GRAVITY = 1650; // world units / s^2

export const CLASSIC_LIVES = 3;

// Blitz: a fixed clock, no lives. Bombs cost time instead of ending the run.
export const BLITZ_SECONDS = 60;
export const BLITZ_BOMB_PENALTY = 5;

export const BLADE = {
  // How long (seconds) a slow, harmless point stays in the visible trail.
  trailSeconds: 0.14,
  // A fast slash hangs in the air this much longer, and fruit that flies into
  // it is still cut. Bombs only react to the live edge of the blade.
  lingerSeconds: 1,
  // A swipe only cuts when it moves at least this fast (world units / s).
  // Hands get a higher bar so a resting or drifting hand never slices.
  minSliceSpeed: { pointer: 650, hand: 900 },
};

// Hits closer together than this (seconds of game time) form one combo.
export const COMBO_WINDOW = 0.28;

// Shared leaderboard (see supabase/schema.sql). Leave empty to keep scores on
// the device. The key is Supabase's publishable key, which is meant to be
// public; the database only exposes two functions to it.
export const LEADERBOARD = { url: '', key: '' };
