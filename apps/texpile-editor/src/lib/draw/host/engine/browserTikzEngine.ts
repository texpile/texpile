// a web guest's figures are drawn by TeX in the page, from the shared folder's files
import { browserEngine } from '$lib/browserTex/browserEngine';
import { learnedFiles, learnFiles } from '$lib/browserTex/learnedFiles';
import type { BrowserTexEngine } from '$lib/browserTex/texEngines';
import type { ProjectFiles } from '$lib/browserTex/warmTex';
import type { FigureReply, FigureRequest } from '$lib/browserTex/draw/figure.worker';
import type { FigureEngine } from '$lib/draw/editor/provider/figureEngine';
import { FigureWorker } from './figureWorker';
import { filesBeside, sameFiles } from './figureFiles';

type Asked = FigureRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

const sent = new Map<BrowserTexEngine, ProjectFiles>();

function runName(engine: BrowserTexEngine): string {
	return `figures:${engine}`;
}

const tex = new FigureWorker<Asked, FigureReply>(
	'TeX',
	() => new Worker(new URL('../../../browserTex/draw/figure.worker.ts', import.meta.url), { type: 'module' }),
	() => sent.clear(),
	({ engine }, reply) => learnFiles(runName(engine), reply.missed ?? [])
);

export function stopBrowserTikz(): void {
	tex.stop();
}

/** `path` is the file the picture is in: its text changes with every edit and the picture is sent apart from it */
export function browserTikzEngine(where: { path: string; preamble: () => Promise<string> }): FigureEngine {
	let engine = browserEngine();
	return {
		render: async (picture) => {
			const preamble = await where.preamble();
			const files = await filesBeside(where.path);
			engine = browserEngine();
			const had = sent.get(engine);
			const fresh = !had || !sameFiles(files, had);
			if (fresh) sent.set(engine, files);
			return tex.ask({ engine, job: { preamble, picture, files: fresh ? files : null, learned: learnedFiles(runName(engine)) } });
		},
		readFont: async (path) => {
			const bytes = (await tex.ask({ engine, font: path })) as Uint8Array;
			return bytes.slice().buffer as ArrayBuffer;
		},
		reset: stopBrowserTikz
	};
}
