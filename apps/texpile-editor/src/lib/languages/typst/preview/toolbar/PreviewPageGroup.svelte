<script lang="ts">
	import { tip } from '$lib/components/tooltip.svelte';
	import { ChevronUp, ChevronDown } from '@lucide/svelte';
	import PageField from '$lib/preview/zoom/PageField.svelte';
	import type { PreviewFrameView } from './previewFrameView.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = { view: PreviewFrameView };
	const props: Props = $props();
	const view = $derived(props.view);
</script>

<PageField page={view.page} total={view.pages} label={m.draft_toolbar_page_aria()} ongo={(n) => view.goToPage(n)} />
<button
	onclick={() => view.goToPage(view.page - 1)}
	disabled={view.page <= 1}
	use:tip={m.draft_toolbar_prev_page()}
	aria-label={m.draft_toolbar_prev_page()}
>
	<ChevronUp size={16} />
</button>
<button
	onclick={() => view.goToPage(view.page + 1)}
	disabled={view.page >= view.pages}
	use:tip={m.draft_toolbar_next_page()}
	aria-label={m.draft_toolbar_next_page()}
>
	<ChevronDown size={16} />
</button>
