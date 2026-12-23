<script lang="ts">
	import { Languages, Type } from '@lucide/svelte';
	import { settings } from '$lib/settings';
	import { changeUiLocale, uiLocaleOptions } from '../prefsOptions';
	import AppearanceMode from '../AppearanceMode.svelte';
	import ThemePicker from '../ThemePicker.svelte';
	import CustomThemePicker from './CustomThemePicker.svelte';
	import { fontConfigurator } from '../fonts/fontConfigurator.svelte';
	import ReduceMotionSelect from './ReduceMotionSelect.svelte';
	import PrefsRow from '../rows/PrefsRow.svelte';
	import { m } from '$lib/paraglide/messages';
</script>

<PrefsRow id="appearance-mode">
	<AppearanceMode />
</PrefsRow>
<ThemePicker />
<CustomThemePicker />
<PrefsRow id="fonts">
	<button type="button" class="btn btn-sm preset-tonal" onclick={() => void fontConfigurator.show()}>
		<Type class="size-4" />
		<span class="cap-center">{m.prefs_fonts_open()}</span>
	</button>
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
