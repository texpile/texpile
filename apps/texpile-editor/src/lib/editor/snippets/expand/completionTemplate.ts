// codemirror's snippet templates (${1:text}, ${name}, \{ for a brace), inserted by the app's own snippets so that a
// completion accepted in a snippet keeps the places around it
import type { Completion } from '@codemirror/autocomplete';
import type { EditorView as CMView } from '@codemirror/view';
import { expandSnippet } from './expandSnippet';

const TEMPLATE_FIELD = /[#$]\{(?:(\d+)(?::([^{}]*))?|((?:\\[{}]|[^{}])*))\}/g;

type TemplateField = { order: number; name: string };

function literalText(text: string): string {
	return text.replace(/\\([{}])/g, '$1').replace(/[\\$}]/g, '\\$&');
}

/** the template as a snippet body; the last field becomes $0, where codemirror ends a snippet */
export function templateBody(template: string): string {
	const fields: TemplateField[] = [];
	const parts: (string | { field: TemplateField; text: string })[] = [];
	let at = 0;
	for (const m of template.matchAll(TEMPLATE_FIELD)) {
		const text = m[2] ?? m[3] ?? '';
		const numbered = m[1] !== undefined;
		const order = !numbered || Number(m[1]) === 0 ? Infinity : Number(m[1]);
		const name = numbered ? m[1] : `:${text}`;
		let field = numbered || text ? fields.find((f) => f.name === name) : undefined;
		if (!field) fields.push((field = { order, name }));
		parts.push(literalText(template.slice(at, m.index)), { field, text });
		at = m.index + m[0].length;
	}
	parts.push(literalText(template.slice(at)));
	const ordered = fields.toSorted((a, b) => (a.order === b.order ? 0 : a.order - b.order));
	return parts
		.map((part) => {
			if (typeof part === 'string') return part;
			const n = part.field === ordered.at(-1) ? 0 : ordered.indexOf(part.field) + 1;
			return '$' + `{${n}:${literalText(part.text)}}`;
		})
		.join('');
}

export function insertTemplate(
	view: CMView,
	template: string,
	range: { from: number; to: number },
	picked: Completion | null = null
): void {
	const { main } = view.state.selection;
	const to = range.to === main.from ? main.to : range.to;
	expandSnippet(view, [{ body: templateBody(template), from: range.from, to, selection: '' }], [], picked);
}

export function templateCompletion(template: string, completion: Completion): Completion {
	return { ...completion, apply: (view, picked, from, to) => insertTemplate(view, template, { from, to }, picked) };
}
