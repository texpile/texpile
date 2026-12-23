<script lang="ts">
	import { onMount } from 'svelte';
	import { EditorState } from '@codemirror/state';
	import { EditorView, lineNumbers } from '@codemirror/view';
	import { cmSourceFont } from '$lib/editor/cmSourceFont';
	import { cmSyntaxHighlight } from '$lib/editor/source/cmHighlight';
	import { latex } from '$lib/languages/latex/source/latexLanguage';
	import { SAMPLE_SOURCE } from './fontSampleText';

	let host: HTMLDivElement;

	onMount(() => {
		const view = new EditorView({
			parent: host,
			state: EditorState.create({
				doc: SAMPLE_SOURCE,
				extensions: [
					lineNumbers(),
					cmSourceFont(),
					cmSyntaxHighlight(),
					latex(),
					EditorView.lineWrapping,
					EditorState.readOnly.of(true),
					EditorView.editable.of(false),
					EditorView.theme({ '&': { height: '100%' }, '.cm-content': { padding: 'calc(var(--spacing) * 4) 0' } })
				]
			})
		});
		return () => view.destroy();
	});
</script>

<div bind:this={host} class="min-h-0 flex-1"></div>
