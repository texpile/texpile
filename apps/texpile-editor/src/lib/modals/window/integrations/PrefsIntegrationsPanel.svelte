<script lang="ts">
	// external apps Texpile talks to, pandoc and the scratch pad
	import { settings, updateSettings } from '$lib/settings';
	import PrefsProgramRow from '../toolchain/PrefsProgramRow.svelte';
	import { m } from '$lib/paraglide/messages';
	import PrefsSwitchRow from '../rows/PrefsSwitchRow.svelte';
</script>

<PrefsSwitchRow
	id="zotero"
	checked={settings.current.zoteroEnabled !== false}
	onChange={(v) => updateSettings({ zoteroEnabled: v })}
	docs="https://texpile.com/docs/integrations/zotero"
/>
<PrefsSwitchRow
	id="cite-doi"
	checked={settings.current.citeByDoiEnabled !== false}
	onChange={(v) => updateSettings({ citeByDoiEnabled: v })}
/>
<PrefsSwitchRow
	id="overleaf"
	checked={settings.current.overleafEnabled !== false}
	onChange={(v) => updateSettings({ overleafEnabled: v })}
	docs="https://texpile.com/docs/collaboration/overleaf"
/>
<PrefsProgramRow
	id="pandoc"
	program="pandoc"
	installUrl="https://pandoc.org/installing.html"
	installLabel={m.prefs_pandoc_install()}
	checked={settings.current.pandocEnabled !== false}
	onChange={(v) => updateSettings({ pandocEnabled: v })}
/>
<PrefsSwitchRow id="scratch-pad" checked={settings.current.scratchPad !== false} onChange={(v) => updateSettings({ scratchPad: v })} />
