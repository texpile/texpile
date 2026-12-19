<script lang="ts">
	// at the top of the window it sits beside the preview's bar, so it is drawn as one
	import { PanelBottom, PanelRightClose } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';
	import PreviewToolbar from '$lib/preview/PreviewToolbar.svelte';
	import DockTabCount from '$lib/terminal/DockTabCount.svelte';
	import AgentStripControls from '../ui/strip/AgentStripControls.svelte';
	import { agentSession } from '../agentSession.svelte';
	import { agentSide } from './agentSide.svelte';

	type Props = { onMoveToBottom: () => void };
	const props: Props = $props();
</script>

{#snippet title()}
	<span class="flex min-w-0 items-center gap-1 text-sm">
		<span class="cap-center truncate">{m.agent_panel_tab()}</span>
		{#if agentSession.asks.length > 0}
			<DockTabCount count={agentSession.asks.length} tone="warning" />
		{/if}
	</span>
{/snippet}

{#snippet controls()}
	<AgentStripControls />
{/snippet}

{#snippet paneButtons()}
	<button use:tip={m.agent_side_to_bottom()} aria-label={m.agent_side_to_bottom()} onclick={props.onMoveToBottom}>
		<PanelBottom />
	</button>
	<button use:tip={m.agent_side_hide()} aria-label={m.agent_side_hide()} onclick={() => agentSide.setOpen(false)}>
		<PanelRightClose />
	</button>
{/snippet}

<div class="contents [&_svg.lucide]:size-4">
	<PreviewToolbar groups={[{ id: 'agent', pinned: true, render: controls }]} leading={title} trailing={paneButtons} asTabStrip />
</div>
