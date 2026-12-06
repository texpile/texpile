<script lang="ts">
	import { settings, updateSettings } from '$lib/settings';
	import { readTinymistSettings } from '$lib/languages/typst/intellisense/tinymistSettings';
	import PrefsJsonRow from '../rows/PrefsJsonRow.svelte';

	const valid = $derived(readTinymistSettings(settings.current.tinymistSettings ?? '').valid);
</script>

<PrefsJsonRow
	id="tinymist-settings"
	value={settings.current.tinymistSettings ?? ''}
	placeholder={'{ "formatterPrintWidth": 80 }'}
	{valid}
	onChange={(v) => updateSettings({ tinymistSettings: v })}
/>
