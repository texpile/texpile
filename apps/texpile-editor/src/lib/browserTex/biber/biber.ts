// biber for biblatex papers: Perl as WebAssembly with the Perl files of the desktop's biber, downloaded for the first
// paper that loads biblatex
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { WasmProgram } from '../engine/wasmProgram';
import { EngineDownload } from '../engineDownload';
import { filesLoaded, type TexManifest } from '../texManifest';
import { TEXLIVE_WEB_URL } from '../texliveWebRelease';
import { unpackBundle, type BundledFile } from '../texTree';

type PerlFs = {
	mkdirTree(path: string): void;
	writeFile(path: string, bytes: Uint8Array | string, opts?: { canOwn: boolean }): void;
	readFile(path: string, opts: { encoding: 'utf8' }): string;
	analyzePath(path: string): { exists: boolean };
	chdir(path: string): void;
};

type Perl = { FS: PerlFs; ENV: Record<string, string>; callMain(args: string[]): number };
type Downloaded = { program: WasmProgram<Perl>; files: BundledFile[] };

export type BiberResult = { bbl: string | null; blg: string | null };

const FILES = `${TEXLIVE_WEB_URL}biber.bundle`;
const PROJECT = '/project';
const ENV = {
	// the same order of a hash's keys every run
	PERL_HASH_SEED: '0',
	LANG: 'C.UTF-8',
	HOME: '/'
};

function folderOf(path: string): string {
	return path.slice(0, path.lastIndexOf('/'));
}

/** the sources load biblatex, which leaves the bibliography to biber */
export function usesBiber(sources: string[]): boolean {
	return sources.flatMap(filesLoaded).includes('biblatex.sty') && !sources.some((text) => /\bbackend\s*=\s*bibtex/.test(text));
}

export class Biber {
	private downloaded: Promise<Downloaded> | null = null;
	private arrived = false;
	/** a compile has nothing left to do before it is here */
	private awaited = false;

	constructor(
		private readonly size: TexManifest['biber'],
		private readonly tell: (news: CompileNews) => void
	) {}

	download(): Promise<Downloaded> {
		this.downloaded ??= this.fetchAll().catch((err: unknown) => {
			// tried again at the next compile
			this.downloaded = null;
			throw err;
		});
		return this.downloaded;
	}

	async ready(): Promise<void> {
		if (this.arrived) return;
		this.awaited = true;
		this.tell({ installing: 'biber', received: 0 });
		await this.download();
	}

	private async fetchAll(): Promise<Downloaded> {
		const download = new EngineDownload((received) => this.awaited && this.tell({ received }));
		download.expect(this.size.program + this.size.files);
		const [program, files] = await Promise.all([WasmProgram.fetch<Perl>('biber', download), download.bytes(FILES).then(unpackBundle)]);
		this.arrived = true;
		return { program, files };
	}

	/** `job`.bbl from `job`.bcf and the .bib files among `files`, each by its path in the project */
	async run(job: string, files: Map<string, Uint8Array>): Promise<BiberResult> {
		const { program, files: perlFiles } = await this.download();
		const perl = await program.start('/perl/bin/perl', ENV);
		const { FS } = perl;
		for (const [path, bytes] of perlFiles) {
			FS.mkdirTree(folderOf(`/perl/${path}`));
			FS.writeFile(`/perl/${path}`, bytes, { canOwn: true });
		}
		FS.mkdirTree(PROJECT);
		for (const [path, bytes] of files) {
			FS.mkdirTree(folderOf(`${PROJECT}/${path}`));
			FS.writeFile(`${PROJECT}/${path}`, bytes);
		}
		FS.chdir(PROJECT);
		perl.callMain(['/perl/bin/biber', job]);
		const [bbl, blg] = [`${job}.bbl`, `${job}.blg`].map((made) =>
			FS.analyzePath(made).exists ? FS.readFile(made, { encoding: 'utf8' }) : null
		);
		return { bbl, blg };
	}
}
