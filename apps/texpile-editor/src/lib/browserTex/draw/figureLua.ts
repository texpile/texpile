// one picture at a time through LuaLaTeX in the browser, with the desktop app's own job and Lua, for a preamble pdfLaTeX refuses
import { drawJob } from '../../../../../../electron/src/draw/drawJob';
import { lastWords, logErrors } from '../../../../../../electron/src/draw/drawLog';
import walker from '../../../../../../electron/lua/tikzcap.lua?raw';
import type { EngineResult } from '$lib/draw/tikz/tikzResult';
import { TEX_ENGINES } from '../engine/texEngines';
import { texSources, type ProjectFiles, type WarmTex } from '../warmTex';
import type { FigureDrawing, FigureJob } from './figureDrawing';

const DRAW_ROOT = '/draw';
const RESULT = `${DRAW_ROOT}/work/result.json`;
// the desktop's draw-loop.lua waits on stdin for the next picture, which a run in the browser has none of
const ONE_PICTURE = String.raw`
local drawn = false
function draw_step()
	tex.print(drawn and "\\global\\drawrun=0 " or "\\webtexpicture{work/picture}")
	drawn = true
end`;

export class FigureLua implements FigureDrawing {
	private files: ProjectFiles = {};
	private toldPreamble: string | null = null;

	constructor(private readonly tex: WarmTex) {
		for (const dir of ['', '/work', '/lua']) tex.fs.mkdir(DRAW_ROOT + dir);
		tex.fs.writeFile(`${DRAW_ROOT}/lua/tikzcap.lua`, walker);
		tex.fs.writeFile(`${DRAW_ROOT}/lua/draw-loop.lua`, ONE_PICTURE);
	}

	async draw({ preamble, picture, files, learned }: FigureJob): Promise<EngineResult> {
		const started = performance.now();
		const { fs } = this.tex;
		if (files) {
			this.files = files;
			this.tex.writeProject(files);
		}
		await this.tex.prepare([preamble, ...texSources(this.files)], learned);
		fs.writeFile(`${DRAW_ROOT}/draw.tex`, drawJob(preamble, 'lua'));
		fs.writeFile(`${DRAW_ROOT}/work/picture.tex`, picture);
		if (fs.analyzePath(RESULT).exists) fs.unlink(RESULT);
		fs.chdir(DRAW_ROOT);
		const { command, format } = TEX_ENGINES.lualatex;
		this.tex.run([...command, '--interaction=nonstopmode', '--fmt', format, 'draw.tex']);

		const log = new TextDecoder('latin1').decode(fs.readFile(`${DRAW_ROOT}/draw.log`));
		if (!fs.analyzePath(RESULT).exists) throw new Error(lastWords(log));
		const { open, ...drawn } = JSON.parse(fs.readFile(RESULT, { encoding: 'utf8' })) as EngineResult & { open: boolean };
		const pictureAt = log.lastIndexOf('(./work/picture.tex');
		const errors = logErrors(log.slice(pictureAt));
		if (this.toldPreamble !== preamble) errors.unshift(...logErrors(log.slice(0, pictureAt)));
		this.toldPreamble = preamble;
		if (open) errors.unshift({ message: 'The picture leaves a brace or an environment open.', line: null });
		return {
			...drawn,
			errors: errors.map((e) => e.message),
			errorLines: errors.map((e) => e.line),
			stop: false,
			ms: performance.now() - started
		};
	}

	/** the walker takes the leading slash off */
	font(path: string): Uint8Array {
		return this.tex.fs.readFile(path.startsWith('/') ? path : `/${path}`);
	}
}
