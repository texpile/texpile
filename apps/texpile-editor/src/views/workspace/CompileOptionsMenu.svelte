<script lang="ts">
	// the Compile button's chevron menu: actions on the compile's output, then the command itself
	import { BrushCleaning, FolderOpen, RotateCcw, Settings2 } from '@lucide/svelte';
	import type { Component } from 'svelte';
	import BrowserEngineRows from '$lib/browserTex/engine/BrowserEngineRows.svelte';
	import { isTypst, mainOfProject } from '$lib/collab/compile/browserCompile.svelte';
	import { unavailableTip } from '$lib/components/tooltip.svelte';
	import { inDemo } from '$lib/demo/inDemo';
	import { menuItemClass, menuPanelClass, separatorClass } from '$lib/menus/menuStyles';
	import { m } from '$lib/paraglide/messages';
	import type { AnchoredMenu } from '$lib/pdf-view/anchoredMenu.svelte';

	type Props = {
		menu: AnchoredMenu;
		onConfigure: () => void;
		/** latexmk -gg and -c (compileResolve); both rows show only when those apply */
		onFromScratch: () => void;
		onCleanAux: () => void;
		latexmkActions: boolean;
		onShowOutput: () => void;
		/** a compiled PDF exists to reveal; the row stays, greyed, so it is discoverable */
		outputAvailable: boolean;
	};
	let { menu, onConfigure, onFromScratch, onCleanAux, latexmkActions, onShowOutput, outputAvailable }: Props = $props();

	const ROW = `${menuItemClass} whitespace-nowrap`;
	function pick(action: () => void) {
		menu.close();
		action();
	}
</script>

{#snippet row(Icon: Component<{ class?: string }>, label: string, action: () => void, enabled = true, inTheDemo = false)}
	{#if inDemo && !inTheDemo}
		<button class="{ROW} data-[disabled]:cursor-default" aria-disabled="true" data-disabled use:unavailableTip={m.demo_needs_desktop()}>
			<Icon class="size-4 shrink-0" />
			<span class="cap-center">{label}</span>
		</button>
	{:else}
		<button class={ROW} onclick={() => pick(action)} disabled={!enabled}>
			<Icon class="size-4 shrink-0" />
			<span class="cap-center">{label}</span>
		</button>
	{/if}
{/snippet}

{#if menu.open}
	<div bind:this={menu.el} class="{menuPanelClass} fixed z-1300 flex min-w-48 flex-col" style={menu.style} role="menu">
		{#if inDemo && !isTypst(mainOfProject())}
			<BrowserEngineRows close={menu.close} />
			<div class={separatorClass}></div>
		{/if}
		{#if latexmkActions}
			{@render row(RotateCcw, m.wsview_recompile_from_scratch(), onFromScratch)}
			{@render row(BrushCleaning, m.wsview_clean_aux_files(), onCleanAux)}
		{/if}
		{@render row(FolderOpen, m.wsview_show_output_in_folder(), onShowOutput, outputAvailable)}
		<!-- a lone row over a divider reads as a menu missing half; the divider needs a group above it -->
		{#if latexmkActions}
			<div class={separatorClass}></div>
		{/if}
		{@render row(Settings2, m.wsview_configure_compile_command(), onConfigure, true, true)}
	</div>
{/if}
