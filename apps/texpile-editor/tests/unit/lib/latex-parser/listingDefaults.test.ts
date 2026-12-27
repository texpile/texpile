import { describe, it, expect } from 'vitest';
import { languageOfListing, listingDefaultsOf } from '$lib/languages/latex/parser/listingDefaults';

describe('languageOfListing', () => {
	it('takes \\lstset for a listing that names no language, the last one before it', () => {
		const body = 'a \\lstset{basicstyle=\\small\\ttfamily, language=C++} b';
		const defaults = listingDefaultsOf('% \\lstset{language=Java}\n\\lstset{keywordstyle={\\color{red}}, language=Python}', body);
		expect(languageOfListing(defaults, '', 0)).toBe('Python');
		expect(languageOfListing(defaults, '', body.length)).toBe('C++');
		expect(languageOfListing(defaults, '[language=Rust]', body.length)).toBe('Rust');
	});

	it('takes the language of a listing style', () => {
		const defaults = listingDefaultsOf('\\lstdefinestyle{mine}{commentstyle=\\color{green}, language=Python}\n\\lstset{style=mine}', '');
		expect(languageOfListing(defaults, '', 0)).toBe('Python');
		expect(languageOfListing(listingDefaultsOf('', ''), '', 0)).toBeNull();
	});
});
