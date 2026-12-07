<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';

	type Props = { open: boolean; class?: string };
	const props: Props = $props();
	const { open, class: className = 'size-3.5 shrink-0' } = $derived(props);
</script>

<ChevronRight class="{className} transition-transform duration-(--motion-normal) ease-(--motion-ease) {open ? 'rotate-90' : ''}" />
