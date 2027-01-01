// worker entry: the figure editor's own TeX, apart from the compile's so that a drawing never waits for a paper
import type { EngineResult } from '$lib/draw/tikz/tikzResult';
import type { FigureTexEngine } from '../engine/browserEngine.svelte';
import { PROJECT_ROOT, WarmTex } from '../warmTex';
import type { FigureDrawing, FigureJob } from './figureDrawing';
import { FigureLua } from './figureLua';
import { FigureTex } from './figureTex';

export type FigureRequest = { id: number; engine: FigureTexEngine } & ({ job: FigureJob } | { font: string });
export type FigureReply = { id: number; missed?: string[] } & ({ answer: unknown } | { failure: string });

type Warm = { tex: WarmTex; figure: FigureDrawing };
const warm = new Map<FigureTexEngine, Promise<Warm>>();
let turn: Promise<void> = Promise.resolve();

async function start(name: FigureTexEngine, learned: string[]): Promise<Warm> {
	const tex = await WarmTex.start({ name, env: { TEXINPUTS: `${PROJECT_ROOT}:` } });
	return { tex, figure: name === 'lualatex' ? new FigureLua(tex) : await FigureTex.start(tex, learned) };
}

/** draws again for as long as TeX Live has a package the picture lacks */
async function drawn(tex: WarmTex, figure: FigureDrawing, job: FigureJob): Promise<EngineResult> {
	for (;;) {
		const result = await figure.draw(job).catch((err: unknown) => (err instanceof Error ? err : new Error(String(err))));
		const said = result instanceof Error ? result.message : result.errors.join('\n');
		if (await tex.packages.installFor(said, [job.preamble, job.picture])) continue;
		if (result instanceof Error) throw result;
		return result;
	}
}

async function answer(request: FigureRequest): Promise<FigureReply> {
	const { id, engine } = request;
	let started = warm.get(engine);
	if (!started) {
		started = start(engine, 'job' in request ? request.job.learned : []);
		warm.set(engine, started);
		// a download that failed is tried again at the next picture
		started.catch(() => warm.delete(engine));
	}
	const { tex, figure } = await started;
	if ('font' in request) return { id, answer: figure.font(request.font) };
	return { id, answer: await drawn(tex, figure, request.job), missed: tex.missed() };
}

self.onmessage = (e: MessageEvent<FigureRequest>) => {
	turn = turn.then(async () => {
		const reply = await answer(e.data).catch((err: unknown): FigureReply => {
			return { id: e.data.id, failure: err instanceof Error ? err.message : String(err) };
		});
		self.postMessage(reply);
	});
};
