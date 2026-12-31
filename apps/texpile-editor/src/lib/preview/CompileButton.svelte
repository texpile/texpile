<script lang="ts" module>
	/**
	 * The four states the compile slot can be in, and the tonal preset each wears: the state's colour
	 * at the far end for the mode (deep on dark, pale on light) with its ink on top, so the slot reads
	 * as Texpile's own control rather than as the toolbar's one filled action.
	 *
	 * The hairline is the button's OWN hue at 30%, not a solid one: a full-strength outline round
	 * a pale fill reads as a highlight ring rather than an edge. At 30% it is enough to separate
	 * the button from the toolbar behind it and nothing more.
	 *
	 * `filter-none` on hover overrides Skeleton's own `.btn` hover, which is
	 * `filter: brightness(125%)` in light mode (and 75% in dark). Brightening a tint takes the label
	 * and the hairline with it, since a filter applies to the whole element - that is the glow. One
	 * step deeper in the same hue is what a hover should do at both ends. It is important because
	 * Skeleton's selector, `.btn:not(:disabled):hover`, outranks a hover utility's.
	 */
	export type CompileTone = 'primary' | 'success' | 'warning' | 'error';
	export const COMPILE_TONE: Record<CompileTone, string> = {
		primary: 'preset-tonal-primary border border-primary-wash hover:filter-none! hover:bg-primary-tonal-hover',
		success: 'preset-tonal-success border border-success-wash hover:filter-none! hover:bg-success-tonal-hover',
		warning: 'preset-tonal-warning border border-warning-wash hover:filter-none! hover:bg-warning-tonal-hover',
		error: 'preset-tonal-error border border-error-wash hover:filter-none! hover:bg-error-tonal-hover'
	};
</script>

<script lang="ts">
	// The left half of the topbar's compile split-button. One element wearing whichever state the
	// toolbar is in - Compile, Preview, Live, Paused, Stop - because those differed only in colour,
	// icon, label and click, and five near-identical <button> blocks drifted apart every time one
	// of them was touched. The chevron beside it is the caller's (it belongs to the menu, not to a
	// state) and reads its colour from COMPILE_TONE above, so the pair always matches.
	import { tip } from '$lib/components/tooltip.svelte';
	import type { Component } from 'svelte';

	type Props = {
		tone: CompileTone;
		label: string;
		/** what is going on, shown in the label's place; the label stays the button's name */
		status?: string;
		/** the words of every state, which set the width */
		faces?: string[];
		title: string;
		onclick: () => void;
		/** lucide icon for the leading slot; omit when `dot` marks a running state instead */
		icon?: Component | null;
		/** the filled status dot the live/running states use in place of an icon */
		dot?: boolean;
		/** greyed and inert; the title says why. Enforcement is in runCompile, not here. */
		disabled?: boolean;
		/** the title bar's: the icon alone, at the bar's height */
		compact?: boolean;
		/** no options menu beside it */
		alone?: boolean;
	};
	let {
		tone,
		label,
		status,
		faces = [],
		title,
		onclick,
		icon = null,
		dot = false,
		disabled = false,
		compact = false,
		alone = false
	}: Props = $props();
</script>

{#snippet face(text: string)}
	<span class="cap-center tabular-nums @max-[22rem]:hidden">{text}</span>
{/snippet}

<!-- every state's words lie in one cell, so the button is as wide as the longest in any language and font: one that
     resized as the state changed made the whole group jump -->
<button
	class="btn btn-xs {COMPILE_TONE[tone]} {compact
		? 'h-[22px] px-1.5'
		: 'h-7 min-w-24 px-1.5 @max-[22rem]:min-w-0 @max-[22rem]:px-2'} whitespace-nowrap disabled:pointer-events-none disabled:opacity-50"
	class:rounded-r-none={!alone}
	{onclick}
	use:tip={title}
	aria-label={label}
	{disabled}
>
	<span class="grid">
		{#if !compact}
			{#each faces as text (text)}
				<span class="invisible col-start-1 row-start-1 flex items-center gap-1.5"
					><span class="size-4 shrink-0"></span>{@render face(text)}</span
				>
			{/each}
		{/if}
		<span class="col-start-1 row-start-1 flex items-center justify-center gap-1.5">
			{#if dot}
				<!-- the dot rides inside a size-4 box, the exact slot the icons occupy: the button's height
				     is content-driven, and a bare 8px dot let the Live state come out ~3px shorter than the
				     icon states - and ~1px shorter than its own chevron half, which pokes past the seam -->
				<span class="flex size-4 items-center justify-center">
					<span class="bg-success-500 size-2 rounded-full"></span>
				</span>
			{:else if icon}
				{@const Icon = icon}
				<Icon class={compact ? 'size-3.5' : 'size-4'} />
			{/if}
			{#if !compact}{@render face(status ?? label)}{/if}
		</span>
	</span>
</button>
