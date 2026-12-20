import { readFileSync } from 'node:fs'

const fontRoot = new URL('../node_modules/@fontsource/', import.meta.url)

export function embedFonts(css) {
  function font(name, weight, subset = 'latin') {
    const file = new URL(name + '/files/' + name + '-' + subset + '-' + weight + '-normal.woff2', fontRoot)
    return 'data:font/woff2;base64,' + readFileSync(file).toString('base64')
  }
  // Turkish letters (Ş, İ, ğ, ı) live in the latin-ext subset.
  return css.replace('UI_FONT_EXT', () => font('oxanium', 600, 'latin-ext'))
            .replace('DISPLAY_FONT_EXT', () => font('barlow-condensed', 800, 'latin-ext'))
            .replace('UI_FONT', font('oxanium', 600))
            .replace('DISPLAY_FONT', font('barlow-condensed', 800))
}

export function fontLicense(name) {
  return readFileSync(new URL(name + '/LICENSE', fontRoot), 'utf8').replaceAll('--', '—')
}
