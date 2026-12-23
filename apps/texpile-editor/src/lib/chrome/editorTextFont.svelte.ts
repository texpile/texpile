import { observe } from '$lib/runes/observe.svelte';
import { settings } from '$lib/settings';
import { sourceFontValue, textFontValue } from './editorTextFont';

// inline on the root: it outranks every stylesheet, a custom theme's included
function watchFont(variable: string, chosen: () => string, valueOf: (family: string) => string): void {
	observe(chosen, (family) => {
		const root = document.documentElement.style;
		if (family) root.setProperty(variable, valueOf(family));
		else root.removeProperty(variable);
	});
}

export function watchEditorFonts(): void {
	watchFont('--editor-text-font', () => settings.current.textFont, textFontValue);
	watchFont('--source-font', () => settings.current.sourceFont, sourceFontValue);
}
