// a short note under the caret, for a key that did nothing
import { StateEffect, StateField, type Extension } from '@codemirror/state';
import { EditorView as CMView, showTooltip, type Tooltip } from '@codemirror/view';

const setNote = StateEffect.define<{ at: number; text: string } | null>();

const noteField = StateField.define<Tooltip | null>({
	create: () => null,
	update(note, tr) {
		for (const e of tr.effects) if (e.is(setNote)) return e.value && noteTooltip(e.value.at, e.value.text);
		return tr.docChanged || tr.selection ? null : note;
	},
	provide: (f) => showTooltip.from(f)
});

function noteTooltip(pos: number, text: string): Tooltip {
	return {
		pos,
		above: false,
		create() {
			const dom = document.createElement('div');
			dom.className = 'cm-edit-note';
			dom.textContent = text;
			return { dom };
		}
	};
}

let timer: ReturnType<typeof setTimeout> | null = null;

export function showEditNote(view: CMView, text: string): void {
	view.dispatch({ effects: setNote.of({ at: view.state.selection.main.head, text }) });
	if (timer) clearTimeout(timer);
	timer = setTimeout(() => {
		timer = null;
		if (view.dom.isConnected && view.state.field(noteField, false)) view.dispatch({ effects: setNote.of(null) });
	}, 2000);
}

export function cmEditNote(): Extension {
	return [
		noteField,
		CMView.baseTheme({
			'.cm-edit-note': { padding: '2px 8px', fontFamily: 'var(--font-sans, system-ui, sans-serif)', fontSize: '12px' }
		})
	];
}
