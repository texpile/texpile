<script lang="ts">
	import { Minus, Plus } from '@lucide/svelte';
	import FontRow from './FontRow.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = {
		label: string;
		value: number;
		min: number;
		max: number;
		step: number;
		/** the value as words */
		text: (value: number) => string;
		onChange: (value: number) => void;
	};
	const props: Props = $props();

	// a theme's own size stands between two steps, so a press goes to the next one that reads differently
	function move(direction: 1 | -1): void {
		const steps = props.value / props.step;
		const next = direction === 1 ? Math.floor(steps + 0.1) + 1 : Math.ceil(steps - 0.1) - 1;
		props.onChange(Number(Math.min(props.max, Math.max(props.min, next * props.step)).toFixed(2)));
	}

	function onkeydown(e: KeyboardEvent): void {
		const direction = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
		if (!direction) return;
		e.preventDefault();
		move(direction as 1 | -1);
	}
</script>

<FontRow label={props.label}>
	<div
		class="preset-tonal rounded-base flex h-8 w-full items-center text-sm"
		role="spinbutton"
		tabindex="0"
		aria-label={props.label}
		aria-valuenow={props.value}
		aria-valuemin={props.min}
		aria-valuemax={props.max}
		aria-valuetext={props.text(props.value)}
		{onkeydown}
	>
		<button
			type="button"
			tabindex="-1"
			class="btn-icon btn-icon-sm enabled:hover:preset-tonal"
			aria-label={m.fonts_less()}
			disabled={props.value <= props.min}
			onclick={() => move(-1)}
		>
			<Minus class="size-4" />
		</button>
		<span class="flex-1 text-center font-medium tabular-nums">{props.text(props.value)}</span>
		<button
			type="button"
			tabindex="-1"
			class="btn-icon btn-icon-sm enabled:hover:preset-tonal"
			aria-label={m.fonts_more()}
			disabled={props.value >= props.max}
			onclick={() => move(1)}
		>
			<Plus class="size-4" />
		</button>
	</div>
</FontRow>
