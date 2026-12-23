<script lang="ts">
	import FontPicker from './FontPicker.svelte';
	import FontRow from './FontRow.svelte';
	import VisualFontControls from './VisualFontControls.svelte';
	import SourceFontControls from './SourceFontControls.svelte';
	import TerminalFontControls from './TerminalFontControls.svelte';
	import { appFontValue, themeFontName } from '$lib/fonts/fontFamilies';
	import { areaChanged, areaDefaults, type FontArea } from '$lib/fonts/fontSettings';
	import { settings, updateSettings } from '$lib/settings';
	import { themeEpoch } from '$lib/theme';
	import { isDesktop } from '$lib/workspace/fileSystem';
	import { m } from '$lib/paraglide/messages';

	type Props = { area: FontArea; onArea: (area: FontArea) => void };
	const props: Props = $props();

	const TABS = [
		{ area: 'text', label: m.fonts_tab_visual() },
		{ area: 'source', label: m.fonts_tab_source() },
		...(isDesktop() ? [{ area: 'terminal', label: m.wsview_terminal_label() } as const] : [])
	] as const;

	const themeFont = $derived.by(() => {
		void themeEpoch.current;
		return themeFontName(getComputedStyle(document.documentElement).getPropertyValue('--typo-base--font-family'));
	});
</script>

<div class="border-surface-200-800 bg-surface-100-900 flex min-h-0 flex-col gap-2 overflow-y-auto border-r p-4">
	<FontRow label={m.fonts_app()}>
		<FontPicker
			label={m.fonts_app()}
			chosen={settings.current.appFont}
			defaultLabel={themeFont ? m.fonts_from_theme({ font: themeFont }) : m.fonts_system()}
			fontValue={appFontValue}
			onPick={(appFont) => updateSettings({ appFont })}
		/>
	</FontRow>
	<div class="preset-tonal rounded-base my-2 flex gap-0.5 p-1" role="tablist">
		{#each TABS as tab (tab.area)}
			<button
				type="button"
				role="tab"
				aria-selected={props.area === tab.area}
				class="rounded-base h-7 min-w-0 flex-1 truncate px-1 text-sm {props.area === tab.area
					? 'bg-surface-50-950 text-surface-950-50 font-medium'
					: 'text-muted'}"
				onclick={() => props.onArea(tab.area)}
			>
				{tab.label}
			</button>
		{/each}
	</div>
	{#if props.area === 'text'}<VisualFontControls />
	{:else if props.area === 'source'}<SourceFontControls />
	{:else}<TerminalFontControls />{/if}
	{#if areaChanged(props.area, settings.current)}
		<button type="button" class="btn btn-sm hover:preset-tonal self-end" onclick={() => updateSettings(areaDefaults(props.area))}>
			{m.fonts_reset()}
		</button>
	{/if}
	<p class="text-muted mt-auto pt-4 text-xs">{m.fonts_theme_note()}</p>
</div>
