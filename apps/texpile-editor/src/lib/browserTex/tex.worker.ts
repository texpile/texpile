// worker entry: LaTeX in the browser, one engine kept warm for every compile of the session
import { terminalNotes } from '../../../../../electron/src/draft/terminalNotes';
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { EngineDownload } from './engineDownload';
import type { BrowserTexEngine } from './texEngines';
import { TexRunner, type TexRunResult } from './texRunner';
import { texSources, WarmTex, type ProjectFiles } from './warmTex';

export type TexCompileRequest = {
	engine: BrowserTexEngine;
	main: string;
	files: ProjectFiles;
	/** TeX Live files earlier compiles of this project missed */
	learned: string[];
};

export type TexCompileReply = (TexRunResult & { missed: string[] }) | { failure: string };

type Warm = { tex: WarmTex; runner: TexRunner };
let warm: { engine: BrowserTexEngine; started: Promise<Warm> } | null = null;

function tell(news: CompileNews): void {
	self.postMessage({ news });
}

function said(line: string): void {
	const notes = terminalNotes(line);
	if (notes.length) tell({ notes });
}

async function start(name: BrowserTexEngine): Promise<Warm> {
	const tex = await WarmTex.start({ name, said, download: new EngineDownload((received) => tell({ received })) });
	return { tex, runner: new TexRunner(tex, tell) };
}

async function compile(request: TexCompileRequest): Promise<TexCompileReply> {
	if (warm?.engine !== request.engine) warm = { engine: request.engine, started: start(request.engine) };
	const { tex, runner } = await warm.started.catch((err: unknown) => {
		// a download that failed is tried again at the next compile
		warm = null;
		throw err;
	});
	tex.writeProject(request.files);
	await tex.tree.prefetch(texSources(request.files), request.learned);
	return { ...runner.compile(request.main), missed: tex.tree.missed };
}

self.onmessage = async (e: MessageEvent<TexCompileRequest>) => {
	try {
		const reply = await compile(e.data);
		self.postMessage(reply, { transfer: 'pdf' in reply && reply.pdf ? [reply.pdf.buffer] : [] });
	} catch (err) {
		self.postMessage({ failure: err instanceof Error ? err.message : String(err) } satisfies TexCompileReply);
	}
};
