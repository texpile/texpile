// what each file converts to, and how pandoc is asked for it. The menus list the same in lib/convert/convertTargets.ts
export type ConvertTarget = 'docx' | 'md' | 'html' | 'tex' | 'typ';

type TargetFormat = {
	args: string[];
	/** more of them for a source whose headings LaTeX numbers */
	numbered: string[];
	/** pictures go inside the file; otherwise beside it */
	embeds: boolean;
	/** the pictures it cannot show, drawn as PNGs */
	draws: ('pdf' | 'svg')[];
};

export const TARGETS: Record<ConvertTarget, TargetFormat> = {
	docx: { args: ['-t', 'docx'], numbered: ['--number-sections'], embeds: true, draws: ['pdf', 'svg'] },
	md: { args: ['-t', 'gfm', '--wrap=none'], numbered: [], embeds: false, draws: ['pdf'] },
	html: {
		args: ['-t', 'html', '--standalone', '--embed-resources', '--mathml'],
		numbered: ['--number-sections'],
		embeds: true,
		draws: ['pdf']
	},
	tex: { args: ['-t', 'latex', '--standalone'], numbered: [], embeds: false, draws: ['svg'] },
	typ: {
		args: ['-t', 'typst', '--wrap=none', '--standalone'],
		// LaTeX writes "Figure~\ref{f}", and Typst's own reference would say Figure again
		numbered: ['-V', 'section-numbering=1.1', '-V', 'header-includes=#set ref(supplement: none)\n#set math.equation(numbering: "(1)")'],
		embeds: false,
		draws: []
	}
};
