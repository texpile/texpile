// worker entry: the figure editor's own Typst, apart from the compile's so that a drawing never waits for a document
import initRenderer, { TypstRendererBuilder, type TypstRenderer } from '@myriaddreamin/typst-ts-renderer';
import rendererWasm from '@myriaddreamin/typst-ts-renderer/wasm?url';
import type { ProjectFiles } from '$lib/browserTex/warmTex';
import { TypstCompiler, type TypstProblem } from './typstCompiler';

/** files is null while they are the ones sent before */
export type TypstFigureRequest = { id: number; path: string; job: string; files: ProjectFiles | null };
export type TypstDrawing = { svg: string | null; problems: TypstProblem[]; ms: number };
export type TypstFigureReply = { id: number } & ({ answer: TypstDrawing } | { failure: string });

// the svg's body with its glyph outlines, which leaves out the page's style and script
const BODY_AND_GLYPHS = 1 | 2;

type Warm = { compiler: TypstCompiler; renderer: TypstRenderer };
let warm: Promise<Warm> | null = null;
let folder: ProjectFiles = {};
let turn: Promise<void> = Promise.resolve();

async function start(): Promise<Warm> {
	const [compiler] = await Promise.all([TypstCompiler.start(), initRenderer({ module_or_path: rendererWasm })]);
	return { compiler, renderer: await new TypstRendererBuilder().build() };
}

function svgOf(renderer: TypstRenderer, artifact: Uint8Array): string {
	const session = renderer.session_from_artifact(artifact, 'vector');
	try {
		return renderer.svg_data(session, BODY_AND_GLYPHS);
	} finally {
		session.free();
	}
}

async function draw({ path, job, files }: TypstFigureRequest): Promise<TypstDrawing> {
	if (files) folder = files;
	warm ??= start();
	// a download that failed is tried again at the next picture
	warm.catch(() => (warm = null));
	const { compiler, renderer } = await warm;
	const started = performance.now();
	const { result, problems } = compiler.compile(path, { ...folder, [path]: job }, 'vector');
	const svg = result && svgOf(renderer, result);
	return { svg, problems, ms: performance.now() - started };
}

self.onmessage = (e: MessageEvent<TypstFigureRequest>) => {
	turn = turn.then(async () => {
		const { id } = e.data;
		const reply = await draw(e.data).then(
			(answer): TypstFigureReply => ({ id, answer }),
			(err: unknown): TypstFigureReply => ({ id, failure: err instanceof Error ? err.message : String(err) })
		);
		self.postMessage(reply);
	});
};
