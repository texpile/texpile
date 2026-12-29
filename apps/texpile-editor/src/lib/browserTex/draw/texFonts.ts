// the TeX font files a DVI page is read with: character widths, virtual fonts and the outlines the map file names
import type { EngineFont } from '$lib/draw/editor/provider/figureEngine';
import { ByteReader, readFontDefinition, runDvi, type DviEvent } from './dviPage';

/** a TeX Live file by its name, with the path the page can ask for it under */
export type TexFiles = { find(name: string): string | null; read(path: string): Uint8Array };

const SP = 65536;
const FIX = 2 ** 20;

type VirtualFont = { fonts: Map<number, number>; first: number; packets: Map<number, Uint8Array> };
type LoadedFont = { id: number; name: string; size: number; widths: Map<number, number>; virtual: VirtualFont | null };

function widthsOf(tfm: Uint8Array): Map<number, number> {
	const r = new ByteReader(tfm);
	const [, lh, first, last, widthCount] = Array.from({ length: 12 }, () => r.unsigned(2));
	const charInfo = 24 + lh * 4;
	const table = charInfo + (last - first + 1) * 4;
	const widths = new Map<number, number>();
	for (let code = first; code <= last; code++) {
		const index = tfm[charInfo + (code - first) * 4];
		r.at = table + index * 4;
		if (index && index < widthCount) widths.set(code, r.signed(4) / FIX);
	}
	return widths;
}

function mapLines(map: string): Map<string, { pfb: string; enc: string | null }> {
	const entries = new Map<string, { pfb: string; enc: string | null }>();
	for (const line of map.split('\n')) {
		if (!line || /^[%#*;]/.test(line)) continue;
		const files = [...line.matchAll(/<+\[?(\S+)/g)].map(([, file]) => file);
		const pfb = files.find((file) => /\.pfb$/i.test(file));
		if (pfb) entries.set(line.split(/\s/, 1)[0], { pfb, enc: files.find((file) => /\.enc$/i.test(file)) ?? null });
	}
	return entries;
}

export class TexFonts {
	private readonly loaded = new Map<string, LoadedFont>();
	private readonly byId: LoadedFont[] = [];
	private readonly outlines: ReturnType<typeof mapLines>;
	private used = new Set<number>();

	constructor(private readonly files: TexFiles) {
		const map = files.find('pdftex.map');
		this.outlines = mapLines(map ? new TextDecoder('latin1').decode(files.read(map)) : '');
	}

	load(name: string, size: number): number {
		const key = `${name}@${size}`;
		const known = this.loaded.get(key);
		if (known) return known.id;
		const tfm = this.files.find(`${name}.tfm`);
		const font: LoadedFont = { id: this.byId.length, name, size, widths: tfm ? widthsOf(this.files.read(tfm)) : new Map(), virtual: null };
		this.loaded.set(key, font);
		this.byId.push(font);
		const vf = this.outlines.has(name) ? null : this.files.find(`${name}.vf`);
		if (vf) font.virtual = this.readVirtual(this.files.read(vf), size);
		return font.id;
	}

	private readVirtual(bytes: Uint8Array, size: number): VirtualFont {
		const r = new ByteReader(bytes);
		// the preamble: its identification, a comment, a checksum and the design size
		r.at = 2;
		r.take(r.unsigned(1));
		r.at += 8;
		const fonts = new Map<number, number>();
		const packets = new Map<number, Uint8Array>();
		let first = 0;
		for (let op = r.unsigned(1); op !== 248 && r.at < bytes.length; op = r.unsigned(1)) {
			if (op >= 243 && op <= 246) {
				const { number, name, scaled } = readFontDefinition(r, op - 242);
				if (!fonts.size) first = number;
				fonts.set(number, this.load(name, Math.round((scaled * size) / FIX)));
			} else {
				const length = op === 242 ? r.unsigned(4) : op;
				const code = r.unsigned(op === 242 ? 4 : 1);
				r.at += op === 242 ? 4 : 3;
				packets.set(code, r.take(length));
			}
		}
		return { fonts, first, packets };
	}

	/** sets a glyph, a virtual one as the glyphs and rules it is made of, and gives its width */
	set(id: number, code: number, h: number, v: number, emit: (event: DviEvent) => void): number {
		const font = this.byId[id];
		if (!font) return 0;
		const packet = font.virtual?.packets.get(code);
		if (!font.virtual || !packet) {
			this.used.add(id);
			emit({ kind: 'glyph', x: h, y: v, font: id, code });
		} else {
			const { fonts, first } = font.virtual;
			runDvi(new ByteReader(packet), {
				length: (raw) => (raw * font.size) / FIX,
				font: first,
				start: { h, v },
				defineFont() {},
				setGlyph: (number, inner, x, y) => this.set(fonts.get(number) ?? -1, inner, x, y, emit),
				emit
			});
		}
		return (font.widths.get(code) ?? 0) * font.size;
	}

	/** the fonts set since the last call, with the outlines the page draws them from */
	takeUsed(): EngineFont[] {
		const fonts = [...this.used].map((id) => this.byId[id]);
		this.used = new Set();
		return fonts.map(({ id, name, size }) => {
			const entry = this.outlines.get(name);
			const pfb = entry && this.files.find(entry.pfb);
			const t1 = pfb ? { pfb, enc: entry.enc && this.files.find(entry.enc) } : undefined;
			return { id, name, file: '', size: size / SP, harf: false, ...(t1 && { t1 }) };
		});
	}
}
