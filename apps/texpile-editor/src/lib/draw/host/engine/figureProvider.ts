import { guestRelPath } from '$lib/collab/sessionProvider';
import type { FigureProvider } from '$lib/draw/editor/provider/figureEngine';
import { tikzLanguage } from '$lib/draw/tikz/tikzLanguage';
import { cetzLanguage } from '$lib/draw/cetz/cetzLanguage';
import { isTypstFile } from '../anchor/pictureFinders';
import { browserCetzEngine } from './browserCetzEngine';
import { browserTikzEngine } from './browserTikzEngine';
import { desktopTikzEngine } from './desktopTikzEngine';
import { desktopCetzEngine } from './desktopCetzEngine';

export function figureProvider(path: string, where: { root: () => string; preamble: () => Promise<string> }): FigureProvider {
	if (isTypstFile(path)) {
		const engine = __WEB__ ? browserCetzEngine({ path: guestRelPath(path) }) : desktopCetzEngine({ root: where.root, path });
		return { language: cetzLanguage, engine };
	}
	return {
		language: tikzLanguage,
		engine: __WEB__ ? browserTikzEngine({ path: guestRelPath(path), preamble: where.preamble }) : desktopTikzEngine(where)
	};
}

export function pictureNeeds(path: string, name: string): string[] {
	return isTypstFile(path) ? ['canvas(...)'] : [`\\begin{${name}}`, `\\end{${name}}`];
}
