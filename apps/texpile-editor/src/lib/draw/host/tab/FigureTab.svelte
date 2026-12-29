<script lang="ts">
	import { FigureEditor, type FigureEditorState } from '$lib/draw/editor';
	import { workspaceRoot } from '$lib/workspace/workspaceStore';
	import { currentSession, loadedText } from '$lib/collab/currentSession';
	import { basename } from '$lib/workspace/fileSystem';
	import { offsetToRowCol } from '$lib/workspace/docPositions';
	import { figureProvider, pictureNeeds } from '../engine/figureProvider';
	import { documentPreamble } from '../engine/documentPreamble';
	import DrawingCacheWriter from './DrawingCacheWriter.svelte';
	import FigureTabLayout from './FigureTabLayout.svelte';
	import FigureMissing from './FigureMissing.svelte';
	import { figureWrites } from './figureWrites';
	import { followUnwritten } from './unwrittenText.svelte';
	import { followFigure } from '../anchor/followFigure.svelte';
	import { closeFigure, publishFigure } from '../anchor/openFigures.svelte';
	import { selectedRanges } from '../sourceMarks/selectedRanges';
	import { SHOW_FIGURE_SOURCE, type FigureSourceDetail } from '../card/figureEvents';
	import { noteViewing } from '$lib/editor/viewingNote';

	type Props = { path: string; figure: string };
	const props: Props = $props();

	const follow = followFigure(() => ({ id: props.figure, path: props.path }));
	const writes = figureWrites(
		() => props.path,
		() => span,
		(text) => provider.language.listPictures(text)[index]?.from ?? null
	);
	let editor = $state.raw<FigureEditorState | null>(null);
	followUnwritten(
		() => props.path,
		() => editor
	);
	const provider = figureProvider(props.path, {
		root: () => workspaceRoot.current ?? '',
		// the text as written this moment: a canvas edit that adds a library is drawn under it at once
		preamble: async () => {
			await writes.needsWritten();
			const text = loadedText(props.path) ?? follow.text;
			return documentPreamble(props.path, text, provider.language.listPictures(text)[index]?.from ?? 0);
		}
	});
	const span = $derived(follow.place?.state === 'shown' ? follow.place.span : null);
	// the editor counts pictures as its own reader finds them
	const index = $derived(span ? provider.language.listPictures(follow.text).findIndex((p) => p.from === span.from) : -1);
	let lastShown = $state('');
	let lastName = $state('tikzpicture');
	const missingLine = $derived(follow.place && follow.place.state !== 'shown' ? offsetToRowCol(follow.text, follow.place.at).row + 1 : 1);

	$effect(() => {
		const text = follow.text;
		if (index < 0) return void (editor = null);
		lastShown = text.slice(span!.from, span!.to);
		lastName = span!.name;
		if (!editor) return;
		editor.shownIndex = index;
		editor.sync(text);
	});
	$effect(() => {
		const place = follow.place;
		publishFigure(props.figure, {
			path: props.path,
			number: place?.state === 'shown' ? place.number : null,
			picture: span && { from: span.from, to: span.to },
			selected: editor && span ? selectedRanges(editor) : []
		});
	});
	$effect(() => () => closeFigure(props.figure));

	function write(text: string): void {
		if (!currentSession().collabFor(props.path)?.readOnly) return writes.write(text);
		noteViewing();
		editor?.sync(follow.text);
	}

	function showCode(at: number): void {
		const detail: FigureSourceDetail = { figure: props.figure, line: offsetToRowCol(follow.text, at).row + 1 };
		window.dispatchEvent(new CustomEvent(SHOW_FIGURE_SOURCE, { detail }));
	}
</script>

{#if index >= 0}
	<FigureEditor.Root
		{provider}
		initial={follow.text}
		picture={index}
		onready={(e) => (editor = e)}
		history={writes.history}
		onchange={write}
		onshowcode={showCode}
	>
		<div class="flex min-h-0 min-w-0 flex-1 overflow-clip">
			<FigureTabLayout />
		</div>
		<DrawingCacheWriter />
	</FigureEditor.Root>
{:else if follow.place}
	<FigureMissing
		state={follow.place.state === 'deleted' ? 'deleted' : 'incomplete'}
		figure={props.figure}
		drawn={lastShown}
		needs={pictureNeeds(props.path, lastName)}
		file={basename(props.path)}
		line={missingLine}
	/>
{/if}
