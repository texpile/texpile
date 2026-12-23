import { observe } from '$lib/runes/observe.svelte';
import { settings } from '$lib/settings';
import { appFontValue, chosenSourceFont } from './fontFamilies';
import type { FontSettings } from './fontSettings';

/** null leaves a variable to the theme and app.css */
function fontVariables(s: FontSettings): Record<string, string | null> {
	return {
		'--app-font': s.appFont ? appFontValue(s.appFont) : null,
		'--editor-text-font': s.textFont ? appFontValue(s.textFont) : null,
		'--editor-heading-font': s.headingFont ? appFontValue(s.headingFont) : null,
		'--editor-text-weight': String(s.textWeight),
		'--editor-text-size': s.textSize ? `${s.textSize}px` : null,
		'--editor-line-height': s.textLineHeight ? String(s.textLineHeight) : null,
		'--editor-letter-spacing': String(s.textSpacing),
		'--source-font': s.sourceFont ? chosenSourceFont(s) : null,
		'--source-weight': String(s.sourceWeight),
		'--source-ligatures': s.sourceLigatures ? 'normal' : 'none',
		'--source-size': `${s.sourceSize}px`,
		'--source-line-height': String(s.sourceLineHeight),
		'--source-letter-spacing': `${s.sourceSpacing}em`
	};
}

// inline on the root: it outranks every stylesheet, a custom theme's included
function setFonts(root: HTMLElement, variables: Record<string, string | null>): void {
	for (const [name, value] of Object.entries(variables)) {
		if (value === null) root.style.removeProperty(name);
		else if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
	}
	root.toggleAttribute('data-app-font', variables['--app-font'] !== null);
}

export function watchFonts(): void {
	observe(
		() => fontVariables(settings.current),
		(variables) => setFonts(document.documentElement, variables)
	);
}

export function copyFontsTo(doc: Document): void {
	setFonts(doc.documentElement, fontVariables(settings.current));
}
