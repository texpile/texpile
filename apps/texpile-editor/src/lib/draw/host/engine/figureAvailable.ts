import { GUEST_ROOT } from '$lib/collab/sessionProvider';
import { workspaceRoot } from '$lib/workspace/workspaceStore';

/** a guest in the desktop app has no folder for its engines; one in a browser draws TikZ with the page's own pdfTeX */
export function canEditFigures(language: 'TikZ' | 'CeTZ'): boolean {
	return workspaceRoot.current !== GUEST_ROOT || (__WEB__ && language === 'TikZ');
}
