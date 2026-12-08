// a suggestion that adds or takes out a line break, drawn as a diff draws a hunk: its old lines above, its new ones marked
import type { Text } from '@codemirror/state';
import { WidgetType } from '@codemirror/view';

export type SuggestionHunk = {
	/** the lines as they were, that differ from the lines now */
	old: string[];
	/** where the old lines stand: the start of the first new line that differs, or the end of the hunk */
	at: number;
	/** drawn after the line `at` ends instead of before the line it starts */
	below: boolean;
	/** starts of the lines now that differ from the old ones */
	added: number[];
};

export function suggestionHunk(doc: Text, r: { from: number; to: number; restore: string }): SuggestionHunk | null {
	const inserted = doc.sliceString(r.from, r.to);
	if (!r.restore.includes('\n') && !inserted.includes('\n')) return null;
	const first = doc.lineAt(r.from);
	const last = doc.lineAt(r.to);
	const was = (doc.sliceString(first.from, r.from) + r.restore + doc.sliceString(r.to, last.to)).split('\n');
	const now: { from: number; text: string }[] = [];
	for (let n = first.number; n <= last.number; n++) {
		const line = doc.line(n);
		now.push({ from: line.from, text: line.text });
	}
	let head = 0;
	while (head < was.length && head < now.length && was[head] === now[head].text) head++;
	let tail = 0;
	while (tail < was.length - head && tail < now.length - head && was[was.length - 1 - tail] === now[now.length - 1 - tail].text) tail++;
	const old = was.slice(head, was.length - tail);
	const added = now.slice(head, now.length - tail).map((line) => line.from);
	if (head < now.length) return { old, at: now[head].from, below: false, added };
	return { old, at: last.to, below: true, added };
}

// lines a suggestion took out, above the lines it put in their place
export class OldLines extends WidgetType {
	constructor(
		readonly lines: readonly string[],
		private readonly id: string,
		private readonly focus: boolean
	) {
		super();
	}
	override eq(other: OldLines): boolean {
		return other.id === this.id && other.focus === this.focus && other.lines.join('\n') === this.lines.join('\n');
	}
	// eslint-disable-next-line @typescript-eslint/naming-convention -- @codemirror WidgetType API method
	toDOM(): HTMLElement {
		const block = document.createElement('div');
		// blank lines only: a rule with no height, so typing at the end of a new line does not shift the text below
		const blank = this.lines.every((line) => !line.trim());
		block.className = `${blank ? 'cm-suggest-old-blank' : 'cm-suggest-old-lines'}${this.focus ? ' cm-suggest-focused' : ''}`;
		block.dataset.comment = this.id;
		if (blank) return block;
		for (const line of this.lines) {
			const row = document.createElement('div');
			row.className = 'cm-suggest-old-line';
			row.textContent = line || '\u200b';
			block.appendChild(row);
		}
		return block;
	}
	override ignoreEvent(): boolean {
		return false;
	}
}
