// worker entry: pdfLaTeX in the browser, one engine kept warm for every compile of the session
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

async function compile(request: TexCompileRequest): Promise<TexCompileReply> {
	warm ??= WarmTex.start().then((tex) => ({ tex, runner: new TexRunner(tex) }));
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
		// an aborted engine stays aborted
		warm = null;
		self.postMessage({ failure: err instanceof Error ? err.message : String(err) } satisfies TexCompileReply);
	}
};
