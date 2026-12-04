<script lang="ts">
	import { settings, updateSettings } from '$lib/settings';
	import { readTypstyleArgs } from '$lib/languages/typst/intellisense/typstyleArgs';
	import PrefsSwitchRow from '../rows/PrefsSwitchRow.svelte';
	import PrefsArgsRow from '../rows/PrefsArgsRow.svelte';

	const ignored = $derived(readTypstyleArgs(settings.current.typstyleArgs ?? '').ignored);
</script>

<PrefsSwitchRow
	id="typst-preview-follow"
	checked={settings.current.typstPreviewFollow === true}
	onChange={(v) => updateSettings({ typstPreviewFollow: v })}
/>
<PrefsArgsRow
	id="typstyle-args"
	value={settings.current.typstyleArgs ?? ''}
	placeholder="--column 80 --wrap-text"
	{ignored}
	onChange={(v) => updateSettings({ typstyleArgs: v })}
/>
