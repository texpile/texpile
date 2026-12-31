// worker entry: the compile of a Typst main file
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import type { ProjectFiles } from '$lib/browserTex/warmTex';
import { TypstCompiler, type TypstProblem } from './typstCompiler';

export type TypstCompileRequest = { main: string; files: ProjectFiles };
export type TypstCompileReply = { pdf: Uint8Array | null; problems: TypstProblem[] } | { failure: string };

let warm: Promise<TypstCompiler> | null = null;

function tell(news: CompileNews): void {
	self.postMessage({ news });
}

async function compile({ main, files }: TypstCompileRequest): Promise<TypstCompileReply> {
	warm ??= TypstCompiler.start((received) => tell({ received }));
	const compiler = await warm;
	tell({ step: 'typeset' });
	const { result, problems } = compiler.compile(main, files, 'pdf');
	return { pdf: result, problems };
}

self.onmessage = async (e: MessageEvent<TypstCompileRequest>) => {
	try {
		const reply = await compile(e.data);
		self.postMessage(reply, { transfer: 'pdf' in reply && reply.pdf ? [reply.pdf.buffer] : [] });
	} catch (err) {
		self.postMessage({ failure: err instanceof Error ? err.message : String(err) } satisfies TypstCompileReply);
	}
};
