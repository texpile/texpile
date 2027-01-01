// TeX Live in the engine's memory file system: every file starts as an empty placeholder of its real size and is
// filled from its bundle, ahead of the run where the sources say so, else synchronously on its first open
import type { EngineDownload } from './engineDownload';
import { TEXLIVE_FILE_TIME } from './engine/texEngines';
import { bundlesLoaded, bundleSize, bundleUrl, type TexManifest } from './texManifest';

export const TEXLIVE_ROOT = '/texlive/';
const FILE_LIST = 'texmf-dist/ls-R';
const FONT_FOLDER = /^\/texlive\/texmf-dist\/fonts\/(opentype|truetype)(\/|$)/;
const FONT_MAP = 'texmf-var/fonts/map/pdftex/updmap/pdftex.map';

/** the part of Emscripten's FS the tree uses */
export type EngineFs = {
	writeFile(path: string, bytes: Uint8Array | string): void;
	readFile(path: string, opts?: { encoding: 'utf8' }): Uint8Array & string;
	mkdir(path: string): void;
	unlink(path: string): void;
	readdir(path: string): string[];
	isDir(mode: number): boolean;
	stat(path: string): { mode: number };
	utime(path: string, atime: number, mtime: number): void;
	analyzePath(path: string): { exists: boolean };
	lookupPath(path: string): { node: { usedBytes: number } };
	chdir(path: string): void;
	cwd(): string;
	open: (path: unknown, ...rest: unknown[]) => unknown;
};

type Holder = string | number;

export type BundledFile = [path: string, content: Uint8Array];

export function unpackBundle(bytes: Uint8Array): BundledFile[] {
	const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
	const list = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as [string, number][];
	let at = 4 + length;
	return list.map(([path, size]) => [path, bytes.subarray(at, (at += size))]);
}

function fetchNow(url: string, range?: string): Uint8Array {
	const xhr = new XMLHttpRequest();
	xhr.open('GET', url, false);
	xhr.responseType = 'arraybuffer';
	if (range) xhr.setRequestHeader('Range', range);
	xhr.send();
	if (xhr.status !== 200 && xhr.status !== 206) throw new Error(`${url}: ${xhr.status}`);
	return new Uint8Array(xhr.response as ArrayBuffer);
}

export class TexTree {
	private waiting = new Map<string, Holder>();
	private loaded = new Set<string>();
	private readonly made = new Set(['/']);
	private byName: Map<string, string> | null = null;
	/** files the last run opened before they arrived, for the next compile to fetch ahead */
	missed: string[] = [];

