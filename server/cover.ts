import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { COVER_LAYOUT_VERSION, categories } from '../shared/contracts.ts';
import type { Brief, Draft } from '../shared/contracts.ts';

type CoverInput = { coverTitle: string; coverSubtitle: string; category: Brief['category']; coverStyle: Brief['coverStyle'] };
type TextBox = {
  text: string; color: string; size: number; left: number; top: number; width: number;
  height?: number; weight?: string; align?: 'left' | 'centre';
};
type Palette = Readonly<Record<string, string>>;
// Published and in-flight snapshots keep their previous colors.
const fmitPalette: Palette = {
  '#c9fe84': '#e8d8ff',
  '#c9f985': '#e8d4ff',
  '#f6f2e8': '#fbf8ff',
  '#172442': '#5130ac',
  '#0d1226': '#321953',
  '#7995d4': '#a48be8',
  '#73aff3': '#a4aeff',
  '#a7f5d5': '#eddaff',
  '#536481': '#876ab2',
  '#5677a8': '#8870c2',
  '#b5e5fa': '#d9c9ff',
  '#baf5dd': '#ebd6ff',
  '#598cd2': '#a183ef',
  '#bcdbfb': '#e4d5fd',
  '#a6b5d0': '#e1cff5',
  '#203933': '#352350',
  '#d8efe5': '#e5d6fc',
  '#fcfaf2': '#fcf9ff',
  '#86a69a': '#ac94cf',
  '#e3f0e8': '#f0e7ff',
  '#326744': '#7951b1',
  '#4e886b': '#9365d2',
  '#306951': '#674193',
  '#416256': '#614b7b',
  '#222854': '#322251',
  '#f0f2ff': '#f6f1ff',
  '#2a2f72': '#5937ae',
  '#c0e7fc': '#e8d8ff',
  '#d6dbf2': '#ddd2f5',
  '#5963cf': '#8968d1',
  '#aeb8df': '#baa8dd',
  '#c7d0f3': '#daccfa',
  '#e0e5ff': '#f0e7ff',
  '#49517a': '#655180',
};
const fontfile = fileURLToPath(new URL('../assets/fonts/Manrope.ttf', import.meta.url));

