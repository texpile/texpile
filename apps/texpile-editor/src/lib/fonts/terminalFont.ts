import type { ITerminalOptions } from '@xterm/xterm';
import { chosenSourceFont, sourceFontValue } from './fontFamilies';
import type { FontSettings } from './fontSettings';

function familyList(s: FontSettings): string {
	if (s.terminalFont) return sourceFontValue(s.terminalFont);
	return s.sourceFont ? chosenSourceFont(s) : 'var(--source-font-default)';
}

/** xterm measures with a canvas, which reads no var() */
function withoutVariables(families: string): string {
	const root = getComputedStyle(document.documentElement);
	return families.replace(/var\((--[\w-]+)\)/g, (_, name: string) => root.getPropertyValue(name));
}

export function terminalFontOptions(s: FontSettings): ITerminalOptions {
	return {
		fontFamily: withoutVariables(familyList(s)),
		fontWeight: s.terminalWeight as ITerminalOptions['fontWeight'],
		fontSize: s.terminalSize,
		// xterm throws under 1
		lineHeight: Math.max(1, s.terminalLineHeight),
		letterSpacing: s.terminalSpacing
	};
}
