import type { EditorView } from 'prosemirror-view';

/** the editor of a slot without the focus. Not `!editable`: Viewing turns that off in the focused slot too */
export function isParked(view: EditorView): boolean {
	return (view.props as { parked?: () => boolean }).parked?.() ?? false;
}
