// typstyle runs inside tinymist, which takes three of its flags as server settings
import { settings } from '$lib/settings';

export type TypstyleSettings = {
	formatterPrintWidth?: number;
	formatterIndentSize?: number;
	formatterProseWrap?: boolean;
};

const NUMBER_FLAGS: Record<string, keyof TypstyleSettings> = {
	'-c': 'formatterPrintWidth',
	'--column': 'formatterPrintWidth',
	'--line-width': 'formatterPrintWidth',
	'-t': 'formatterIndentSize',
	'--indent-width': 'formatterIndentSize',
	'--tab-width': 'formatterIndentSize'
};

export function readTypstyleArgs(line: string): { settings: TypstyleSettings; ignored: string[] } {
	const settings: TypstyleSettings = {};
	const ignored: string[] = [];
	const words = line.split(/\s+/).filter(Boolean);
	for (let i = 0; i < words.length; i++) {
		const [flag, glued] = words[i].split('=', 2);
		if (flag === '--wrap-text') {
			settings.formatterProseWrap = true;
			continue;
		}
		const key = NUMBER_FLAGS[flag];
		const value = Number(glued ?? words[i + 1]);
		if (!key || !Number.isInteger(value) || value <= 0) {
			ignored.push(words[i]);
			continue;
		}
		(settings as Record<string, number>)[key] = value;
		if (glued === undefined) i++;
	}
	return { settings, ignored };
}

export function typstyleSettings(): TypstyleSettings {
	return readTypstyleArgs(settings.current.typstyleArgs ?? '').settings;
}

export function typstyleIndent(): number {
	return typstyleSettings().formatterIndentSize ?? 2;
}
