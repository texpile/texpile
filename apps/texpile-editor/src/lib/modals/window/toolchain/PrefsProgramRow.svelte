<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { Switch } from '@skeletonlabs/skeleton-svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { toolchainProbe } from '../toolchainProbe.svelte';
	import { toolDirs } from '../toolDirs.svelte';
	import PrefsRow from '../rows/PrefsRow.svelte';
	import { problemText, programWithVersion } from './toolchainRows';
	import type { PrefsRowId } from '../search/prefsRows';
	import { m } from '$lib/paraglide/messages';

	type Props = {
		id: PrefsRowId;
		program: string;
		installUrl: string;
		installLabel: string;
		/** for a program the writer can turn off */
		checked?: boolean;
		onChange?: (on: boolean) => void;
	};
	const props: Props = $props();

	if (!toolchainProbe.checked && !toolchainProbe.probing) void toolchainProbe.run();
	const probe = $derived(toolchainProbe.probeFor(props.program));
	const off = $derived(props.checked === false);
</script>

{#snippet status()}
	{#if !probe}
		<span class="text-faint text-sm">{m.prefs_toolchain_checking()}</span>
	{:else if !probe.found}
		<div class="flex items-center gap-3">
			<span class="text-faint text-sm">{m.prefs_toolchain_missing()}</span>
			<button type="button" class="btn btn-sm preset-tonal" onclick={() => void toolDirs.locate(props.program)} disabled={toolDirs.busy}>
				{m.prefs_toolchain_locate()}
			</button>
		</div>
	{:else if probe.broken}
		<div class="flex items-center gap-3">
			<span class="text-warning-ink text-sm" use:tip={probe.detail}>{problemText(probe)}</span>
			<button type="button" class="btn btn-sm preset-tonal" onclick={() => void toolchainProbe.run()} disabled={toolchainProbe.probing}>
				{m.prefs_toolchain_recheck()}
			</button>
		</div>
	{:else}
		<span class="text-muted flex items-center gap-1.5 text-sm" use:tip={probe.path}>
			<Check class="text-success-ink size-4 shrink-0" />
			<span class="cap-center font-mono">{programWithVersion(props.program, probe.detail)}</span>
		</span>
	{/if}
{/snippet}

<PrefsRow id={props.id}>
	{#snippet below()}
		{#if !off && probe && !probe.found}
			<a class="anchor text-xs" href={props.installUrl} target="_blank" rel="noopener noreferrer">{props.installLabel}</a>
		{/if}
	{/snippet}
	{#snippet children(def)}
		<div class="flex items-center gap-3">
			{#if !off}{@render status()}{/if}
			{#if props.onChange}
				<Switch checked={!off} onCheckedChange={(d) => props.onChange?.(d.checked)}>
					<Switch.Control><Switch.Thumb /></Switch.Control>
					<Switch.HiddenInput aria-label={def.label()} />
				</Switch>
			{/if}
		</div>
	{/snippet}
</PrefsRow>
