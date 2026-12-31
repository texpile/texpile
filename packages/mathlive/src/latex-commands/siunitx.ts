// The quantities, numbers and units of siunitx as the LaTeX they print by default. Options and \sisetup are not read

const PREFIXES = new Map(Object.entries({
  quecto: 'q',
  ronto: 'r',
  yocto: 'y',
  zepto: 'z',
  atto: 'a',
  femto: 'f',
  pico: 'p',
  nano: 'n',
  micro: 'µ',
  milli: 'm',
  centi: 'c',
  deci: 'd',
  deca: 'da',
  deka: 'da',
  hecto: 'h',
  kilo: 'k',
  mega: 'M',
  giga: 'G',
  tera: 'T',
  peta: 'P',
  exa: 'E',
  zetta: 'Z',
  yotta: 'Y',
  ronna: 'R',
  quetta: 'Q',
  kibi: 'Ki',
  mebi: 'Mi',
  gibi: 'Gi',
  tebi: 'Ti',
  pebi: 'Pi',
  exbi: 'Ei',
  zebi: 'Zi',
  yobi: 'Yi',
}));

const UNITS = new Map(Object.entries({
  ampere: 'A',
  angstrom: 'Å',
  arcminute: '′',
  arcsecond: '″',
  astronomicalunit: 'au',
  atomicmassunit: 'u',
  bar: 'bar',
  barn: 'b',
  becquerel: 'Bq',
  bel: 'B',
  bit: 'bit',
  byte: 'B',
  candela: 'cd',
  celsius: '°C',
  coulomb: 'C',
  dalton: 'Da',
  day: 'd',
  decibel: 'dB',
  degree: '°',
  degreeCelsius: '°C',
  electronvolt: 'eV',
  farad: 'F',
  gram: 'g',
  gray: 'Gy',
  hectare: 'ha',
  henry: 'H',
  hertz: 'Hz',
  hour: 'h',
  joule: 'J',
  katal: 'kat',
  kelvin: 'K',
  kilogram: 'kg',
  knot: 'kn',
  liter: 'L',
  litre: 'L',
  lumen: 'lm',
  lux: 'lx',
  meter: 'm',
  metre: 'm',
  minute: 'min',
  mmHg: 'mmHg',
  mole: 'mol',
  nauticalmile: 'M',
  neper: 'Np',
  newton: 'N',
  ohm: 'Ω',
  pascal: 'Pa',
  percent: '%',
  radian: 'rad',
  second: 's',
  siemens: 'S',
  sievert: 'Sv',
  steradian: 'sr',
  tesla: 'T',
  tonne: 't',
  volt: 'V',
  watt: 'W',
  weber: 'Wb',
}));

// \km, \uA, \mohm: the prefix letters each short name comes with ('' is the unit alone)
const SHORT_NAMES: [unit: string, symbol: string, prefixes: string][] = [
  ['g', 'g', 'f p n u m k'],
  ['m', 'm', 'p n u m c d k'],
  ['s', 's', 'a f p n u m'],
  ['mol', 'mol', 'f p n u m k'],
  ['A', 'A', 'p n u m k'],
  ['l', 'l', 'u m h'],
  ['L', 'L', 'u m h'],
  ['Hz', 'Hz', 'm k M G T'],
  ['N', 'N', 'm k M'],
  ['Pa', 'Pa', 'k M G'],
  ['ohm', 'Ω', 'm k M'],
  ['V', 'V', 'p n u m k'],
  ['W', 'W', 'n u m k M G'],
  ['J', 'J', 'u m k'],
  ['eV', 'eV', 'm k M G T'],
  ['F', 'F', 'f p n u m'],
  ['H', 'H', 'f p n u m'],
  ['C', 'C', 'n u m'],
  ['T', 'T', 'u m'],
  ['K', 'K', ''],
  ['Wh', 'W h', 'k'],
  ['B', 'B', 'd'],
];

for (const [name, symbol, prefixes] of SHORT_NAMES) {
  if (!['Wh', 'B', 'ohm'].includes(name)) UNITS.set(name, symbol);
  for (const prefix of prefixes.split(' ').filter(Boolean))
    UNITS.set(prefix + name, (prefix === 'u' ? 'µ' : prefix) + symbol);
}

const SPECIAL_SYMBOLS: Record<string, string> = {
  '°': '{}^{\\circ}',
  '′': "{}^{\\prime}",
  '″': "{}^{\\prime\\prime}",
  'µ': '\\text{µ}',
  'Ω': '\\Omega',
  'Å': '\\mathring{\\mathrm{A}}',
  '%': '\\%',
  ' ': '\\,',
};

/** the letters of a unit upright, the signs as the commands that draw them */
function upright(symbol: string): string {
  return (symbol.match(/[a-zA-Z]+|[^a-zA-Z]/gu) ?? [])
    .map((run) => SPECIAL_SYMBOLS[run] ?? `\\mathrm{${run}}`)
    .join('');
}

