import type { LatexPlugin } from '$lib/languages/latex/visual/core';
import { titleDocument } from './document';
import { ieeeAuthorFace } from './ieeeAuthorFace';
import { titleInserts } from './titleInsert';

export const title: LatexPlugin = {
	commands: ['author'],
	opensChip: false,
	// before the title's own reading, which runs a name into its address
	overDefinition: true,
	face: (part, core) => (part.kind === 'command' ? ieeeAuthorFace(part.call, core) : undefined),
	document: titleDocument,
	insert: titleInserts
};
