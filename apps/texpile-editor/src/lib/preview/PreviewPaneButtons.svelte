<script lang="ts">
	import { PanelRightClose, PictureInPicture2 } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = { onPopout: () => void; onClose?: (() => void) | null };
	const props: Props = $props();
</script>

<button onclick={props.onPopout} use:tip={m.wsview_popout_preview()} aria-label={m.wsview_popout_preview()}>
	<PictureInPicture2 size={16} />
</button>
{#if props.onClose}
	<button onclick={props.onClose} use:tip={m.wsview_close_preview()} aria-label={m.wsview_close_preview()}>
		<PanelRightClose size={16} />
	</button>
{/if}