/** `\per\kilo\metre\squared` */
function unitOfCommands(source: string): string | null {
  const units: string[] = [];
  let prefix = '';
  let reciprocal = false;
  let power: string | null = null;
  let last: { symbol: string; power: string; reciprocal: boolean } | null =
    null;
  const write = (): void => {
    if (!last) return;
    const exponent =
      (last.reciprocal ? '-' : '') +
      (last.reciprocal || last.power !== '1' ? last.power : '');
    units.push(upright(last.symbol) + (exponent ? `^{${exponent}}` : ''));
    last = null;
  };
  const token = /\s*(?:\\([a-zA-Z]+)\s*(?:\{([^{}]*)\})?|(\S))/gy;
  for (let m = token.exec(source); m; m = token.exec(source)) {
    const [, name, argument] = m;
    if (name === undefined) return null;
    if (name === 'tothe') {
      if (!last || argument === undefined) return null;
      last.power = argument;
    } else if (name === 'raiseto') {
      if (argument === undefined) return null;
      power = argument;
    } else if (argument !== undefined) return null;
    else if (name === 'squared' || name === 'cubed') {
      if (!last) return null;
      last.power = name === 'squared' ? '2' : '3';
    } else if (name === 'square') power = '2';
    else if (name === 'cubic') power = '3';
    else if (name === 'per') reciprocal = true;
    else if (PREFIXES.has(name)) prefix += PREFIXES.get(name);
    else if (UNITS.has(name)) {
      write();
      last = { symbol: prefix + UNITS.get(name), power: power ?? '1', reciprocal };
      prefix = '';
      reciprocal = false;
      power = null;
    } else return null;
  }
  write();
  if (prefix) units.push(upright(prefix));
  return units.join('\\,');
}

/** `kg.m/s^2`, set as it is written */
function literalUnit(source: string): string | null {
  if (/[\\$&#]/.test(source)) return null;
  const parts = source.match(/\^\{[^{}]*\}|_\{[^{}]*\}|[\^_].|[a-zA-Z]+|\S/gu);
  return (parts ?? [])
    .map((part) => {
      if (part === '.' || part === '~') return '\\,';
      if (part.startsWith('_'))
        return `_{\\mathrm{${part.replace(/[_{}]/g, '')}}}`;
      return /^[\^/()\d-]/.test(part) ? part : upright(part);
    })
    .join('');
}

/** null for a unit siunitx does not define, such as the paper's own */
function unitLatex(source: string): string | null {
  return source.includes('\\') ? unitOfCommands(source) : literalUnit(source);
}

/** digits in threes from the decimal sign, once there are five */
function grouped(digits: string, fromEnd: boolean): string {
  if (digits.length < 5) return digits;
  return digits.replace(
    fromEnd ? /\B(?=(?:\d{3})+$)/g : /(\d{3})(?=\d)/g,
    fromEnd ? '\\,' : '$1\\,'
  );
}

function oneNumber(source: string): string | null {
  const m =
    /^([+-]?)(\d*)(?:([.,])(\d*))?(\(\d+\))?(?:(?:\+-|\\pm)(\d*[.,]?\d*))?(?:[eEdD]([+-]?\d+))?$/.exec(
      source
    );
  if (!m) return null;
  const [, sign, whole, point, decimals, digitsOff, uncertainty, exponent] = m;
  if (!whole && !decimals && exponent === undefined) return null;
  let value = grouped(whole || (point ? '0' : ''), true);
  if (decimals) value += '.' + grouped(decimals, false);
  if (digitsOff) value += digitsOff;
  if (uncertainty) value += `\\pm${uncertainty.replace(',', '.')}`;
  if (exponent !== undefined) {
    if (uncertainty) value = `(${value})`;
    value += `${value ? '\\times' : ''}10^{${exponent.replace(/^\+/, '')}}`;
  }
  return sign + value;
}

/** a number that does not read as one is set as written */
function numberLatex(source: string): string {
  const compact = source.replace(/[\s~]|\\,/g, '');
  const factors = compact.split('x').map(oneNumber);
  return factors.every((factor) => factor !== null)
    ? factors.join('\\times')
    : source;
}

export type SiunitxArgument = 'number' | 'unit';

/** what each command takes after its options */
export const SIUNITX_COMMANDS: Partial<Record<string, SiunitxArgument[]>> = {
  '\\SI': ['number', 'unit'],
  '\\qty': ['number', 'unit'],
  '\\num': ['number'],
  '\\si': ['unit'],
  '\\unit': ['unit'],
};

/** null when a unit is not known */
export function siunitxLatex(
  takes: SiunitxArgument[],
  args: string[]
): string | null {
  const [first, second] = takes.map((kind, i) =>
    kind === 'number' ? numberLatex(args[i]) : unitLatex(args[i])
  );
  if (first === null || second === null) return null;
  if (!second) return `{${first}}`;
  // the sign of an angle sits against its number
  const angle = /^\s*\\(?:degree|arcminute|arcsecond)(?![a-zA-Z])/;
  return `{${first}${angle.test(args[1]) ? '' : '\\,'}${second}}`;
}
