// what a file converts to, as the menus list it (electron/src/convert/formats.ts writes them). Typst to LaTeX is left
// out: its references come out as plain text and its captions numbered twice

export type ConvertTarget = 'docx' | 'md' | 'html' | 'tex' | 'typ';

export const CONVERT_TARGETS: readonly ConvertTarget[] = ['docx', 'md', 'html', 'tex', 'typ'];

const TARGETS_BY_SOURCE: Record<string, ConvertTarget[]> = {
	tex: ['docx', 'md', 'html', 'typ'],
	// HTML is in the Export dialog
	typ: ['docx', 'md'],
	md: ['docx', 'html', 'tex', 'typ']
};

const LABELS: Record<ConvertTarget, string> = { docx: 'Word', md: 'Markdown', html: 'HTML', tex: 'LaTeX', typ: 'Typst' };

function sourceKind(file: string): string {
	return /\.(\w+)$/.exec(file)?.[1].toLowerCase() ?? '';
}

export function targetsFor(file: string): ConvertTarget[] {
	return TARGETS_BY_SOURCE[sourceKind(file)] ?? [];
}

export function targetLabel(target: ConvertTarget): string {
	return `${LABELS[target]} (.${target})`;
}

export function targetName(target: ConvertTarget): string {
	return LABELS[target];
}
