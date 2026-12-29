// worker entry: pdfLaTeX in the browser, one engine kept warm for every compile of the session
import { terminalNotes } from '../../../../../electron/src/draft/terminalNotes';
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { EngineDownload } from './engineDownload';
import { TexRunner, type TexRunResult } from './texRunner';
import { texSources, WarmTex, type ProjectFiles } from './warmTex';

export type TexCompileRequest = {
	main: string;
	files: ProjectFiles;
	/** TeX Live files earlier compiles of this project missed */
	learned: string[];
};

export type TexCompileReply = (TexRunResult & { missed: string[] }) | { failure: string };

type Warm = { tex: WarmTex; runner: TexRunner };
let warm: Promise<Warm> | null = null;

function tell(news: CompileNews): void {
	self.postMessage({ news });
}

function said(line: string): void {
	const notes = terminalNotes(line);
	if (notes.length) tell({ notes });
}

async function start(): Promise<Warm> {
	const tex = await WarmTex.start({ said, download: new EngineDownload((received) => tell({ received })) });
	return { tex, runner: new TexRunner(tex, tell) };
}

async function compile(request: TexCompileRequest): Promise<TexCompileReply> {
	warm ??= start();
	const { tex, runner } = await warm;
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
