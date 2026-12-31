<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { untrack } from 'svelte';
	import { SquareDashed } from '@lucide/svelte';
	import { currentSession } from '$lib/collab/currentSession';
	import { liveText } from '$lib/buffers/liveText.svelte';
	import { changeTextNow } from '$lib/buffers/textNow';
	import { NEW_PICTURE } from '$lib/draw/tikz/source/inserts/newPictures';
	import { figureFor, placeOf } from '../anchor/figureAnchors';
	import { picturesIn } from '../anchor/pictureTree';
	import FigureTab from '../tab/FigureTab.svelte';

	type Props = { path: string };
	const props: Props = $props();

	let figure = $state<string | null>(null);
	let loaded = $state(false);
	$effect(() => {
		void currentSession().manifestRev;
		const ytext = currentSession().collabFor(props.path)?.ytext;
		if (!ytext) return;
		const text = liveText(ytext);
		untrack(() => {
			loaded = true;
			const place = figure ? placeOf(figure, ytext, text) : null;
			if (place && place.state !== 'deleted') return;
			const first = picturesIn(text)[0];
			figure = first ? figureFor(props.path, ytext, text, first.from) : null;
		});
	});
</script>

{#if figure}
	{#key figure}
		<FigureTab path={props.path} {figure} />
	{/key}
{:else if loaded}
	<div class="text-muted mx-auto mt-12 flex max-w-md flex-col items-center gap-3 text-center">
		<SquareDashed class="size-8" />
		<p class="text-sm">{m.figure_file_needs_picture({ name: 'tikzpicture' })}</p>
		<button
			type="button"
			class="btn btn-sm preset-tonal"
			onclick={() => void changeTextNow(props.path, (t) => `${t}${t && !t.endsWith('\n') ? '\n' : ''}${NEW_PICTURE}`)}
			>{m.figure_add_picture()}</button
		>
	</div>
{/if}
