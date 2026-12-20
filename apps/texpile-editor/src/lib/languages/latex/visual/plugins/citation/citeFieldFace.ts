import { faceElement, setLook } from '$lib/editor/canvas';
import { onDrawnInputs, referenceStore, setRefLook, type ChipFace, type TreeCall } from '$lib/languages/latex/visual/core';
import type { CiteFieldForm } from '$lib/languages/latex/knowledge/calls/citeCommands';
import { citeFieldText, type CiteFieldCall } from './citeFieldText';

/** [pre][post]{keys}[format]{field}; null when the call has no field */
export function citeFieldCallOf(call: TreeCall, src: string): (CiteFieldCall & { format: string }) | null {
	const notes: string[] = [];
	const mandatory: string[] = [];
	let format = '';
	for (const arg of call.args) {
		if (!arg.present || !arg.body) continue;
		const body = src.slice(arg.body.from, arg.body.to).trim();
		if (arg.kind === 'm') mandatory.push(body);
		else if (arg.kind === 'o' && mandatory.length === 0) notes.push(body.replace(/~/g, '\u00a0'));
		else if (arg.kind === 'o') format = body;
	}
	if (mandatory.length !== 2) return null;
	const [prenote, postnote] = notes.length === 2 ? notes : ['', notes[0] ?? ''];
	return { keys: mandatory[0], field: mandatory[1], prenote, postnote, format };
}

export function citeFieldFace(form: CiteFieldForm, call: CiteFieldCall & { format: string }, source: string): ChipFace {
	const dom = faceElement('span', 'drawn-crossref');
	dom.hint = source;
	if (call.format === 'emph') setLook(dom, { fontStyle: 'italic' });
	function show(): void {
		const references = referenceStore.current;
		const cited = references ? citeFieldText(form, call, references) : null;
		const text = cited ? cited.text : '(…)';
		if (dom.textContent !== text) dom.textContent = text;
		setRefLook(dom, cited?.broken ?? true);
	}
	show();
	return { dom, destroy: onDrawnInputs(show) };
}
