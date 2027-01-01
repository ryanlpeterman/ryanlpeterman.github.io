// The page's styles as one string inside the page: static/globals.css without
// its comments and spaces, and the fonts. Nothing has to arrive before the page
// can be drawn. The name's font holds only the letters of the name and is in
// the page too; the text's font is three files, of which an English page needs
// the first. How they were made: readme.md, "Speed".
import { readFileSync, readdirSync } from 'node:fs';
const at = (path) => new URL(`../${path}`, import.meta.url);
const ASCII = 'U+20-7E,U+A0,U+B7,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026';
const LATIN = 'U+0-1F,U+7F-9F,U+A1-B6,U+B8-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-2012,U+2015-2017,U+201A-201B,U+201E-2021,U+2023-2025,U+2027-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const EXT = 'U+100-130,U+132-151,U+154-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF';

export const FILES = Object.fromEntries(readdirSync(at('static/f')).map((name) => [name.split('-')[0], `/f/${name}`]));
const text = (file, range) => `@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400 600;font-display:swap;src:url(${file}) format('woff2');unicode-range:${range}}`;

export function styles() {
  const css = readFileSync(at('static/globals.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/ ?([{};,]) ?/g, '$1').replace(/: /g, ':').replace(/;}/g, '}').trim();
  const name = readFileSync(at('client/name.woff2')).toString('base64');
  const all = `@font-face{font-family:'Instrument Serif';font-style:italic;font-weight:400;src:url(data:font/woff2;base64,${name}) format('woff2')}`
    + text(FILES.text, ASCII) + text(FILES.latin, LATIN) + text(FILES.ext, EXT) + css;
  if (/<\//.test(all.replace(/url\("data:[^"]*"\)/g, ''))) throw new Error('globals.css would end its own style tag');
  return all;
}
