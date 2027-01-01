// a web guest whose host is away compiles the main file in the browser, with LaTeX or Typst
import { collabGuest } from '../guestStore.svelte';
import type { CompiledHere } from '../guestPdf.svelte';
import { demoMain } from '$lib/demo/demoMainFile.svelte';
import { inDemo } from '$lib/demo/inDemo';
import { toaster } from '$lib/modals/toaster-svelte';
import { typstPreviewPaused } from '$lib/languages/typst/preview/previewPause';
import { mainFile } from '$lib/workspace/workspaceStore';
import { m } from '$lib/paraglide/messages';
import { parseCompileDiagnosticsInWorker } from '$lib/compileLog/parseInWorker';
import type { LogEntry } from '$lib/compileLog/types';
import type { SharedDiagnostic } from '../editSession';
import { SyncTexData } from '$lib/browserTex/syncTexData';
import { CompileProgress, type CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { browserEngine } from '$lib/browserTex/engine/browserEngine.svelte';
import { ENGINE_NAMES, engineWanted } from '$lib/browserTex/engine/engineNames';
import { learnedFiles, learnFiles } from '$lib/browserTex/learnedFiles';
import { PROJECT_ROOT, type ProjectFiles } from '$lib/browserTex/warmTex';
import type { TexCompileReply, TexCompileRequest } from '$lib/browserTex/tex.worker';
import type { TypstCompileReply, TypstCompileRequest } from '$lib/browserTypst/typst.worker';
import type { TypstProblem } from '$lib/browserTypst/typstCompiler';
import { typstProblemLine, typstProblemText } from '$lib/browserTypst/typstProblemText';

// what LaTeX or Typst can include; the host's other binaries stay out of the worker
const INCLUDED = /\.(png|jpe?g|pdf|jbig2|eps|gif|webp|svg|otf|ttf|ttc|pfb)$/i;

function runName(main: string): string {
	return `${collabGuest.folderName}/${main}`;
}

/** the log's paths are relative to the worker's project folder, as the manifest's are */
export function sharedDiagnosticsOf(entries: LogEntry[]): SharedDiagnostic[] {
	return entries
		.filter((e) => e.level !== 'info')
		.map((e) => ({
			file: (e.file ?? '').replace(/^(\/project\/|\.\/)/, ''),
			line: e.line,
			lineEnd: e.lineEnd,
			level: e.level as SharedDiagnostic['level'],
			message: e.message,
			hint: e.hint,
			column: e.column,
			anchorText: e.anchorText,
			command: e.command
		}));
}

function sharedTypstProblems(problems: TypstProblem[]): SharedDiagnostic[] {
	return problems.map((p) => ({
		// a package's own file is not one of the project's
		file: p.package ? '' : p.path.replace(/^\//, ''),
		line: p.package ? undefined : typstProblemLine(p),
		level: p.severity === 'error' ? 'error' : 'warning',
		message: typstProblemText(p)
	}));
}

/** the shared folder as the compiler reads it: every text as it is now, and the images */
export async function projectFiles(): Promise<ProjectFiles> {
	const files: ProjectFiles = {};
	await Promise.all(
		collabGuest.files.map(async (f) => {
			if (f.kind === 'text') {
				const text = collabGuest.ytextFor(f.rel);
				if (text) files[f.rel] = text.toString();
			} else if (INCLUDED.test(f.rel)) {
				const cached = await collabGuest.cachedFile(f.rel);
				const bytes = cached ?? (collabGuest.hostOnline ? await collabGuest.fetchFile(f.rel) : null);
				if (bytes) files[f.rel] = bytes;
			}
		})
	);
	return files;
}

/** nobody else compiles for this page: the demo, and a shared project, which has no host */
export function compilesAlone(): boolean {
	return __WEB__ && (inDemo || collabGuest.cloud);
}

/** a web guest of a session compiles for itself while the host is away */
export function guestCompilesHere(): boolean {
	return compilesAlone() || (__WEB__ && !collabGuest.hostOnline);
}

export function isTypst(rel: string | null): boolean {
	return !!rel && /\.typ$/i.test(rel);
}

/** the host's main file, else the first file that starts a document */
export function mainOfProject(): string | null {
	const opened = demoMain.opened;
	if (inDemo && !demoMain.chosen && opened && collabGuest.files.some((f) => f.rel === opened)) return opened;
	if (mainFile.current) return mainFile.current;
	const tex = collabGuest.files.filter((f) => f.kind === 'text' && f.rel.endsWith('.tex'));
	const document = tex.find((f) => collabGuest.ytextFor(f.rel)?.toString().includes('\\documentclass'));
	return (document ?? collabGuest.files.find((f) => f.kind === 'text' && isTypst(f.rel)))?.rel ?? null;
}

type Failed = { failure: string };

/** a compiler's worker, started for its first compile and kept warm */
class CompileWorker<Request, Reply extends object> {
	private worker: Worker | null = null;
	/** answers the compile in flight; null when Stop ended it */
	private settle: ((reply: Reply | null) => void) | null = null;

	constructor(
		private readonly start: () => Worker,
		private readonly tell: (news: CompileNews) => void
	) {}

	get started(): boolean {
		return this.worker !== null;
	}

	ask(request: Request): Promise<Reply | Failed | null> {
		this.worker ??= this.start();
		const worker = this.worker;
		const reply = new Promise<Reply | Failed | null>((resolve) => {
			this.settle = resolve;
			worker.onmessage = (e: MessageEvent<Reply | Failed | { news: CompileNews }>) => {
				if ('news' in e.data) return this.tell(e.data.news);
				// an engine that crashed stays unusable
				if ('failure' in e.data) this.discard();
				resolve(e.data);
			};
			worker.onerror = (e) => {
				this.discard();
				resolve({ failure: e.message });
			};
		});
		worker.postMessage(request);
		return reply.finally(() => (this.settle = null));
	}

	stop(): void {
		if (!this.settle) return;
		this.discard();
		this.settle(null);
	}

	private discard(): void {
		this.worker?.terminate();
		this.worker = null;
	}
}

function compiledFrom(files: ProjectFiles, synctex: string): CompiledHere {
	const texts = Object.fromEntries(Object.entries(files).filter((f): f is [string, string] => typeof f[1] === 'string'));
	return { syncTex: new SyncTexData(synctex, PROJECT_ROOT), texts };
}

function shareProblems(log: SharedDiagnostic[]): void {
	const intel = collabGuest.compileIntel;
	collabGuest.compileIntel = { auxNumbers: intel?.auxNumbers ?? {}, auxPages: intel?.auxPages ?? {}, log };
}

function reportFailure(reply: Failed): void {
	toaster.error({ title: m.compile_tool_missing_title(), description: reply.failure });
}

class BrowserCompile {
	compiling = $state(false);
	/** the steps of the running compile, for the wait with no PDF on the pane */
	readonly progress = new CompileProgress();
	private readonly tell = (news: CompileNews) => this.progress.tell(news);
	private busy = false;
	private typedMeanwhile = false;
	/** the main file whose PDF is on the pane */
	private shown: string | null = null;
	private readonly made = new Map<string, { pdf: Uint8Array; compiled: CompiledHere }>();
	private readonly tex = new CompileWorker<TexCompileRequest, TexCompileReply>(
		() => new Worker(new URL('../../browserTex/tex.worker.ts', import.meta.url), { type: 'module' }),
		this.tell
	);
	private readonly typst = new CompileWorker<TypstCompileRequest, TypstCompileReply>(
		() => new Worker(new URL('../../browserTypst/typst.worker.ts', import.meta.url), { type: 'module' }),
		this.tell
	);

	/** quiet for a compile the typing asked for: no Stop button, and a file that does not compile yet is no news */
	async run(quiet = false): Promise<void> {
		const main = mainOfProject();
		if (this.busy || !main) return;
		this.busy = true;
		this.compiling = !quiet;
		const { started } = isTypst(main) ? this.typst : this.tex;
		// a warm Typst is done before a card is worth reading
		if (!quiet && !(started && isTypst(main))) this.progress.begin(started ? 'typeset' : 'download');
		try {
			const files = await projectFiles();
			if (isTypst(main)) await this.runTypst(main, files, quiet);
			else await this.runTex(main, files);
		} finally {
			this.busy = this.compiling = false;
			this.progress.end();
		}
		if (!this.typedMeanwhile) return;
		this.typedMeanwhile = false;
		await this.runLive();
	}

	async runLive(): Promise<void> {
		const main = mainOfProject();
		if (!isTypst(main) || typstPreviewPaused.current) return;
		if (this.busy) this.typedMeanwhile = true;
		else await this.run(this.shown === main);
	}

	show(main: string, pdf: Uint8Array, compiled: CompiledHere): void {
		if (inDemo) this.made.set(main, { pdf, compiled });
		// the visitor opened another document while this one compiled
		if (inDemo && this.shown && mainOfProject() !== main) return;
		this.shown = main;
		collabGuest.pdfCopy.show(pdf, compiled);
		collabGuest.pdfName = main.replace(/^.*\//, '').replace(/\.(tex|typ)$/, '.pdf');
	}

	/** back to a document that was compiled before */
	showAgain(main: string): void {
		const made = this.made.get(main);
		if (made && this.shown !== main) this.show(main, made.pdf, made.compiled);
	}

	private async runTypst(main: string, files: ProjectFiles, quiet: boolean): Promise<void> {
		const reply = await this.typst.ask({ main, files });
		if (!reply) return;
		if ('failure' in reply) {
			typstPreviewPaused.current = true;
			return reportFailure(reply);
		}
		if (reply.pdf) this.show(main, reply.pdf, compiledFrom(files, ''));
		shareProblems(sharedTypstProblems(reply.problems));
		if (!reply.pdf && !quiet) toaster.error({ title: m.compile_no_output_title() });
	}

	private async runTex(main: string, files: ProjectFiles): Promise<void> {
		const engine = browserEngine();
		const run = `${engine}:${runName(main)}`;
		const reply = await this.tex.ask({ engine, main, files, learned: learnedFiles(run) });
		if (!reply) return;
		if ('failure' in reply) return reportFailure(reply);
		learnFiles(run, reply.missed);
		if (reply.pdf) this.show(main, reply.pdf, compiledFrom(files, reply.synctex ?? ''));
		const parsed = await parseCompileDiagnosticsInWorker(reply.log, reply.blg, null, engine);
		shareProblems(sharedDiagnosticsOf(parsed.entries));
		const wanted = engineWanted(reply.log);
		if (reply.installFailure) toaster.error({ title: m.draft_file_install_failed(reply.installFailure) });
		else if (wanted) toaster.warning({ title: m.session_browser_compile_engine({ engine: ENGINE_NAMES[wanted] }) });
		else if (reply.needsBiber) toaster.warning({ title: m.session_browser_compile_biber() });
		else if (!reply.pdf) toaster.error({ title: m.compile_no_output_title() });
	}

	stop(): void {
		this.tex.stop();
		this.typst.stop();
	}
}

export const browserCompile = new BrowserCompile();
