<script lang="ts">
	import FontRow from './FontRow.svelte';
	import FontPicker from './FontPicker.svelte';
	import FontStepper from './FontStepper.svelte';
	import { lineHeightText, pxText, spacingText, weightText } from './fontValueText';
	import { appFontValue } from '$lib/fonts/fontFamilies';
	import { themeTextSize } from '$lib/fonts/themeTextSize';
	import { settings, updateSettings } from '$lib/settings';
	import { themeEpoch } from '$lib/theme';
	import { m } from '$lib/paraglide/messages';

	const themeText = $derived.by(() => {
		void themeEpoch.current;
		return themeTextSize();
	});
</script>

<FontRow label={m.prefs_text_font()}>
	<FontPicker
		label={m.prefs_text_font()}
		chosen={settings.current.textFont}
		defaultLabel={m.fonts_same_app()}
		fontValue={appFontValue}
		onPick={(textFont) => updateSettings({ textFont })}
	/>
</FontRow>
<FontRow label={m.fonts_heading()}>
	<FontPicker
		label={m.fonts_heading()}
		chosen={settings.current.headingFont}
		defaultLabel={m.fonts_same_text()}
		fontValue={appFontValue}
		onPick={(headingFont) => updateSettings({ headingFont })}
	/>
</FontRow>
<FontStepper
	label={m.fonts_weight()}
	value={settings.current.textWeight}
	min={300}
	max={600}
	step={100}
	text={weightText}
	onChange={(textWeight) => updateSettings({ textWeight })}
/>
<FontStepper
	label={m.fonts_size()}
	value={settings.current.textSize || themeText.size}
	min={12}
	max={26}
	step={1}
	text={pxText}
	onChange={(textSize) => updateSettings({ textSize })}
/>
<FontStepper
	label={m.fonts_line_height()}
	value={settings.current.textLineHeight || themeText.lineHeight}
	min={1.2}
	max={2.4}
	step={0.05}
	text={lineHeightText}
	onChange={(textLineHeight) => updateSettings({ textLineHeight })}
/>
<FontStepper
	label={m.fonts_letter_spacing()}
	value={settings.current.textSpacing}
	min={-0.03}
	max={0.12}
	step={0.01}
	text={spacingText}
	onChange={(textSpacing) => updateSettings({ textSpacing })}
/>
