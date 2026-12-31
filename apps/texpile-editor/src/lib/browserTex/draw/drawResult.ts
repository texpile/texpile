// a picture's DVI page and notes as the figure editor reads them, the form the desktop's LuaTeX walker writes
import type { EngineRecord, EngineResult, StatementMark } from '$lib/draw/tikz/tikzResult';
import { ByteReader, runDvi, type DviEvent } from './dviPage';
import type { TexFonts } from './texFonts';

export type DrawnPicture = Omit<EngineResult, 'ms' | 'stop' | 'errors' | 'errorLines'> & { open: boolean };

const SP = 65536;
const BP_PER_PT = 72 / 72.27;

function pt(dimension: string): number {
	return Number(dimension.replace(/pt$/, ''));
}

function sizeOf(text: string): { w: number; h: number; d: number } {
	const [w = 0, h = 0, d = 0] = [...text.matchAll(/(-?[\d.]+)pt/g)].map(([, value]) => Number(value));
	return { w, h, d };
}

function specialRecord(text: string, x: number, y: number): EngineRecord | null {
	const kind = text[3];
	const rest = text.slice(5);
	if (kind === 'l') return { t: 'l', x, y, d: rest };
	if (kind === 'm') return { t: 'm', i: Number(rest) };
	if (kind === 'c') return { t: 'c', cmd: Number(rest[0]), d: rest.slice(2) };
	if (kind === 'G') return { t: 'G', on: rest === '1' ? 1 : 0 };
	if (kind === 'x') return { t: 'x', n: parseInt(rest), x, y, ...sizeOf(rest) };
	if (kind === 'i') return { t: 'i', n: parseInt(rest), x, y, ...sizeOf(rest), p: rest.split('|')[2] };
	return null;
}

function readPage(dvi: Uint8Array, height: number, fonts: TexFonts): EngineRecord[] {
	const recs: EngineRecord[] = [];
	const numbers = new Map<number, number>();
	function emit(event: DviEvent): void {
		const x = event.x / SP;
		const y = event.y / SP - height;
		if (event.kind === 'glyph') recs.push({ t: 'g', x, y, c: event.code, f: event.font });
		else if (event.kind === 'rule') recs.push({ t: 'r', x, y, w: event.width / SP, h: event.height / SP, d: 0 });
		else if (event.text.startsWith('tc:')) {
			const record = specialRecord(event.text, x, y);
			if (record) recs.push(record);
		}
	}
	runDvi(new ByteReader(dvi), {
		length: (raw) => raw,
		font: 0,
		start: { h: 0, v: 0 },
		defineFont: ({ number, name, scaled }) => numbers.set(number, fonts.load(name, scaled)),
		setGlyph: (number, code, h, v) => fonts.set(numbers.get(number) ?? -1, code, h, v, emit),
		emit
	});
	return recs;
}

export function drawnPicture(notes: string, dvi: Uint8Array | null, fonts: TexFonts): DrawnPicture {
	const drawn: DrawnPicture = { w: 0, h: 0, d: 0, marks: [], recs: [], fonts: [], shadings: {}, patterns: {}, open: false };
	for (const line of notes.split('\n')) {
		const [kind, ...parts] = line.split('|');
		if (kind === 'm') {
			const [i, starts, ...m] = parts;
			drawn.marks.push({ i: Number(i), m: m.map(pt) as StatementMark['m'], ...(starts === '0' && { own: true }) });
		} else if (kind === 's') {
			const [n, shape, domain, func, focus] = parts;
			drawn.shadings[n] = {
				kind: shape as 'h' | 'v' | 'r',
				domain,
				func,
				focus: focus ? (focus.split(',').map(Number) as [number, number]) : null
			};
		} else if (kind === 'p') {
			const [n, matrix, e, f, bbox, step, colored, ...ops] = parts;
			drawn.patterns![n] = {
				m: [...matrix.split(',').map(Number), pt(e) * BP_PER_PT, pt(f) * BP_PER_PT],
				bbox: bbox.split(',').map(Number),
				step: step.split(',').map(Number) as [number, number],
				colored: colored !== '0',
				ops: ops.join('|')
			};
		} else if (kind === 'b') [drawn.w, drawn.h, drawn.d] = parts.map(pt);
		else if (kind === 'o') drawn.open = true;
	}
	if (dvi && !drawn.open) drawn.recs = readPage(dvi, drawn.h, fonts);
	if (drawn.open) drawn.marks = [];
	drawn.fonts = fonts.takeUsed();
	return drawn;
}
