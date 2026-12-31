// worker entry: LaTeX in the browser, one engine kept warm for every compile of the session
import { terminalNotes } from '../../../../../electron/src/draft/terminalNotes';
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import type { BrowserTexEngine } from './texEngines';
import type { InstallFailure } from './packages/packageInstaller';
import { TexRunner, type TexRunResult } from './texRunner';
import { texSources, WarmTex, type ProjectFiles } from './warmTex';

export type TexCompileRequest = {
	engine: BrowserTexEngine;
	main: string;
	files: ProjectFiles;
	/** TeX Live files earlier compiles of this project missed */
	learned: string[];
};

export type TexCompileReply = (TexRunResult & { missed: string[]; installFailure: InstallFailure | null }) | { failure: string };

type Warm = { tex: WarmTex; runner: TexRunner };
let warm: { engine: BrowserTexEngine; started: Promise<Warm> } | null = null;

function tell(news: CompileNews): void {
	self.postMessage({ news });
}

function said(line: string): void {
	const notes = terminalNotes(line);
	if (notes.length) tell({ notes });
}

async function start(name: BrowserTexEngine, sources: string[]): Promise<Warm> {
	const tex = await WarmTex.start({ name, said, tell, sources });
	return { tex, runner: new TexRunner(tex, tell) };
}

async function compile(request: TexCompileRequest): Promise<TexCompileReply> {
	const sources = texSources(request.files);
	if (warm?.engine !== request.engine) warm = { engine: request.engine, started: start(request.engine, sources) };
	const { tex, runner } = await warm.started.catch((err: unknown) => {
		// a download that failed is tried again at the next compile
		warm = null;
		throw err;
	});
	tex.writeProject(request.files);
	await tex.prepare(sources, request.learned);
	let result = runner.compile(request.main);
	while (await tex.packages.installFor(result.log)) result = runner.compile(request.main);
	return { ...result, missed: tex.missed(), installFailure: tex.packages.failure };
}

self.onmessage = async (e: MessageEvent<TexCompileRequest>) => {
	try {
		const reply = await compile(e.data);
		self.postMessage(reply, { transfer: 'pdf' in reply && reply.pdf ? [reply.pdf.buffer] : [] });
	} catch (err) {
		self.postMessage({ failure: err instanceof Error ? err.message : String(err) } satisfies TexCompileReply);
	}
};
