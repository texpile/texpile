import type { Node as PMNode } from 'prosemirror-model';
import { KEEP_AS_IS } from '$lib/editor/visual/suggest/record/suggestRecord';
import { builtFromLog } from '$lib/editor/visual/suggest/suggestRebuild';
import { editorViewStore } from '$lib/stores/editorStore';

// the text a build misread, which is not built again
let misread: string | null = null;

/** a doc built from the file and its log that writes other bytes: the build is taken back and the file stands */
export function misreadBuild(doc: PMNode, shown: PMNode | null, before: string, text: string): boolean {
	if (!builtFromLog(doc) || text === before) return false;
	misread = before;
	if (import.meta.env.DEV) console.error('suggestions: building from the file and its log changed the file');
	const view = editorViewStore.current;
	queueMicrotask(() => {
		if (!shown || !view || view.isDestroyed || view.state.doc !== doc) return;
		view.dispatch(view.state.tr.replaceWith(0, doc.content.size, shown.content).setMeta(KEEP_AS_IS, true).setMeta('addToHistory', false));
	});
	return true;
}

export function wasMisread(text: string): boolean {
	return text === misread;
}
