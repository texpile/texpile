import { argWhere, commandSizeLook, graphicFace, hasRole, readsArg, type LatexPlugin } from '$lib/languages/latex/visual/core';
import { graphicDocument } from './document';
export const graphic: LatexPlugin = {
	role: { commands: (name) => readsArg(name, hasRole('graphic')) },
	face(part, core) {
		if (part.kind !== 'command') return undefined;
		const file = core.text(argWhere(part.call, hasRole('graphic'))).trim();
		const options = part.call.args.filter((a) => a.kind === 'o' && a.present);
		return file ? graphicFace(file, options.length === 1 ? commandSizeLook(core.text(options[0])) : null) : null;
	},
	document: graphicDocument
};
