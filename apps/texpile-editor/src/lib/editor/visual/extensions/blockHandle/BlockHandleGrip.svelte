<script lang="ts">
	import { tip } from '$lib/components/tooltip.svelte';
	import { GripVertical } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';

	type BlockHandleGripProps = {
		onSelect: () => void;
		onGrab: (event: PointerEvent) => void;
	};
	const props: BlockHandleGripProps = $props();
</script>

<button
	type="button"
	class="block-handle-btn cursor-grab touch-none"
	aria-label={m.blockhandle_drag_move()}
	use:tip={m.blockhandle_drag_move()}
	onclick={props.onSelect}
	onpointerdown={props.onGrab}
>
	<GripVertical class="size-4" />
</button>
