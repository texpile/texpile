// masking reads the whole file: a 1.9 MB paper held the main thread for most of a second
import type { Tree } from '@lezer/common';
import { typstTreeOf } from '$lib/languages/typst/syntax/typstTrees';
import type { SpellLanguage } from '../languages/spellLanguages';
import { ownMathTreeOf } from './ownMathTree';
import { sourceProse, type SpellMarkup } from './sourceProse';

type Ask = { id: number; text: string; markup: SpellMarkup; spelling: SpellLanguage | null };

async function treeFor({ text, markup, spelling }: Ask): Promise<Tree | undefined> {
	if (markup === 'plaintext') return ownMathTreeOf(text);
	return markup === 'typst' && spelling !== 'en' ? typstTreeOf(text) : undefined;
}

self.onmessage = async (event: MessageEvent<Ask>) => {
	const { id, text, markup, spelling } = event.data;
	function post(m: unknown): void {
		(self as unknown as { postMessage: (m: unknown) => void }).postMessage(m);
	}
	try {
		post({ id, prose: sourceProse(text, markup, spelling, await treeFor(event.data)) });
	} catch (err) {
		post({ id, error: err instanceof Error ? err.message : String(err) });
	}
};
