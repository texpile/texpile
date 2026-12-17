<script lang="ts">
	import { settings, updateSettings } from '$lib/settings';
	import { m } from '$lib/paraglide/messages';
	import { openPreferencesAt } from '$lib/stores/dialogStore';
	import PrefsRow from '../rows/PrefsRow.svelte';
	import PrefsSwitchRow from '../rows/PrefsSwitchRow.svelte';

	const brackets = $derived(settings.current.mathCloseBrackets !== false);
</script>

<PrefsSwitchRow id="math-close-brackets" checked={brackets} onChange={(v) => updateSettings({ mathCloseBrackets: v })} />
<!-- a bar only pairs where brackets do, so the row is grayed with why while they are off -->
<PrefsSwitchRow
	id="math-close-bars"
	checked={settings.current.mathCloseBars === true}
	onChange={(v) => updateSettings({ mathCloseBars: v })}
	why={brackets ? '' : m.prefs_math_close_bars_needs_brackets()}
/>
<PrefsSwitchRow
	id="math-superscript-exit"
	checked={settings.current.mathSuperscriptExit === true}
	onChange={(v) => updateSettings({ mathSuperscriptExit: v })}
/>
<PrefsRow id="math-shortcuts">
	<button type="button" class="btn btn-sm preset-tonal shrink-0" onclick={() => openPreferencesAt('snippets')}>
		<span class="cap-center">{m.prefs_math_shortcuts_open()}</span>
	</button>
</PrefsRow>
