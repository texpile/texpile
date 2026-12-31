// a web guest's CeTZ figures are drawn by Typst in the page, from the shared folder's files
import type { ProjectFiles } from '$lib/browserTex/warmTex';
import type { TypstDrawing, TypstFigureReply, TypstFigureRequest } from '$lib/browserTypst/typstFigure.worker';
import { typstProblemLine, typstProblemText } from '$lib/browserTypst/typstProblemText';
import type { TypstResult } from '$lib/draw/cetz/typstResult';
import type { FigureEngine } from '$lib/draw/editor/provider/figureEngine';
import { FigureWorker } from './figureWorker';
import { filesBeside, sameFiles } from './figureFiles';

let sent: { path: string; files: ProjectFiles } | null = null;

const typst = new FigureWorker<Omit<TypstFigureRequest, 'id'>, TypstFigureReply>(
	'Typst',
	() => new Worker(new URL('../../../browserTypst/typstFigure.worker.ts', import.meta.url), { type: 'module' }),
	() => (sent = null)
);

export function stopBrowserCetz(): void {
	typst.stop();
}

export function typstResultOf({ svg, problems, ms }: TypstDrawing, path: string): TypstResult {
	const errors = svg ? [] : problems.filter((p) => p.severity === 'error');
	return {
		svg,
		errors: errors.map(typstProblemText),
		errorLines: errors.map((p) => (!p.package && p.path === `/${path}` ? (typstProblemLine(p) ?? null) : null)),
		ms
	};
}

/** `path` is the file the picture is in, which the job stands in for */
export function browserCetzEngine(where: { path: string }): FigureEngine {
	const { path } = where;
	return {
		render: async (job) => {
			const files = await filesBeside(path);
			const fresh = sent?.path !== path || !sameFiles(files, sent.files);
			if (fresh) sent = { path, files };
			return typstResultOf((await typst.ask({ path, job, files: fresh ? files : null })) as TypstDrawing, path);
		},
		readFont: async () => new ArrayBuffer(0),
		reset: stopBrowserCetz
	};
}
