<script lang="ts">
	import { Popover, Portal } from '@skeletonlabs/skeleton-svelte';
	import { inEditorPane } from '$lib/editor/visual/editorPanePositioning';
	import type { GearPlace } from '$lib/editor/visual/extensions/blockHandle/blockSettings';
	import type { PanelProps } from '$lib/editor/visual/extensions/blockHandle/settingsPanelOffer.svelte';
	import { renameNodeLabel } from '$lib/editor/visual/renameNodeLabel';
	import { m } from '$lib/paraglide/messages';

	const props: PanelProps = $props();

	let open = $state(false);
	let typed = $state('');
	let place = $state.raw<GearPlace | null>(null);
	const typst = $derived(!!props.view.state.schema.nodes.typ_ref);
	const positioning = $derived(
		inEditorPane({ placement: 'bottom-end', offset: { mainAxis: 4 }, ...(place ? { getAnchorRect: place } : {}) })
	);

	export function openAt(at: GearPlace | null): void {
		place = at;
		typed = String(props.node.attrs.label ?? '');
		open = true;
	}

	function commit(): void {
		typed = renameNodeLabel(props.view, props.getPos, props.node, typed);
	}
</script>

<Popover {open} onOpenChange={(e) => (open = e.open)} {positioning}>
	<Portal>
		<Popover.Positioner class="z-floating-ui">
			<Popover.Content class="card bg-surface-50-950 border-surface-300-700 min-w-[250px] border p-3 shadow-lg">
				<label class="label">
					<span>
						{typst ? m.tablewrap_typst_label() : m.tablewrap_latex_label()}
						<span class="text-muted text-sm">{typst ? m.tablewrap_typst_label_hint() : m.tablewrap_latex_label_hint()}</span>
					</span>
					<input
						type="text"
						class="input text-sm"
						bind:value={typed}
						onblur={commit}
						onkeydown={(e) => e.key === 'Enter' && commit()}
						placeholder={m.headingsettings_label_placeholder()}
					/>
				</label>
			</Popover.Content>
		</Popover.Positioner>
	</Portal>
</Popover>
