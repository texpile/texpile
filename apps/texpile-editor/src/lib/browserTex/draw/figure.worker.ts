// worker entry: the figure editor's own pdfTeX, apart from the compile's so that a drawing never waits for a paper
import { PROJECT_ROOT, WarmTex } from '../warmTex';
import { FigureTex, type FigureJob } from './figureTex';

export type FigureRequest = { id: number } & ({ job: FigureJob } | { font: string });
export type FigureReply = { id: number; missed?: string[] } & ({ answer: unknown } | { failure: string });

let warm: Promise<{ tex: WarmTex; figure: FigureTex }> | null = null;
let turn: Promise<void> = Promise.resolve();

async function start(learned: string[]): Promise<{ tex: WarmTex; figure: FigureTex }> {
	const tex = await WarmTex.start({ env: { TEXINPUTS: `${PROJECT_ROOT}:` } });
	return { tex, figure: await FigureTex.start(tex, learned) };
}

async function answer(request: FigureRequest): Promise<FigureReply> {
	warm ??= start('job' in request ? request.job.learned : []);
	const { tex, figure } = await warm;
	if ('font' in request) return { id: request.id, answer: figure.font(request.font) };
	return { id: request.id, answer: await figure.draw(request.job), missed: tex.tree.missed };
}

self.onmessage = (e: MessageEvent<FigureRequest>) => {
	turn = turn.then(async () => {
		const reply = await answer(e.data).catch((err: unknown): FigureReply => {
			return { id: e.data.id, failure: err instanceof Error ? err.message : String(err) };
		});
		self.postMessage(reply);
	});
};
