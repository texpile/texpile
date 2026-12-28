// the language \lstset and the listing styles give a listing that names none
import { codeOnly } from '$lib/languages/latex/texCode';
import { listingLanguage } from './listingLanguage';

const GROUP = '\\{((?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*)\\}';
const SETUP = new RegExp(`\\\\(?:lstset|lstdefinestyle\\s*\\{([^{}]*)\\})\\s*${GROUP}`, 'g');

export type ListingDefaults = {
	/** where in the body each \lstset stands, -1 in the preamble, with the language it sets */
	readonly sets: { at: number; language: string }[];
	readonly styles: Map<string, string>;
};

function languageIn(options: string, styles: ListingDefaults['styles']): string | null {
	const style = /\bstyle\s*=\s*\{?\s*([^,{}\]]+)/i.exec(options)?.[1].trim();
	return listingLanguage('lstlisting', options) ?? (style ? (styles.get(style.toLowerCase()) ?? null) : null);
}

export function listingDefaultsOf(preamble: string, body: string): ListingDefaults {
	const defaults: ListingDefaults = { sets: [], styles: new Map() };
	for (const [text, inBody] of [[preamble, false] as const, [body, true] as const]) {
		if (!text.includes('\\lst')) continue;
		for (const found of codeOnly(text).matchAll(SETUP)) {
			const language = languageIn(found[2], defaults.styles);
			if (!language) continue;
			if (found[1] !== undefined) defaults.styles.set(found[1].trim().toLowerCase(), language);
			else defaults.sets.push({ at: inBody ? found.index : -1, language });
		}
	}
	return defaults;
}

/** the language of a listing written at `at` with the options `args` */
export function languageOfListing(defaults: ListingDefaults, args: string, at: number): string | null {
	return languageIn(args, defaults.styles) ?? defaults.sets.findLast((set) => set.at < at)?.language ?? null;
}
