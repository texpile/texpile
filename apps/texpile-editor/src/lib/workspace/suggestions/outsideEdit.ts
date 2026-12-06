import { textHunks } from '$lib/comments/suggestHunks';
import type { RemoteEdit } from './suggestionStates';

/** a write by another program (an agent, vim) as the reader's own suggestion, one per stretch it changed */
export function outsideEdit(before: string, after: string, by: string): RemoteEdit {
	return { by, mode: 'suggesting', gestures: textHunks(before, after).map((h) => ({ from: h.bFrom, to: h.bTo })) };
}
