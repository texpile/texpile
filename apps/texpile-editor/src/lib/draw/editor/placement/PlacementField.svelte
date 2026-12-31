<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { FIELD_LABEL, NUMBER_AFFIX, NUMBER_BOX, NUMBER_INPUT } from '../ui/panelStyles';
	import {
		ArrowDown,
		ArrowDownLeft,
		ArrowDownRight,
		ArrowLeft,
		ArrowRight,
		ArrowUp,
		ArrowUpLeft,
		ArrowUpRight,
		ChevronDown,
		Dot
	} from '@lucide/svelte';
	import type { NodePlacement, PlaceDirection } from '../figure/figureLanguage';
	import type { FigureEditorState } from '../state/editorState.svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { freeSelected, placeSelected, placeTargets } from './placementCommands';

	const SIDE_LABELS: Record<PlaceDirection, (of: string) => string> = {
		above: (of) => m.figure_placed_above({ of }),
		below: (of) => m.figure_placed_below({ of }),
		left: (of) => m.figure_placed_left({ of }),
		right: (of) => m.figure_placed_right({ of }),
		'above left': (of) => m.figure_placed_above_left({ of }),
		'above right': (of) => m.figure_placed_above_right({ of }),
		'below left': (of) => m.figure_placed_below_left({ of }),
		'below right': (of) => m.figure_placed_below_right({ of })
	};
	const SIDES: (PlaceDirection | null)[] = [
		'above left',
		'above',
		'above right',
		'left',
		null,
		'right',
		'below left',
		'below',
		'below right'
	];
	const ICONS = [ArrowUpLeft, ArrowUp, ArrowUpRight, ArrowLeft, Dot, ArrowRight, ArrowDownLeft, ArrowDown, ArrowDownRight];

	type Props = { editor: FigureEditorState; placement: NodePlacement };
	const props: Props = $props();

	const targets = $derived(placeTargets(props.editor));

	function place(change: Partial<NodePlacement>) {
		return placeSelected(props.editor, { ...props.placement, ...change });
	}
</script>

<div class="px-3 pt-2.5">
	<div class={FIELD_LABEL}>{m.figure_placed()}</div>
	<div class="flex gap-3">
		<div
			class="border-surface-300-700 rounded-container grid shrink-0 grid-cols-3 overflow-hidden border"
			role="group"
			aria-label={m.figure_placed_side()}
		>
			{#each SIDES as side, k (k)}
				{@const Icon = ICONS[k]}
				<button
					class="flex items-center justify-center p-1 {side === props.placement.direction
						? 'bg-primary-tint text-primary-ink'
						: 'hover:preset-tonal'}"
					aria-pressed={side === props.placement.direction}
					aria-label={side ? SIDE_LABELS[side](props.placement.of) : m.figure_placed_at_point()}
					use:tip={side ? SIDE_LABELS[side](props.placement.of) : m.figure_placed_at_point_tip()}
					onclick={() => (side ? place({ direction: side }) : freeSelected(props.editor))}><Icon class="size-3.5" /></button
				>
			{/each}
		</div>
		<div class="flex min-w-0 flex-1 flex-col gap-1.5">
			<label class={NUMBER_BOX}>
				<span class="{NUMBER_AFFIX} w-16 pr-0">{m.figure_placed_distance()}</span>
				<input
					class="{NUMBER_INPUT} font-mono"
					value={props.placement.distance}
					placeholder={m.figure_auto()}
					onchange={(e) => place({ distance: e.currentTarget.value })}
					onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
				/>
			</label>
			<label class={NUMBER_BOX}>
				<span class="{NUMBER_AFFIX} w-16 pr-0">{m.figure_placed_of()}</span>
				<span class="relative flex min-w-0 flex-1 items-center">
					<select
						class="{NUMBER_INPUT} h-full bg-transparent! pr-6 font-mono not-supports-[appearance:base-select]:appearance-none [&::picker-icon]:hidden"
						value={props.placement.of}
						onchange={(e) => place({ of: e.currentTarget.value })}
					>
						{#if !targets.includes(props.placement.of)}<option value={props.placement.of}>{props.placement.of}</option>{/if}
						{#each targets as name (name)}<option value={name}>{name}</option>{/each}
					</select>
					<ChevronDown class="text-muted pointer-events-none absolute right-1.5 size-3.5" />
				</span>
			</label>
		</div>
	</div>
</div>
