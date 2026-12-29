import type { FileKind } from '$lib/workspace/documentBuffer.svelte';
import { canEditFigures } from '$lib/draw/host/engine/figureAvailable';
import { isTikzFile } from '$lib/draw/host/tikzFile/tikzFile';

/** for .bib it is the reference editor against raw BibTeX, for .tikz the figure editor; a guest has the figure editor in a browser */
export function hasViewToggle(path: string | null, kind: FileKind, guest: boolean): boolean {
	return (
		!!path &&
		(kind === 'tex' ||
			kind === 'md' ||
			kind === 'typ' ||
			(kind === 'bib' && !guest) ||
			(kind === 'text' && isTikzFile(path) && canEditFigures('TikZ')))
	);
}
