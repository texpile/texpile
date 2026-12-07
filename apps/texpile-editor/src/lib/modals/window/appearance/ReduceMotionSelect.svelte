<script lang="ts">
	import { settings, updateSettings } from '$lib/settings';
	import PrefsSelectRow from '../rows/PrefsSelectRow.svelte';
	import { m } from '$lib/paraglide/messages';

	const options = $derived([
		{ value: 'auto', label: m.prefs_reduce_motion_auto() },
		{ value: 'on', label: m.prefs_reduce_motion_on() },
		{ value: 'off', label: m.prefs_reduce_motion_off() }
	]);
</script>

<PrefsSelectRow
	id="reduce-motion"
	value={settings.current.reduceMotion ?? 'auto'}
	{options}
	onChange={(v) => updateSettings({ reduceMotion: v as 'auto' | 'on' | 'off' })}
/>
