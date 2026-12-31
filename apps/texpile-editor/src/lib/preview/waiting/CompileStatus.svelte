<script lang="ts">
	// how far a compile is, beside Stop while the last PDF stays on screen
	import { m } from '$lib/paraglide/messages';
	import { getLocale } from '$lib/paraglide/runtime';
	import type { CompileProgress } from './compileProgress.svelte';

	const props: { progress: CompileProgress } = $props();
	const { started, received } = $derived(props.progress);
	const percent = $derived(new Intl.NumberFormat(getLocale(), { style: 'percent' }).format(received));
	const text = $derived.by(() => {
		if (started.at(-1)?.step !== 'download') return m.compile_status_compiling();
		return received ? m.compile_status_downloading_share({ percent }) : m.compile_status_downloading();
	});
</script>

<span class="cap-center text-sm whitespace-nowrap tabular-nums">{text}</span>
