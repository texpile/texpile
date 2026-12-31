import { untrack } from 'svelte';
import { currentSession } from '$lib/collab/currentSession';
import { liveText } from '$lib/buffers/liveText.svelte';
import { placeOf, type FigurePlace } from './figureAnchors';

export function followFigure(figure: () => { id: string; path: string }): { readonly text: string; readonly place: FigurePlace | null } {
	let text = $state('');
	let place = $state.raw<FigurePlace | null>(null);
	$effect(() => {
		void currentSession().manifestRev;
		const { id, path } = figure();
		const binding = currentSession().collabFor(path);
		if (!binding) return;
		const now = liveText(binding.ytext);
		untrack(() => {
			text = now;
			place = placeOf(id, binding.ytext, now);
		});
	});
	return {
		get text() {
			return text;
		},
		get place() {
			return place;
		}
	};
}