	constructor(
		private readonly fs: EngineFs,
		private readonly manifest: TexManifest,
		private readonly base: string,
		private readonly engineBundle: string,
		private readonly download: EngineDownload
	) {
		for (const [path, [size, holder]] of Object.entries(manifest.files)) {
			const full = TEXLIVE_ROOT + path;
			this.makeDir(full.slice(0, full.lastIndexOf('/')));
			fs.writeFile(full, new Uint8Array(0));
			// kpathsea reads the size before the first open
			this.fs.lookupPath(full).node.usedBytes = size;
			fs.utime(full, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
			this.waiting.set(full, holder);
		}
		// XeTeX's list of font names holds for folders as old as when it was made
		for (const dir of this.made) if (FONT_FOLDER.test(dir)) fs.utime(dir, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
		const open = fs.open;
		this.fs.open = (path: unknown, ...rest: unknown[]) => {
			if (typeof path === 'string') this.fillNow(path.startsWith('/') ? path : `${fs.cwd()}/${path}`);
			return open.call(fs, path, ...rest);
		};
	}

	private makeDir(dir: string): void {
		if (this.made.has(dir)) return;
		this.makeDir(dir.slice(0, dir.lastIndexOf('/')) || '/');
		if (!this.fs.analyzePath(dir).exists) this.fs.mkdir(dir);
		this.made.add(dir);
	}

	/** where a file with this name is, as kpathsea would find it */
	pathOf(name: string): string | null {
		return this.names().get(name) ?? null;
	}

	private names(): Map<string, string> {
		if (!this.byName) {
			this.byName = new Map();
			for (const path of Object.keys(this.manifest.files)) {
				const file = path.slice(path.lastIndexOf('/') + 1);
				if (!this.byName.has(file)) this.byName.set(file, TEXLIVE_ROOT + path);
			}
		}
		return this.byName;
	}

	private glyphRange(path: string): string {
		const [size, offset] = this.manifest.files[path];
		return `bytes=${offset}-${Number(offset) + size - 1}`;
	}

	private place(path: string, bytes: Uint8Array): void {
		const full = TEXLIVE_ROOT + path;
		if (!this.waiting.delete(full)) return;
		this.fs.writeFile(full, bytes);
		this.fs.utime(full, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
	}

	private placeBundle(name: string, bytes: Uint8Array): void {
		this.loaded.add(name);
		for (const [path, content] of unpackBundle(bytes)) this.place(path, content);
	}

	private append(path: string, text: string): void {
		const full = TEXLIVE_ROOT + path;
		this.fs.writeFile(full, this.fs.readFile(full, { encoding: 'utf8' }) + text);
		this.fs.utime(full, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
	}

	/** a package's files as its container holds them, `maps` the font maps it adds */
	install(contained: BundledFile[], maps: string[]): void {
		const folders = new Map<string, string[]>();
		for (const [path, content] of contained) {
			if (path.startsWith('tlpkg/')) continue;
			const inDist = path.replace(/^texmf-dist\//, '');
			const full = `${TEXLIVE_ROOT}texmf-dist/${inDist}`;
			if (this.fs.analyzePath(full).exists) continue;
			const cut = inDist.lastIndexOf('/');
			const [folder, name] = [inDist.slice(0, cut), inDist.slice(cut + 1)];
			this.makeDir(`${TEXLIVE_ROOT}texmf-dist/${folder}`);
			this.fs.writeFile(full, content);
			this.fs.utime(full, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
			if (!this.names().has(name)) this.names().set(name, full);
			folders.set(folder, [...(folders.get(folder) ?? []), name]);
			if (maps.includes(name)) this.append(FONT_MAP, `\n${new TextDecoder('latin1').decode(content)}`);
		}
		// kpathsea looks a file up in this list alone
		for (const [folder, files] of folders) this.append(FILE_LIST, `\n./${folder}:\n${files.join('\n')}\n`);
	}

	private fillNow(full: string): void {
		const holder = this.waiting.get(full);
		if (holder === undefined) return;
		const path = full.slice(TEXLIVE_ROOT.length);
		this.missed.push(path);
		if (typeof holder === 'number') this.place(path, fetchNow(`${this.base}glyphs.pack`, this.glyphRange(path)));
		else this.placeBundle(holder, fetchNow(bundleUrl(holder, this.base)));
	}

	/** the core, the engine's own bundles, the bundles the sources load and the files earlier runs missed, in parallel */
	async prefetch(sources: string[], learned: string[]): Promise<void> {
		const bundles = new Set(bundlesLoaded(sources, this.manifest, this.engineBundle));
		const glyphs: string[] = [];
		for (const path of learned) {
			const holder = this.waiting.get(TEXLIVE_ROOT + path);
			if (typeof holder === 'number') glyphs.push(path);
			else if (holder !== undefined) bundles.add(holder);
		}
		this.missed = [];
		const wanted = [...bundles].filter((name) => !this.loaded.has(name));
		for (const name of wanted) this.download.begin(bundleUrl(name, this.base), bundleSize(name, this.manifest));
		for (const path of glyphs) this.download.expect(this.manifest.files[path][0]);
		await Promise.all([
			...wanted.map(async (name) => this.placeBundle(name, await this.download.bytes(bundleUrl(name, this.base)))),
			...glyphs.map(async (path) => this.place(path, await this.download.bytes(`${this.base}glyphs.pack`, this.glyphRange(path))))
		]);
	}
}
