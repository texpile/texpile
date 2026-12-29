// the sample's drawings show with the paper, and the TikZ editor opens at once
import { joinPath } from '$lib/workspace/fileSystem';
import { GUEST_ROOT } from '$lib/collab/sessionProvider';
import { picturesIn } from '$lib/draw/host/anchor/pictureTree';
import { guestCompiledPicture } from '$lib/draw/host/card/compiled/guestCompiledPicture';
import { documentPreamble } from '$lib/draw/host/engine/documentPreamble';
import { figureProvider } from '$lib/draw/host/engine/figureProvider';

export async function cropPictures(rel: string, text: string): Promise<void> {
	const path = joinPath(GUEST_ROOT, rel);
	await Promise.all(picturesIn(text).map((p, index) => guestCompiledPicture(path, text.slice(p.from, p.to), index).catch(() => null)));
}

/** draws the picture out of sight, which loads TeX and its preamble for the first figure tab */
export async function warmFigureEngine(rel: string, text: string): Promise<void> {
	const path = joinPath(GUEST_ROOT, rel);
	const { engine } = figureProvider(path, { root: () => GUEST_ROOT, preamble: () => documentPreamble(path, text, 0) });
	await engine.render(text).catch(() => {});
}
