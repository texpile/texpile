<script lang="ts">
	import FontRow from './FontRow.svelte';
	import FontPicker from './FontPicker.svelte';
	import FontStepper from './FontStepper.svelte';
	import { lineHeightText, pxText, weightText } from './fontValueText';
	import { sourceFontValue } from '$lib/fonts/fontFamilies';
	import { settings, updateSettings } from '$lib/settings';
	import { m } from '$lib/paraglide/messages';
</script>

<FontRow label={m.fonts_font()}>
	<FontPicker
		label={m.fonts_font()}
		chosen={settings.current.terminalFont}
		defaultLabel={m.fonts_same_source()}
		fontValue={sourceFontValue}
		onPick={(terminalFont) => updateSettings({ terminalFont })}
	/>
</FontRow>
<FontStepper
	label={m.fonts_weight()}
	value={settings.current.terminalWeight}
	min={300}
	max={600}
	step={100}
	text={weightText}
	onChange={(terminalWeight) => updateSettings({ terminalWeight })}
/>
<FontStepper
	label={m.fonts_size()}
	value={settings.current.terminalSize}
	min={10}
	max={24}
	step={1}
	text={pxText}
	onChange={(terminalSize) => updateSettings({ terminalSize })}
/>
<FontStepper
	label={m.fonts_line_height()}
	value={settings.current.terminalLineHeight}
	min={1}
	max={2}
	step={0.05}
	text={lineHeightText}
	onChange={(terminalLineHeight) => updateSettings({ terminalLineHeight })}
/>
<FontStepper
	label={m.fonts_letter_spacing()}
	value={settings.current.terminalSpacing}
	min={-1}
	max={4}
	step={1}
	text={(px) => (px === 0 ? m.fonts_letter_spacing_normal() : pxText(px))}
	onChange={(terminalSpacing) => updateSettings({ terminalSpacing })}
/>
