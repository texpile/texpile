// the new version of the editor's document, block by block: a keystroke changes one block, so only that one is stripped again
import { Fragment, type Node as PMNode } from 'prosemirror-model';
import { holdsSuggestions, stripSuggestions, type SuggestionVersion } from '../suggestStrip';
import { suggestionOf } from '../suggestSchema';
import { adoptParse, parseOf } from '../../parseOrigins';

const stripped: Record<SuggestionVersion, WeakMap<PMNode, Fragment>> = { new: new WeakMap(), old: new WeakMap() };

function blockAs(block: PMNode, doc: PMNode, version: SuggestionVersion): Fragment {
	if (!holdsSuggestions(block)) return Fragment.from(block);
	const s = suggestionOf(block);
	// a whole block of the other version: stripped alone it would leave the empty paragraph a doc needs
	if (version === 'new' ? s?.removed : s?.added) return Fragment.empty;
	let known = stripped[version].get(block);
	if (!known) {
		known = stripSuggestions(doc.type.create(doc.attrs, block), version).doc.content;
		stripped[version].set(block, known);
	}
	return known;
}

function joinsNext(block: PMNode, version: SuggestionVersion): boolean {
	const s = suggestionOf(block);
	return !!(version === 'new' ? s?.joined : s?.split);
}

function joinedRun(doc: PMNode, first: number, last: number, version: SuggestionVersion): Fragment {
	const blocks: PMNode[] = [];
	for (let k = first; k <= last; k++) blocks.push(doc.child(k));
	return stripSuggestions(doc.type.create(doc.attrs, blocks), version).doc.content;
}

export function versionOf(doc: PMNode, version: SuggestionVersion = 'new'): PMNode {
	const parts: PMNode[] = [];
	for (let i = 0; i < doc.childCount; i++) {
		// blocks a suggestion joins are one block in that version
		let last = i;
		while (last < doc.childCount - 1 && joinsNext(doc.child(last), version)) last++;
		const run = last === i ? blockAs(doc.child(i), doc, version) : joinedRun(doc, i, last, version);
		run.forEach((n) => parts.push(n));
		i = last;
	}
	const out = doc.type.create(doc.attrs, parts);
	const parse = parseOf(doc);
	if (parse && version === 'new') adoptParse(out, parse);
	return out;
}
