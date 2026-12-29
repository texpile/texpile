<script lang="ts">
	// the title bar's way to the Agent tab, there only where the agent can run: a bar button is never grayed.
	// The demo keeps the desktop app's row, and the tab says why
	import { Sparkles } from '@lucide/svelte';
	import DockTabCount from '$lib/terminal/DockTabCount.svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { withKeyLabel } from '$lib/keybindings/keybindings.svelte';
	import { m } from '$lib/paraglide/messages';
	import { agentUnavailable } from '../agentAvailability';
	import { aiTurnedOff } from '$lib/ai/agent/aiAgent.svelte';
	import { inDemo } from '$lib/demo/inDemo';
	import { agentSession } from '../agentSession.svelte';

	type Props = { class: string; onOpen: () => void };
	const props: Props = $props();
</script>

{#if !aiTurnedOff() && (inDemo || !agentUnavailable())}
	<button
		class="{props.class} gap-1"
		onclick={props.onOpen}
		use:tip={withKeyLabel((combo) => `${m.agent_panel_tab()} (${combo})`, 'view.agent')}
		aria-label={m.agent_panel_tab()}
	>
		<span class="flex h-[1lh] items-center"><Sparkles class="size-3.5" /></span>
		<!-- the tab's count: the agent is waiting on an answer -->
		{#if agentSession.asks.length > 0}
			<DockTabCount count={agentSession.asks.length} tone="warning" />
		{/if}
	</button>
{/if}
