<script lang="ts">
	import { settings, updateSettings } from '$lib/settings';
	import { readTypstyleArgs } from '$lib/languages/typst/intellisense/typstyleArgs';
	import { readTinymistSettings } from '$lib/languages/typst/intellisense/tinymistSettings';
	import PrefsArgsRow from '../rows/PrefsArgsRow.svelte';
	import PrefsJsonRow from '../rows/PrefsJsonRow.svelte';

	const ignored = $derived(readTypstyleArgs(settings.current.typstyleArgs ?? '').ignored);
	const tinymistValid = $derived(readTinymistSettings(settings.current.tinymistSettings ?? '').valid);
</script>

<PrefsArgsRow
	id="typstyle-args"
	value={settings.current.typstyleArgs ?? ''}
	placeholder="--column 80 --wrap-text"
	{ignored}
	onChange={(v) => updateSettings({ typstyleArgs: v })}
/>
<PrefsJsonRow
	id="tinymist-settings"
	value={settings.current.tinymistSettings ?? ''}
	placeholder={'{ "systemFonts": false }'}
	valid={tinymistValid}
	onChange={(v) => updateSettings({ tinymistSettings: v })}
/>
