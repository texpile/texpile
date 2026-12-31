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

/** the files that make a PDF compile output when one is there: a source of its name in its folder or the folder above, or a
 *  compile's sidecar beside it */
export function signsOfBuiltPdf(rel: string): string[] {
	if (!/\.pdf$/i.test(rel)) return [];
	const folders = rel.slice(0, -4).split('/');
	const name = folders.pop()!;
	const beside = [...folders, name].join('/');
	const above = folders.length ? [...folders.slice(0, -1), name].join('/') : beside;
	return [
		...['tex', 'typ', 'md'].flatMap((ext) => [`${beside}.${ext}`, `${above}.${ext}`]),
		...['aux', 'log', 'synctex.gz'].map((ext) => `${beside}.${ext}`)
	];
}
