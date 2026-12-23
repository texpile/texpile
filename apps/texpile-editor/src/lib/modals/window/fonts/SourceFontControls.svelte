<script lang="ts">
	import { Switch } from '@skeletonlabs/skeleton-svelte';
	import FontRow from './FontRow.svelte';
	import FontPicker from './FontPicker.svelte';
	import FontStepper from './FontStepper.svelte';
	import { lineHeightText, pxText, spacingText, weightText } from './fontValueText';
	import { SAME_AS_APP, sourceFontValue, themeFontName } from '$lib/fonts/fontFamilies';
	import { settings, updateSettings } from '$lib/settings';
	import { themeEpoch } from '$lib/theme';
	import { m } from '$lib/paraglide/messages';

	const themeFont = $derived.by(() => {
		void themeEpoch.current;
		return themeFontName(getComputedStyle(document.documentElement).getPropertyValue('--source-font-default'));
	});
</script>

<FontRow label={m.fonts_font()}>
	<FontPicker
		label={m.fonts_font()}
		chosen={settings.current.sourceFont}
		defaultLabel={themeFont ? m.fonts_from_theme({ font: themeFont }) : m.fonts_system()}
		follow={{ value: SAME_AS_APP, label: m.fonts_same_app() }}
		fontValue={sourceFontValue}
		onPick={(sourceFont) => updateSettings({ sourceFont })}
	/>
</FontRow>
<FontStepper
	label={m.fonts_weight()}
	value={settings.current.sourceWeight}
	min={300}
	max={600}
	step={100}
	text={weightText}
	onChange={(sourceWeight) => updateSettings({ sourceWeight })}
/>
<FontRow label={m.fonts_ligatures()}>
	<Switch checked={settings.current.sourceLigatures} onCheckedChange={(d) => updateSettings({ sourceLigatures: d.checked })}>
		<Switch.Control><Switch.Thumb /></Switch.Control>
		<Switch.HiddenInput aria-label={m.fonts_ligatures()} />
	</Switch>
</FontRow>
<FontStepper
	label={m.fonts_size()}
	value={settings.current.sourceSize}
	min={10}
	max={24}
	step={1}
	text={pxText}
	onChange={(sourceSize) => updateSettings({ sourceSize })}
/>
<FontStepper
	label={m.fonts_line_height()}
	value={settings.current.sourceLineHeight}
	min={1.2}
	max={2.4}
	step={0.05}
	text={lineHeightText}
	onChange={(sourceLineHeight) => updateSettings({ sourceLineHeight })}
/>
<FontStepper
	label={m.fonts_letter_spacing()}
	value={settings.current.sourceSpacing}
	min={-0.03}
	max={0.12}
	step={0.01}
	text={spacingText}
	onChange={(sourceSpacing) => updateSettings({ sourceSpacing })}
/>
