// what the Font Configurator sets
import type { AppSettings } from '$lib/settings';

export type FontSettings = {
	/** family of the menus, panels and dialogs; '' follows the theme */
	appFont: string;
	/** family of the visual editor's text; '' follows the app font */
	textFont: string;
	/** family of the visual editor's headings; '' follows its text */
	headingFont: string;
	textWeight: number;
	/** px; 0 follows the theme */
	textSize: number;
	/** 0 follows the theme */
	textLineHeight: number;
	/** em */
	textSpacing: number;
	/** family of the source editor's text; '' follows the theme, then the system's code font; SAME_AS_APP the app font */
	sourceFont: string;
	sourceWeight: number;
	sourceLigatures: boolean;
	/** px */
	sourceSize: number;
	sourceLineHeight: number;
	/** em */
	sourceSpacing: number;
	/** family of the terminal's text; '' follows the source editor */
	terminalFont: string;
	terminalWeight: number;
	/** px */
	terminalSize: number;
	terminalLineHeight: number;
	/** px */
	terminalSpacing: number;
};

export const FONT_DEFAULTS: FontSettings = {
	appFont: '',
	textFont: '',
	headingFont: '',
	textWeight: 400,
	textSize: 0,
	textLineHeight: 0,
	textSpacing: 0,
	sourceFont: '',
	sourceWeight: 400,
	sourceLigatures: true,
	sourceSize: 14,
	sourceLineHeight: 1.6,
	sourceSpacing: 0,
	terminalFont: '',
	terminalWeight: 400,
	terminalSize: 13,
	terminalLineHeight: 1,
	terminalSpacing: 0
};

export type FontArea = 'text' | 'source' | 'terminal';

function areaKeys(area: FontArea): (keyof FontSettings)[] {
	return (Object.keys(FONT_DEFAULTS) as (keyof FontSettings)[]).filter(
		(key) => key.startsWith(area) || (area === 'text' && key === 'headingFont')
	);
}

/** one area's settings back at their defaults */
export function areaDefaults(area: FontArea): Partial<FontSettings> {
	return Object.fromEntries(areaKeys(area).map((key) => [key, FONT_DEFAULTS[key]]));
}

export function areaChanged(area: FontArea, now: AppSettings): boolean {
	return areaKeys(area).some((key) => now[key] !== FONT_DEFAULTS[key]);
}
