<script lang="ts">
	import { settings, updateSettings } from '$lib/settings';
	import { readTypstyleArgs } from '$lib/languages/typst/intellisense/typstyleArgs';
	import PrefsArgsRow from '../rows/PrefsArgsRow.svelte';

	const ignored = $derived(readTypstyleArgs(settings.current.typstyleArgs ?? '').ignored);
</script>

<PrefsArgsRow
	id="typstyle-args"
	value={settings.current.typstyleArgs ?? ''}
	placeholder="--column 80 --wrap-text"
	{ignored}
	onChange={(v) => updateSettings({ typstyleArgs: v })}
/>
