<script lang="ts">
	import { Languages } from '@lucide/svelte';
	import { settings, updateSettings } from '$lib/settings';
	import { sourceFontValue, textFontValue } from '$lib/chrome/editorTextFont';
	import { changeUiLocale, uiLocaleOptions } from '../prefsOptions';
	import AppearanceMode from '../AppearanceMode.svelte';
	import ThemePicker from '../ThemePicker.svelte';
	import CustomThemePicker from './CustomThemePicker.svelte';
	import FontPicker from './FontPicker.svelte';
	import ReduceMotionSelect from './ReduceMotionSelect.svelte';
	import PrefsRow from '../rows/PrefsRow.svelte';
	import { m } from '$lib/paraglide/messages';
</script>

<PrefsRow id="appearance-mode">
	<AppearanceMode />
</PrefsRow>
<ThemePicker />
<CustomThemePicker />
<PrefsRow id="text-font">
	<FontPicker
		chosen={settings.current.textFont}
		defaultVariable="--typo-base--font-family"
		fontValue={textFontValue}
		onPick={(family) => updateSettings({ textFont: family })}
	/>
</PrefsRow>
<PrefsRow id="source-font">
	<FontPicker
		chosen={settings.current.sourceFont}
		defaultVariable="--source-font-default"
		fontValue={sourceFontValue}
		onPick={(family) => updateSettings({ sourceFont: family })}
	/>
</PrefsRow>
<ReduceMotionSelect />
<!-- the one setting a user may need to find while the UI is in a language they cannot read, so it carries an icon the others do not -->
<PrefsRow id="ui-language" icon={Languages}>
	<!-- sized by its widest label: a fixed width ran long language names under the native arrow -->
	<select
		class="select w-auto min-w-32 text-sm"
		aria-label={m.prefs_language()}
		value={settings.current.uiLocale}
		onchange={changeUiLocale}
	>
		{#each uiLocaleOptions() as l (l.value)}
			<option value={l.value}>{l.label}</option>
		{/each}
	</select>
</PrefsRow>
