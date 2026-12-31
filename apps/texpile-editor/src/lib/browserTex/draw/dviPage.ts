// what a DVI page sets, in order, in sp from the page's origin; a virtual font's glyphs are set by the same commands

export type DviFont = { id: number; name: string; size: number };

export type DviEvent =
	| { kind: 'glyph'; x: number; y: number; font: number; code: number }
	| { kind: 'rule'; x: number; y: number; width: number; height: number }
	| { kind: 'special'; x: number; y: number; text: string };

export type FontDefinition = { number: number; name: string; scaled: number };

const SET_CHAR_LAST = 127;
const FNT_NUM_FIRST = 171;
const FNT_NUM_LAST = 234;

export class ByteReader {
	at = 0;
	constructor(readonly bytes: Uint8Array) {}

	unsigned(size: number): number {
		let value = 0;
		for (let i = 0; i < size; i++) value = value * 256 + this.bytes[this.at++];
		return value;
	}
	signed(size: number): number {
		const value = this.unsigned(size);
		return value >= 2 ** (8 * size - 1) ? value - 2 ** (8 * size) : value;
	}
	text(length: number): string {
		return String.fromCharCode(...this.take(length));
	}
	take(length: number): Uint8Array {
		return this.bytes.subarray(this.at, (this.at += length));
	}
}

/** the body of a fnt_def command, DVI's and VF's alike */
export function readFontDefinition(r: ByteReader, numberSize: number): FontDefinition {
	const number = r.unsigned(numberSize);
	r.take(4);
	const scaled = r.unsigned(4);
	r.take(4);
	const directory = r.unsigned(1);
	return { number, scaled, name: r.text(directory + r.unsigned(1)) };
}

type Place = { h: number; v: number; w: number; x: number; y: number; z: number };

export type DviSetting = {
	/** a move's length in sp: DVI's own unit, or a virtual font's fraction of its size */
	length(raw: number): number;
	font: number;
	start: { h: number; v: number };
	defineFont(definition: FontDefinition): void;
	setGlyph(font: number, code: number, h: number, v: number): number;
	emit(event: DviEvent): void;
};

/** runs the commands to their end, or to the end of the page they are on */
export function runDvi(r: ByteReader, setting: DviSetting): void {
	let at: Place = { ...setting.start, w: 0, x: 0, y: 0, z: 0 };
	let font = setting.font;
	const stack: Place[] = [];
	function glyph(code: number, moves: boolean): void {
		const width = setting.setGlyph(font, code, at.h, at.v);
		if (moves) at.h += width;
	}
	function rule(moves: boolean): void {
		const height = setting.length(r.signed(4));
		const width = setting.length(r.signed(4));
		if (height > 0 && width > 0) setting.emit({ kind: 'rule', x: at.h, y: at.v, width, height });
		if (moves) at.h += width;
	}
	/** w, x, y and z: the first opcode moves by the register, the next four set it first */
	function register(name: 'w' | 'x' | 'y' | 'z', size: number): void {
		if (size) at[name] = setting.length(r.signed(size));
		if (name === 'w' || name === 'x') at.h += at[name];
		else at.v += at[name];
	}
	while (r.at < r.bytes.length) {
		const op = r.unsigned(1);
		if (op <= SET_CHAR_LAST) glyph(op, true);
		else if (op <= 131) glyph(r.unsigned(op - 127), true);
		else if (op === 132) rule(true);
		else if (op <= 136) glyph(r.unsigned(op - 132), false);
		else if (op === 137) rule(false);
		else if (op === 139) r.take(44);
		else if (op === 140) return;
		else if (op === 141) stack.push({ ...at });
		else if (op === 142) at = stack.pop() ?? at;
		else if (op >= 143 && op <= 146) at.h += setting.length(r.signed(op - 142));
		else if (op >= 147 && op <= 151) register('w', op - 147);
		else if (op >= 152 && op <= 156) register('x', op - 152);
		else if (op >= 157 && op <= 160) at.v += setting.length(r.signed(op - 156));
		else if (op >= 161 && op <= 165) register('y', op - 161);
		else if (op >= 166 && op <= 170) register('z', op - 166);
		else if (op >= FNT_NUM_FIRST && op <= FNT_NUM_LAST) font = op - FNT_NUM_FIRST;
		else if (op >= 235 && op <= 238) font = r.unsigned(op - 234);
		else if (op >= 239 && op <= 242) setting.emit({ kind: 'special', x: at.h, y: at.v, text: r.text(r.unsigned(op - 238)) });
		else if (op >= 243 && op <= 246) setting.defineFont(readFontDefinition(r, op - 242));
		else if (op === 247) {
			r.take(13);
			r.take(r.unsigned(1));
		} else if (op === 248) return;
	}
}
