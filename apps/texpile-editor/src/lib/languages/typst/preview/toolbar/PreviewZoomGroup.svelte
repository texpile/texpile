<script lang="ts">
	import { tip } from '$lib/components/tooltip.svelte';
	import { ZoomIn, ZoomOut, MoveHorizontal } from '@lucide/svelte';
	import type { PreviewFrameView } from './previewFrameView.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = { view: PreviewFrameView; disabled: boolean };
	const props: Props = $props();
	const { view, disabled } = $derived(props);
</script>

<button onclick={() => view.stepZoom(-1)} {disabled} use:tip={m.draft_toolbar_zoom_out()} aria-label={m.draft_toolbar_zoom_out()}>
	<ZoomOut size={16} />
</button>
<button class="wide" onclick={() => view.zoomTo(100)} {disabled} use:tip={m.draft_toolbar_actual_size()}>
	{view.zoom !== null ? `${view.zoom}%` : '—'}
</button>
<button onclick={() => view.stepZoom(1)} {disabled} use:tip={m.draft_toolbar_zoom_in()} aria-label={m.draft_toolbar_zoom_in()}>
	<ZoomIn size={16} />
</button>
<button
	aria-pressed={view.fit}
	onclick={() => view.zoomTo('fit')}
	{disabled}
	use:tip={m.draft_toolbar_fit_width()}
	aria-label={m.draft_toolbar_fit_width()}
>
	<MoveHorizontal size={16} />
</button>
