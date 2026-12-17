/**
 * Largest font scale the home hero cards follow in a phone-sized window. A
 * phone's card is narrow: past this, a larger system font cuts its lines to a
 * few words and swells the badges until the last one is cut, instead of
 * making them easier to read. Android applies the scale as is; iOS takes the
 * Dynamic Type size whose captions come closest to it.
 */
export const HERO_CARD_MAX_FONT_SCALE = 1.3;

/**
 * Window width from which the hero cards follow the system's font scale. It is
 * where Material's compact width class ends, and a card this wide gives the
 * largest Android font scale (2.0) about the room per letter that a 411 wide
 * phone's card gives the cap.
 */
export const HERO_UNCAPPED_WINDOW_WIDTH = 600;

/** Space the native view reserves under the hero poster for the page dots. */
export const HERO_DOTS_AREA = 24;

/**
 * Height-to-width ratio of the full-bleed hero poster on portrait phones,
 * leaving the first home row visible below the fold.
 */
export const HERO_POSTER_ASPECT_RATIO = 1.22;

/** Tallest hero poster layout height in points, capping tablet/landscape growth. */
export const HERO_MAX_CARD_HEIGHT = 500;

/** Logo image request height in layout points for the centered hero title slot. */
export const HERO_LOGO_HEIGHT = 64;

/** Maximum poster request width in layout points for full-bleed portrait slides. */
export const HERO_POSTER_MAX_WIDTH = 520;

/** Maximum number of genres joined into the single-line hero metadata row. */
export const HERO_MAX_GENRES = 3;

/**
 * Computes the full-bleed hero poster height (excluding topInset and page dots)
 * for a given window width so Home's ambient gradient aligns pixel-for-pixel
 * with the bottom edge of the poster scrim.
 */
export const getHeroPosterHeight = (windowWidth: number): number =>
  Math.round(
    Math.min(
      Math.max(windowWidth, 1) * HERO_POSTER_ASPECT_RATIO,
      HERO_MAX_CARD_HEIGHT,
    ),
  );
