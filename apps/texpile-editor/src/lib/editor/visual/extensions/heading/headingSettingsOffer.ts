import type { Component } from 'svelte';
import { settingsPanelOffer, type PanelProps } from '$lib/editor/visual/extensions/blockHandle/settingsPanelOffer.svelte';
import { m } from '$lib/paraglide/messages';
import HeadingSettings from './HeadingSettings.svelte';

export const HEADING_SETTINGS = settingsPanelOffer({
	nodeType: 'heading',
	label: () => m.headingsettings_title(),
	component: HeadingSettings as unknown as Component<PanelProps>,
	opener: 'openAt'
});
