<script lang="ts">
	// the engines the browser can compile with, as rows of a menu
	import { Check } from '@lucide/svelte';
	import { menuGroupLabelClass, menuItemClass } from '$lib/menus/menuStyles';
	import { m } from '$lib/paraglide/messages';
	import type { Engine } from '$lib/workspace/compileCommand';
	import { browserEngine, pickBrowserEngine } from './browserEngine.svelte';
	import { ENGINE_NAMES } from './engineNames';

	const { close }: { close: () => void } = $props();

	const engines = Object.keys(ENGINE_NAMES) as Engine[];

	function pick(engine: Engine): void {
		close();
		pickBrowserEngine(engine);
	}
</script>

<div class={menuGroupLabelClass}>{m.wsview_engine_label()}</div>
{#each engines as engine (engine)}
	<button class={menuItemClass} role="menuitemradio" aria-checked={browserEngine() === engine} onclick={() => pick(engine)}>
		<span class="cap-center flex-1 text-left">{ENGINE_NAMES[engine]}</span>
		{#if browserEngine() === engine}<Check class="size-4 shrink-0" />{/if}
	</button>
{/each}
