// a web guest's figures are drawn by TeX in the page, from the shared folder's files
import { engineFor } from '$lib/browserTex/engineFor';
import { learnedFiles, learnFiles } from '$lib/browserTex/learnedFiles';
import type { BrowserTexEngine } from '$lib/browserTex/texEngines';
import type { ProjectFiles } from '$lib/browserTex/warmTex';
import type { FigureReply, FigureRequest } from '$lib/browserTex/draw/figure.worker';
import { projectFiles } from '$lib/collab/compile/browserCompile.svelte';
import type { FigureEngine } from '$lib/draw/editor/provider/figureEngine';

// the first figure waits for TeX Live's files; a picture that runs on after that is stuck
const STUCK_MS = 120_000;

type Asked = FigureRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

let worker: Worker | null = null;
let asked = 0;
const sent = new Map<BrowserTexEngine, ProjectFiles>();
const waiting = new Map<number, { engine: BrowserTexEngine; resolve: (answer: unknown) => void; reject: (reason: Error) => void }>();

function runName(engine: BrowserTexEngine): string {
	return `figures:${engine}`;
}

export function stopBrowserFigures(reason = 'The figure engine stopped.'): void {
	worker?.terminate();
	worker = null;
	sent.clear();
	for (const { reject } of waiting.values()) reject(new Error(reason));
	waiting.clear();
}

function startWorker(): Worker {
	const made = new Worker(new URL('../../../browserTex/draw/figure.worker.ts', import.meta.url), { type: 'module' });
	made.onmessage = (e: MessageEvent<FigureReply>) => {
		const reply = e.data;
		const asker = waiting.get(reply.id);
		waiting.delete(reply.id);
		if (asker) learnFiles(runName(asker.engine), reply.missed ?? []);
		if ('answer' in reply) return asker?.resolve(reply.answer);
		// the worker starts a new engine after a failure, with an empty folder
		sent.clear();
		asker?.reject(new Error(reply.failure));
	};
	made.onerror = (e) => stopBrowserFigures(e.message);
	return made;
}

function ask(request: Asked): Promise<unknown> {
	worker ??= startWorker();
	const id = ++asked;
	const answer = new Promise<unknown>((resolve, reject) => waiting.set(id, { engine: request.engine, resolve, reject }));
	const timer = setTimeout(() => stopBrowserFigures(`TeX did not finish this picture within ${STUCK_MS / 1000} seconds.`), STUCK_MS);
	worker.postMessage({ id, ...request });
	return answer.finally(() => clearTimeout(timer));
}

function sameFiles(a: ProjectFiles, b: ProjectFiles): boolean {
	const names = Object.keys(a);
	return (
		names.length === Object.keys(b).length &&
		names.every((name) => (typeof a[name] === 'string' ? a[name] === b[name] : a[name].length === b[name]?.length))
	);
}

/** `path` is the file the picture is in: its text changes with every edit and the picture is sent apart from it */
export function browserTikzEngine(where: { path: string; preamble: () => Promise<string> }): FigureEngine {
	let engine: BrowserTexEngine = 'pdflatex';
	return {
		render: async (picture) => {
			const preamble = await where.preamble();
			const { [where.path]: _own, ...files } = await projectFiles();
			engine = await engineFor(where.path, { ...files, [where.path]: preamble });
			const had = sent.get(engine);
			const fresh = !had || !sameFiles(files, had);
			if (fresh) sent.set(engine, files);
			return ask({ engine, job: { preamble, picture, files: fresh ? files : null, learned: learnedFiles(runName(engine)) } });
		},
		readFont: async (path) => {
			const bytes = (await ask({ engine, font: path })) as Uint8Array;
			return bytes.slice().buffer as ArrayBuffer;
		},
		reset: () => stopBrowserFigures()
	};
}
