import type { Component } from 'svelte';

class FontConfiguratorState {
	open = $state(false);
	/** loaded on the first opening: the samples bring CodeMirror and MathLive */
	loaded = $state.raw<Component | null>(null);

	async show(): Promise<void> {
		this.open = true;
		this.loaded ??= (await import('./FontConfiguratorDialog.svelte')).default;
	}

	hide(): void {
		this.open = false;
	}
}

export const fontConfigurator = new FontConfiguratorState();
