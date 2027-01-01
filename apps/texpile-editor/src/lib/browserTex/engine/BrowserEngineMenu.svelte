<script lang="ts">
	// the chevron beside the browser's Compile, which has no command to configure: it picks the engine
	import { ChevronDown } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { menuPanelClass } from '$lib/menus/menuStyles';
	import { m } from '$lib/paraglide/messages';
	import { AnchoredMenu } from '$lib/pdf-view/anchoredMenu.svelte';
	import { COMPILE_TONE, type CompileTone } from '$lib/preview/CompileButton.svelte';
	import BrowserEngineRows from './BrowserEngineRows.svelte';

	type Props = { tone: CompileTone; compact: boolean };
	const { tone, compact }: Props = $props();

	const menu = new AnchoredMenu('start');
</script>

<button
	class="btn btn-xs {COMPILE_TONE[tone]} rounded-l-none border-l-0 {compact ? 'h-[22px] px-0.5' : 'h-7 px-1'}"
	bind:this={menu.button}
	onclick={menu.toggle}
	use:tip={m.wsview_compile_options()}
	aria-label={m.wsview_compile_options()}
	aria-haspopup="menu"
	aria-expanded={menu.open}
>
	<ChevronDown class="{compact ? 'size-3' : 'size-3.5'} transition-transform {menu.open ? 'rotate-180' : ''}" />
</button>
{#if menu.open}
	<div bind:this={menu.el} class="{menuPanelClass} fixed z-1300 flex min-w-40 flex-col" style={menu.style} role="menu">
		<BrowserEngineRows close={menu.close} />
	</div>
{/if}
