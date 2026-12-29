<script lang="ts">
	// the top bar's switch between editing the document, suggesting changes to it and only viewing it
	import MenuDropdown from '$lib/menus/MenuDropdown.svelte';
	import { ChevronDown, Eye, Pencil, SquarePen } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';
	import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
	import { viewOnly } from '$lib/comments/activeSuggestions.svelte';

	export type PickedMode = 'editing' | 'suggesting' | 'viewing';

	// `compact`: the title bar's, unboxed at the bar's height
	const props: { mode: PickedMode; onChange: (mode: PickedMode) => void; compact?: boolean } = $props();
	const quiet = $derived(props.compact ? 'hover:preset-tonal' : 'preset-outlined-surface-200-800 bg-surface-50-950 hover:preset-tonal');

	const groups = $derived([
		{
			options: [
				...(viewOnly.current
					? []
					: [
							{
								value: 'editing',
								label: m.suggest_mode_editing(),
								note: m.suggest_mode_editing_note(),
								icon: Pencil,
								checked: props.mode === 'editing'
							}
						]),
				...(mirrorStatus.noReview || viewOnly.current
					? []
					: [
							{
								value: 'suggesting',
								label: m.suggest_mode_suggesting(),
								note: m.suggest_mode_suggesting_note(),
								icon: SquarePen,
								checked: props.mode === 'suggesting'
							}
						]),
				{
					value: 'viewing',
					label: m.suggest_mode_viewing(),
					note: m.suggest_mode_viewing_note(),
					icon: Eye,
					checked: props.mode === 'viewing'
				}
			]
		}
	]);

	const labels = $derived({
		editing: m.suggest_mode_editing(),
		suggesting: m.suggest_mode_suggesting(),
		viewing: m.suggest_mode_viewing()
	});
	const tips = $derived({ editing: m.suggest_mode_off(), suggesting: m.suggest_mode_on(), viewing: m.suggest_mode_viewing_note() });

	function pick(value: string) {
		if (value !== props.mode) props.onChange(value as PickedMode);
	}
</script>

<MenuDropdown {groups} placement="bottom-end" onSelect={pick}>
	{#snippet trigger(attrs)}
		<button
			{...attrs}
			class="btn btn-xs gap-1 {props.mode === 'suggesting' ? 'preset-filled-primary-500' : quiet} {props.compact
				? 'h-[22px] px-1.5'
				: 'h-7'}"
			aria-label={`${m.suggest_mode_picker()}: ${labels[props.mode]}`}
			use:tip={tips[props.mode]}
		>
			{#if props.mode === 'suggesting'}<SquarePen class="size-3.5" />{:else if props.mode === 'viewing'}<Eye
					class="size-3.5"
				/>{:else}<Pencil class="size-3.5" />{/if}
			<ChevronDown class="size-3" />
		</button>
	{/snippet}
</MenuDropdown>
