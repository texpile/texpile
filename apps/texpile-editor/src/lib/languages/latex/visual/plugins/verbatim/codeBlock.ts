import type { Node } from 'prosemirror-model';
import {
	bytesSpan,
	languageOfListing,
	listingDefaultsOf,
	listingLanguage,
	sliceOf,
	type ListingDefaults,
	type PmNode,
	type TreeEnvironment,
	type TreeImport
} from '$lib/languages/latex/visual/core/document';

const defaultsIn = new WeakMap<TreeImport['readings'], ListingDefaults>();

function languageOf(im: TreeImport, env: TreeEnvironment, args: string): string | null {
	if (env.name !== 'lstlisting') return listingLanguage(env.name, args);
	let defaults = defaultsIn.get(im.readings);
	if (!defaults) defaultsIn.set(im.readings, (defaults = listingDefaultsOf(im.options.preamble ?? '', im.src)));
	return languageOfListing(defaults, args, env.beginTo);
}

export function codeBlockOf(im: TreeImport, env: TreeEnvironment): PmNode {
	const body = env.node.getChild('VerbatimBody');
	const bodyFrom = body?.from ?? env.beginTo;
	const args = sliceOf(im, { from: env.beginTo, to: bodyFrom }).trim();
	const raw = body ? sliceOf(im, body) : '';
	// the newlines at either end belong to the \begin and \end lines; the serializer writes them back
	const lead = raw.length - raw.replace(/^\r?\n/, '').length;
	const text = raw.slice(lead).replace(/\r?\n[ \t]*$/, '');
	return im.core.node('code_block', { lang: languageOf(im, env, args) ?? 'text', env: env.name, args }, [
		im.core.text(text, null, bytesSpan(text.length, bodyFrom + lead))
	]);
}

export function codeBlockLatex(node: Node): string {
	const env = String(node.attrs.env ?? 'verbatim');
	const args = String(node.attrs.args ?? '');
	return `\\begin{${env}}${args}\n${node.textContent}\n\\end{${env}}\n\n`;
}
