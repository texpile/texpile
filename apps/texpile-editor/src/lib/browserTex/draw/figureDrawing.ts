import type { EngineResult } from '$lib/draw/tikz/tikzResult';
import type { ProjectFiles } from '../warmTex';

export type FigureJob = {
	preamble: string;
	picture: string;
	/** null while they are as the last job had them */
	files: ProjectFiles | null;
	learned: string[];
};

/** an engine that draws one picture at a time and hands out the fonts it drew with */
export type FigureDrawing = {
	draw(job: FigureJob): Promise<EngineResult>;
	font(path: string): Uint8Array;
};
