<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { previewKeyAction, refinePreview } from './refinePreview.svelte';
	import { suggestionSpot } from './refinePreviewPlace';

	const EDGE = 8;
	let bar = $state<HTMLDivElement | null>(null);
	let spot = $state<{ left: number; bottom: number; right: number } | null>(null);

	function measure(): void {
		const p = refinePreview.current;
		spot = p ? suggestionSpot(p.id) : null;
	}

	// the editors draw the suggestion, and the margin settles beside it, over the frames after it lands
	$effect(() => {
		if (!refinePreview.current) return;
		let frames = 0;
		let frame = requestAnimationFrame(function look() {
			measure();
			if (++frames < 30) frame = requestAnimationFrame(look);
		});
		return () => cancelAnimationFrame(frame);
	});

	/** under the changed text; at the bottom of the window while that text is scrolled out of view */
	const place = $derived.by(() => {
		const height = bar?.offsetHeight ?? 40;
		if (!spot || spot.bottom < 0 || spot.bottom + 6 + height > window.innerHeight - EDGE) return null;
		const width = bar?.offsetWidth ?? 360;
		return { left: Math.max(EDGE, Math.min(spot.left, spot.right - width, window.innerWidth - width - EDGE)), top: spot.bottom + 6 };
	});

	function decide(action: 'keep' | 'discard'): void {
		const p = refinePreview.current;
		refinePreview.current = null;
		if (action === 'keep') p?.keep();
		else p?.discard();
	}

	function onkeydown(e: KeyboardEvent): void {
		if (!refinePreview.current) return;
		const at = document.activeElement;
		const inDocument = at === document.body || !!at?.closest('.cm-content, .ProseMirror, [data-canvas-input]');
		const action = previewKeyAction(e, inDocument);
		if (action === 'leave') refinePreview.current = null;
		if (action !== 'keep' && action !== 'discard') return;
		e.preventDefault();
		e.stopPropagation();
		decide(action);
	}
</script>

<svelte:window onkeydowncapture={onkeydown} onscrollcapture={measure} onresize={measure} />

{#if refinePreview.current}
	<div
		bind:this={bar}
		role="status"
		class="bg-surface-50-950 border-surface-300-700 card z-dropdown fixed flex items-center gap-2 border py-1.5 pr-1.5 pl-3 shadow-lg {place
			? ''
			: 'bottom-16 left-1/2 -translate-x-1/2'}"
		style={place ? `left: ${place.left}px; top: ${place.top}px` : ''}
	>
		<span class="cap-center pr-1 text-sm">{m.ai_refine_preview({ agent: refinePreview.current.by })}</span>
		<button type="button" class="btn btn-sm preset-filled-primary-500" onclick={() => decide('keep')}>
			<span class="cap-center">{m.ai_refine_keep()}</span><span class="cap-center text-xs opacity-70">Enter</span>
		</button>
		<button type="button" class="btn btn-sm preset-tonal" onclick={() => decide('discard')}>
			<span class="cap-center">{m.ai_refine_discard()}</span><span class="cap-center text-muted text-xs">Esc</span>
		</button>
	</div>
{/if}
