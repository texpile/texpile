import { isGeneratedArtifact, isShared } from '$lib/collab/sharedFiles';

// what a compile leaves beside the sources, whatever the engine
const BUILD_OUTPUT = /\.(aux|log|fls|fdb_latexmk|synctex\.gz|synctex|out|toc|bbl|blg|xdv|dvi|run\.xml|bcf)$/i;
const DRAFT_DIR = /(^|\/)_draft(\/|$)/;

/** whether a path of the folder is kept on the remote; `known` when the remote project already has it */
export function isMirrored(rel: string, known: boolean, buildOutput: (rel: string) => boolean = () => false): boolean {
	if (!rel || !isShared(rel) || DRAFT_DIR.test(rel)) return false;
	if (known) return true;
	return !isGeneratedArtifact(rel) && !BUILD_OUTPUT.test(rel) && !buildOutput(rel);
}

/** the .tex whose compile output a PDF would be, by name; one beside it makes the PDF output, unless the remote already has it */
export function texOfPdf(rel: string): string | null {
	return /\.pdf$/i.test(rel) ? rel.replace(/\.pdf$/i, '.tex') : null;
}