function applyPalette(art: string, palette: Palette) {
  return art.replace(/#[0-9a-f]{6}\b/g, color => palette[color] ?? color);
}

function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function textLayer(text: string, color: string, size: number, width: number, height?: number, weight = 'Bold', align: TextBox['align'] = 'left') {
  if (!text.trim()) return sharp({ create: { width: 1, height: 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const rendered = await sharp({ text: { text: `<span foreground="${color}">${escape(text)}</span>`, font: `Manrope ${weight} ${size}`, fontfile, width, rgba: true, wrap: 'word-char', align, spacing: 12 } }).png().toBuffer();
  if (height === undefined) return rendered;
  const metadata = await sharp(rendered).metadata();
  return metadata.height > height ? sharp(rendered).resize({ height, withoutEnlargement: true }).png().toBuffer() : rendered;
}

async function renderLegacyCover(input: CoverInput, title: string, palette: Palette) {
  const paper = input.coverStyle === 'paper';
  const brand = input.coverStyle === 'brand';
  const foreground = paper ? '#18213f' : '#ffffff';
  const muted = paper ? '#626581' : '#d8d6f1';
  const stroke = paper ? '#6e63ce' : '#aaa0ff';
  const background = brand ? 'url(#brand)' : paper ? '#f3f0e8' : '#111326';
  const base = `<svg width="1600" height="1000" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="brand" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#4920a9"/><stop offset=".52" stop-color="#6040dd"/><stop offset="1" stop-color="#6196ff"/></linearGradient>
      <radialGradient id="orb"><stop stop-color="${paper ? '#e5defe' : '#866bff'}" stop-opacity=".9"/><stop offset="1" stop-color="${paper ? '#ddd5fb' : '#493282'}" stop-opacity=".1"/></radialGradient>
      <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="${stroke}" stroke-opacity=".12" stroke-width="1"/></pattern>
    </defs>
    <rect width="1600" height="1000" fill="${background}"/>
    <rect width="1600" height="1000" fill="url(#grid)"/>
    <circle cx="1380" cy="490" r="420" fill="url(#orb)"/>
    <g fill="none" stroke="${stroke}">
      <ellipse cx="1320" cy="520" rx="295" ry="340" transform="rotate(-31 1320 520)" stroke-width="3" opacity=".8"/>
      <ellipse cx="1320" cy="520" rx="230" ry="340" transform="rotate(33 1320 520)" stroke-width="2" opacity=".4"/>
      <ellipse cx="1320" cy="520" rx="350" ry="100" transform="rotate(-31 1320 520)" stroke-width="2" opacity=".4"/>
      <path d="M1175 342L1393 317L1492 505L1397 721L1186 724L1083 530Z M1175 342L1397 721M1393 317L1186 724M1083 530L1492 505" stroke-width="3" opacity=".65"/>
    </g>
    <circle cx="1087" cy="528" r="12" fill="${paper ? '#6d45cf' : '#c9fe84'}"/>
    <circle cx="1400" cy="720" r="8" fill="${foreground}"/>
    <path d="M72 88H146" stroke="${foreground}" stroke-width="4"/>
    <path d="M72 812H1518" stroke="${foreground}" stroke-opacity=".25"/>
    <rect x="72" y="166" width="12" height="12" rx="3" fill="${paper ? '#714adb' : '#c9fe84'}"/>
    <g fill="none" stroke="${foreground}" stroke-width="3" opacity=".6"><path d="M1500 69v44m-22-22h44"/><path d="M1480 875l20 20-20 20"/></g>
  </svg>`;
  const layers = await Promise.all([
    textLayer('ФМиИТ', foreground, 40, 420),
    textLayer(categories[input.category].kicker, foreground, 24, 1100),
    textLayer(title, foreground, 118, 860, 370),
    textLayer(input.coverSubtitle, muted, 34, 850, 100, 'Regular'),
    textLayer('СФ УУНиТ  /  МАТЕМАТИКА И ТЕХНОЛОГИИ', muted, 23, 1300),
    textLayer('@fmiit_struust', muted, 23, 500),
  ]);
  return sharp(Buffer.from(applyPalette(base, palette))).composite([
    { input: layers[0], left: 170, top: 64 },
    { input: layers[1], left: 101, top: 157 },
    { input: layers[2], left: 70, top: 288 },
    { input: layers[3], left: 74, top: 705 },
    { input: layers[4], left: 72, top: 870 },
    { input: layers[5], left: 72, top: 925 },
  ]).png().toBuffer();
}

async function renderLayout(art: string, palette: Palette, boxes: TextBox[]) {
  const overlays = await Promise.all(boxes.filter(box => box.text.trim()).map(async box => {
    let size = box.size;
    const color = palette[box.color] ?? box.color;
    const render = () => textLayer(box.text, color, size, box.width, undefined, box.weight, box.align);
    let input = await render();
    let metadata = await sharp(input).metadata();
    while (box.height && metadata.height > box.height && size > 24) {
      size = Math.max(24, Math.floor(size * 0.8));
      input = await render();
      metadata = await sharp(input).metadata();
    }
    if (box.height && metadata.height > box.height) {
      input = await sharp(input).resize({ height: box.height }).png().toBuffer();
      metadata = await sharp(input).metadata();
    }
    const offset = box.align === 'centre' ? Math.floor((box.width - metadata.width) / 2) : 0;
    return { input, left: box.left + offset, top: box.top };
  }));
  const base = `<svg width="1600" height="1000" xmlns="http://www.w3.org/2000/svg">${applyPalette(art, palette)}</svg>`;
  return sharp(Buffer.from(base)).composite(overlays).png().toBuffer();
}

function renderPaperCover(input: CoverInput, title: string, palette: Palette) {
  const ink = '#241b38';
  const muted = '#62556e';
  const art = `
    <rect width="1600" height="1000" fill="#f6f2e8"/>
    <path d="M94 161H1506M94 854H1506" stroke="#cfc4d6" stroke-width="2"/>
    <rect x="1220" y="218" width="286" height="577" fill="#e9e0f7"/>
    <path d="M1220 218H1506V449H1220Z" fill="#4e3277"/>
    <path d="M1274 270H1452V397H1274Z M1274 270L1452 397 M1452 270L1274 397" stroke="#c8b5eb" stroke-width="2" fill="none"/>
    <circle cx="1363" cy="333.5" r="24" fill="#f3ecfd"/>
    <path d="M1274 526H1452V715H1274Z M1274 620.5H1452 M1363 526V715" stroke="#7959a4" stroke-width="2" fill="none"/>
    <path d="M1274 620.5Q1274 526 1363 526V620.5Z M1363 620.5H1452Q1452 715 1363 715Z" fill="#9373bb"/>
    <path d="M94 247H132" stroke="#7a4eaa" stroke-width="4"/>
    <path d="M94 710H1114" stroke="#cfc4d6" stroke-width="2"/>
    <rect x="94" y="72" width="14" height="14" fill="#754ba5"/>
  `;
  return renderLayout(art, palette, [
    { text: 'ФМиИТ', color: ink, size: 46, left: 130, top: 65, width: 540 },
    { text: 'СФ УУНиТ', color: muted, size: 25, left: 1314, top: 74, width: 190 },
    { text: categories[input.category].kicker, color: '#674193', size: 26, left: 153, top: 233, width: 910 },
    { text: title, color: ink, size: 104, left: 91, top: 337, width: 1035, height: 325 },
    { text: input.coverSubtitle, color: muted, size: 34, left: 94, top: 745, width: 1030, height: 80, weight: 'Regular' },
    { text: 'МАТЕМАТИКА И ТЕХНОЛОГИИ', color: muted, size: 24, left: 94, top: 905, width: 930 },
    { text: '@fmiit_struust', color: muted, size: 24, left: 1280, top: 905, width: 225 },
  ]);
}

function renderDarkCover(input: CoverInput, title: string, palette: Palette) {
  const foreground = '#f6f7ff';
  const muted = '#a6b5d0';
  const art = `
    <defs>
      <linearGradient id="surface" x2="0" y2="1"><stop stop-color="#172442"/><stop offset="1" stop-color="#0d1226"/></linearGradient>
      <pattern id="dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.5" fill="#7995d4" opacity=".26"/></pattern>
      <linearGradient id="route"><stop stop-color="#766fff"/><stop offset=".53" stop-color="#73aff3"/><stop offset="1" stop-color="#a7f5d5"/></linearGradient>
    </defs>
    <rect width="1600" height="1000" fill="url(#surface)"/>
    <rect x="94" y="160" width="1412" height="240" fill="url(#dots)"/>
    <path d="M94 144H1506M94 863H1506" stroke="#536481" stroke-width="1.5"/>
    <g stroke="#5677a8" stroke-width="2" fill="none">
      <path d="M144 266H306L432 354H618L776 214H951L1108 319H1274L1450 229"/>
      <path d="M306 266L432 201H618L776 333H951L1108 194H1274L1450 229"/>
      <path d="M432 201V354M618 201V354M776 214V333M951 214V333M1108 194V319M1274 194V319" opacity=".46"/>
    </g>
    <path d="M144 266H306L432 354H618L776 214H951L1108 319H1274L1450 229" stroke="url(#route)" stroke-width="5" fill="none"/>
    <g fill="#b5e5fa">
      <circle cx="306" cy="266" r="7"/><circle cx="432" cy="354" r="7"/><circle cx="618" cy="354" r="7"/>
      <circle cx="951" cy="214" r="7"/><circle cx="1108" cy="319" r="7"/><circle cx="1274" cy="319" r="7"/>
    </g>
    <g fill="#baf5dd" stroke="#598cd2" stroke-width="5">
      <circle cx="144" cy="266" r="13"/><circle cx="776" cy="214" r="13"/><circle cx="1450" cy="229" r="13"/>
    </g>
    <path d="M94 79H117" stroke="#baf5dd" stroke-width="5"/>
  `;
  return renderLayout(art, palette, [
    { text: 'ФМиИТ', color: foreground, size: 38, left: 133, top: 65, width: 460 },
    { text: categories[input.category].kicker, color: '#bcdbfb', size: 24, left: 1090, top: 70, width: 440, align: 'centre' },
    { text: title, color: foreground, size: 105, left: 120, top: 458, width: 1360, height: 275, align: 'centre' },
    { text: input.coverSubtitle, color: muted, size: 34, left: 160, top: 765, width: 1280, height: 66, weight: 'Regular', align: 'centre' },
    { text: 'СФ УУНиТ  /  МАТЕМАТИКА И ТЕХНОЛОГИИ', color: muted, size: 23, left: 94, top: 910, width: 970 },
    { text: '@fmiit_struust', color: muted, size: 23, left: 1280, top: 910, width: 225 },
  ]);
}

function renderImpactCover(input: CoverInput, title: string, palette: Palette) {
  const art = `
    <rect width="1600" height="1000" fill="#4a23a6"/>
    <path d="M1100 0H1600V445Z" fill="#7950eb"/>
    <path d="M1370 0H1600V204Z" fill="#c9f985"/>
    <path d="M94 177V830H1506M94 177H1010" fill="none" stroke="#bba5fa" stroke-width="2"/>
    <circle cx="1491" cy="830" r="15" fill="#c9f985"/>
    <path d="M1268 937h238" stroke="#bba5fa" stroke-width="2"/>
  `;
  return renderLayout(art, palette, [
    { text: 'ФМиИТ', color: '#ffffff', size: 44, left: 94, top: 67, width: 428 },
    { text: categories[input.category].kicker, color: '#d5c1ff', size: 25, left: 580, top: 75, width: 500 },
    { text: title, color: '#ffffff', size: 160, left: 126, top: 266, width: 1310, height: 435, weight: 'ExtraBold' },
    { text: input.coverSubtitle, color: '#f0e9ff', size: 37, left: 127, top: 714, width: 1310, height: 87, weight: 'Regular' },
    { text: 'СФ УУНиТ', color: '#f0e9ff', size: 24, left: 94, top: 907, width: 510 },
    { text: '@fmiit_struust', color: '#f0e9ff', size: 24, left: 1268, top: 904, width: 238 },
  ]);
}

function renderPosterCover(input: CoverInput, title: string, palette: Palette) {
  const ink = '#203933';
  const art = `
    <rect width="1600" height="1000" fill="#d8efe5"/>
    <rect x="70" y="64" width="1460" height="872" rx="35" fill="#fcfaf2"/>
    <path d="M114 186H1486M114 650H1486" fill="none" stroke="#86a69a" stroke-width="2"/>
    <rect x="114" y="681" width="1372" height="183" rx="14" fill="#e3f0e8"/>
    <path d="M1303 116h181m-181 19h181" stroke="#326744" stroke-width="3" stroke-dasharray="7 9"/>
    <circle cx="70" cy="650" r="17" fill="#d8efe5"/>
    <circle cx="1530" cy="650" r="17" fill="#d8efe5"/>
    <path d="M114 735v78" stroke="#4e886b" stroke-width="9"/>
  `;
  return renderLayout(art, palette, [
    { text: 'ФМиИТ', color: ink, size: 43, left: 115, top: 105, width: 320 },
    { text: categories[input.category].kicker, color: '#306951', size: 27, left: 490, top: 114, width: 760 },
    { text: title, color: ink, size: 119, left: 112, top: 267, width: 1370, height: 339 },
    { text: input.coverSubtitle, color: ink, size: 47, left: 156, top: 710, width: 1280, height: 125, weight: 'SemiBold' },
    { text: 'СФ УУНиТ', color: '#416256', size: 23, left: 115, top: 891, width: 450 },
    { text: '@fmiit_struust', color: '#416256', size: 23, left: 1248, top: 891, width: 238 },
  ]);
}

function renderDetailsCover(input: CoverInput, title: string, palette: Palette) {
  const ink = '#222854';
  const art = `
    <rect width="1600" height="1000" fill="#f0f2ff"/>
    <rect width="1600" height="129" fill="#2a2f72"/>
    <path d="M98 65h24m-12-12v24" stroke="#c0e7fc" stroke-width="4"/>
    <rect x="96" y="402" width="1408" height="468" rx="16" fill="#ffffff" stroke="#d6dbf2" stroke-width="2"/>
    <path d="M97 432V841" stroke="#5963cf" stroke-width="9"/>
    <path d="M96 909H1504" stroke="#aeb8df" stroke-width="2"/>
    <path d="M1387 152H1504V172H1387Z" fill="#c7d0f3"/>
  `;
  return renderLayout(art, palette, [
    { text: 'ФМиИТ', color: '#ffffff', size: 42, left: 145, top: 46, width: 420 },
    { text: categories[input.category].kicker, color: '#e0e5ff', size: 26, left: 960, top: 54, width: 540, align: 'centre' },
    { text: title, color: ink, size: 90, left: 94, top: 192, width: 1380, height: 193 },
    { text: input.coverSubtitle, color: ink, size: 45, left: 140, top: 447, width: 1315, height: 380, weight: 'Regular' },
    { text: 'СФ УУНиТ  /  МАТЕМАТИКА И ТЕХНОЛОГИИ', color: '#49517a', size: 23, left: 96, top: 935, width: 1000 },
    { text: '@fmiit_struust', color: '#49517a', size: 23, left: 1266, top: 935, width: 237 },
  ]);
}

const coverRenderers = {
  brand: renderLegacyCover,
  dark: renderDarkCover,
  paper: renderPaperCover,
  impact: renderImpactCover,
  poster: renderPosterCover,
  details: renderDetailsCover,
};

export function renderCover(input: CoverInput, layoutVersion: 1 | NonNullable<Draft['coverLayoutVersion']> = COVER_LAYOUT_VERSION) {
  const title = input.coverTitle.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').trim() || 'Новости ФМиИТ';
  const palette = layoutVersion >= COVER_LAYOUT_VERSION ? fmitPalette : {};
  if (layoutVersion === 1 && (input.coverStyle === 'dark' || input.coverStyle === 'paper')) return renderLegacyCover(input, title, palette);
  return coverRenderers[input.coverStyle](input, title, palette);
}

export function renderDraftCover(draft: Draft) {
  return renderCover({ ...draft, category: draft.brief.category }, draft.coverLayoutVersion ?? 1);
}
