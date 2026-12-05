import { commonFacts } from '$lib/languages/latex/knowledge/commands/commandFacts';
import { HEADING_SETTINGS, mandatoryArgs, type LatexPlugin } from '$lib/languages/latex/visual/core';
import { headingPart } from './headingPart';
import { headingDocument } from './document';
import { headingArguments, headingInserts } from './headingInsert';

export const heading: LatexPlugin = {
	role: { commands: (name) => commonFacts(name).section != null },
	opensChip: false,
	face(part, core) {
		const level = commonFacts(part.name).section;
		const args = part.kind === 'command' ? mandatoryArgs(part.call) : [];
		if (level == null || !args.length) return undefined;
		const text = core.drawArguments([args[args.length - 1]]);
		return text && headingPart(level, text, core.source);
	},
	document: headingDocument,
	canvasViews: () => ({ blockSettings: { heading: HEADING_SETTINGS } }),
	insert: headingInserts,
	arguments: headingArguments
};
