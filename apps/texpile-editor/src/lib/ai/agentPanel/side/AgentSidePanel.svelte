<script lang="ts">
	// the Agent panel as a column at the window's right edge, beside the document and the PDF
	import PaneSplitter from '$lib/components/pane/PaneSplitter.svelte';
	import { m } from '$lib/paraglide/messages';
	import AgentPanel from '../ui/AgentPanel.svelte';
	import AgentSideHeader from './AgentSideHeader.svelte';
	import { agentSide, sideWidthIn, type SideRoom } from './agentSide.svelte';

	type Props = {
		onOpenTerminal: () => void;
		onMoveToBottom: () => void;
		room: SideRoom;
		/** the width the panel takes from the window, 0 once it goes */
		onWidth: (width: number) => void;
	};
	const props: Props = $props();
	const width = $derived(sideWidthIn(agentSide.width, props.room));

	$effect(() => {
		props.onWidth(width);
		return () => props.onWidth(0);
	});
</script>

<PaneSplitter
	resizable
	resizeLabel={m.agent_side_resize_aria()}
	onStartResize={(e) => agentSide.startResize(e, props.room)}
	onResizeByKey={(e) => agentSide.resizeByKey(e, props.room)}
	class="z-30"
/>
<aside class="flex min-h-0 shrink-0 flex-col" style="width: {width}px">
	<AgentSideHeader onMoveToBottom={props.onMoveToBottom} />
	<div class="bg-surface-50-950 relative min-h-0 flex-1 overflow-hidden">
		<AgentPanel onOpenTerminal={props.onOpenTerminal} />
	</div>
</aside>
