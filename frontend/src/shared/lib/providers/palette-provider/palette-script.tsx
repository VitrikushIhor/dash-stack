import {
  DEFAULT_PALETTE,
  PALETTE_ATTRIBUTE,
  PALETTE_COOKIE_NAME,
  palettes,
} from './palette-utils'

/**
 * Applies the saved palette before hydration to avoid a flash of the
 * default colors. Mirrors DirectionScript.
 */
export function PaletteScript() {
  const script = `
    (function () {
      try {
        var cookieName = ${JSON.stringify(PALETTE_COOKIE_NAME)};
        var attr = ${JSON.stringify(PALETTE_ATTRIBUTE)};
        var defaultPalette = ${JSON.stringify(DEFAULT_PALETTE)};
        var allowed = ${JSON.stringify(palettes)};

        var match = document.cookie.match(
          new RegExp('(?:^|; )' + cookieName + '=([^;]*)')
        );
        var saved = match ? decodeURIComponent(match[1]) : defaultPalette;

        if (allowed.indexOf(saved) !== -1 && saved !== defaultPalette) {
          document.documentElement.setAttribute(attr, saved);
        }
      } catch (e) {
        /* keep the default palette */
      }
    })();
  `

  return (
    <script
      id='palette-preference'
      dangerouslySetInnerHTML={{ __html: script }}
    />
  )
}
