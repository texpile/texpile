// standalone makes every tikzpicture a page of its own, which cannot live in the capture box
const PAGE_ONLY = /^(tikz|pstricks|border|varwidth|crop|preview|multi|convert|class|beamer|float)\b/;

function withoutStandalone(preamble: string): string {
	return preamble.replace(/\\documentclass\s*(?:\[([^\]]*)\])?\s*\{standalone\}/, (_, options: string | undefined) => {
		const all = (options ?? '')
			.split(',')
			.map((o) => o.trim())
			.filter(Boolean);
		const kept = all.filter((o) => !PAGE_ONLY.test(o));
		const tikz = all.includes('tikz') ? '\n\\usepackage{tikz}' : '';
		return `\\documentclass${kept.length ? `[${kept.join(',')}]` : ''}{article}${tikz}`;
	});
}

export function preambleHead(preamble: string): string {
	const own = withoutStandalone(preamble);
	const head = /\\documentclass/.test(own) ? own : `\\documentclass{article}\n${own}`;
	return head.replace(/\\begin\{document\}[\s\S]*$/, '');
}
