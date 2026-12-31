// luaotfload turns a font into its own tables on first use, 2 to 3 s for each file of a large family: the browser keeps
// them for the project's next visit
import { TEXLIVE_VERSION } from '../../../../../../electron/src/texlive/texliveRelease';
import { TEXLIVE_FILE_TIME } from '../engine/texEngines';
import { TEXLIVE_ROOT, type EngineFs } from '../texTree';

const FOLDER = 'texmf-var/luatex-cache/generic/fonts/otl';
const STORE = `texpile:fontCaches:${TEXLIVE_VERSION}`;

function through(bytes: Uint8Array, change: CompressionStream | DecompressionStream): Response {
	return new Response(new Response(bytes as Uint8Array<ArrayBuffer>).body!.pipeThrough(change));
}

export class FontCaches {
	private known: Set<string>;

	constructor(private readonly fs: EngineFs) {
		this.known = new Set(this.present());
	}

	// the .luc beside each is this build's bytecode, and luaotfload makes do with the .lua
	private present(): string[] {
		if (!this.fs.analyzePath(TEXLIVE_ROOT + FOLDER).exists) return [];
		return this.fs.readdir(TEXLIVE_ROOT + FOLDER).filter((name) => name.endsWith('.lua'));
	}

	/** stores what the last run made; gives the paths for the next visit to restore */
	keepNew(): string[] {
		const made = this.present().filter((name) => !this.known.has(name));
		for (const name of made) {
			this.known.add(name);
			// a browser that stores nothing makes them again
			this.keep(name).catch(() => {});
		}
		return made.map((name) => `${FOLDER}/${name}`);
	}

	async restore(paths: string[]): Promise<void> {
		const wanted = paths.filter((path) => path.startsWith(`${FOLDER}/`) && !this.known.has(path.slice(FOLDER.length + 1)));
		if (!wanted.length) return;
		const store = await caches.open(STORE);
		await Promise.all(
			wanted.map(async (path) => {
				const kept = await store.match(`/${path}`);
				if (!kept) return;
				const bytes = await through(new Uint8Array(await kept.arrayBuffer()), new DecompressionStream('gzip')).arrayBuffer();
				this.fs.writeFile(TEXLIVE_ROOT + path, new Uint8Array(bytes));
				this.fs.utime(TEXLIVE_ROOT + path, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
				this.known.add(path.slice(FOLDER.length + 1));
			})
		);
	}

	private async keep(name: string): Promise<void> {
		const packed = await through(this.fs.readFile(`${TEXLIVE_ROOT}${FOLDER}/${name}`), new CompressionStream('gzip')).arrayBuffer();
		await (await caches.open(STORE)).put(`/${FOLDER}/${name}`, new Response(packed));
	}
}
