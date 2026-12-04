<script lang="ts">
	// the pane's row while its body brings no bar of its own: the same shell as the previews, with
	// nothing but the name, or the project's controls, and the popout on it
	import PreviewToolbar from './PreviewToolbar.svelte';
	import PreviewPaneButtons from './PreviewPaneButtons.svelte';

	import type { Snippet } from 'svelte';

	type Props = { label?: string; controls?: Snippet; onPopout?: (() => void) | null; onClose?: (() => void) | null; asTabStrip?: boolean };
	let { label, controls, onPopout = null, onClose = null, asTabStrip = true }: Props = $props();
</script>

{#snippet leading()}
	<span class="truncate text-sm">{label}</span>
{/snippet}

{#snippet popout()}
	{#if onPopout}<PreviewPaneButtons {onPopout} {onClose} />{/if}
{/snippet}

<PreviewToolbar groups={[]} leading={controls ?? leading} trailing={onPopout ? popout : undefined} {asTabStrip} />
