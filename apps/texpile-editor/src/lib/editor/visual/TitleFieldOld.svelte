<script lang="ts">
	import { domOf } from '$lib/editor/visual/extensions/drawnChips/chipFace';
	import { latexFace } from '$lib/languages/latex/visual/core/walk/drawUnits';
	import { typesetStaticMathIn } from '$lib/editor/visual/extensions/mathlivebridge/mathStatic';

	type Props = { command: string; ids: string[] };
	const props: Props = $props();

	let faceDom = $state.raw<HTMLElement | null>(null);

	$effect(() => {
		const drawn = latexFace(props.command, true);
		const dom = drawn && domOf(drawn);
		if (dom) typesetStaticMathIn(dom);
		faceDom = dom;
		return () => drawn?.destroy?.();
	});

	function place(node: HTMLElement, dom: HTMLElement) {
		node.replaceChildren(dom);
		return { update: (next: HTMLElement) => node.replaceChildren(next) };
	}
</script>

{#if faceDom}
	<div class="title-field-old" data-suggestions={props.ids.join(' ')} use:place={faceDom}></div>
{:else}
	<div class="title-field-source title-field-old" data-suggestions={props.ids.join(' ')}>{props.command}</div>
{/if}
