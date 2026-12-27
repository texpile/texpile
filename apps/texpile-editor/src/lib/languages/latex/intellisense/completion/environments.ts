// environment name completion inside \begin{…}/\end{…}, plus two LaTeX-Workshop-style extras:
// "ForBegin" (accepting a fresh \begin{name} immediately builds the whole block + matching \end)
// and close-environment (finishing \begin{name} by hand offers the matching \end{name} next).
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { templateCompletion } from '$lib/editor/snippets/expand/completionTemplate';
import type { EditorState } from '@codemirror/state';
import { docText } from '$lib/editor/source/docText';
import { projectIntelStore } from '$lib/stores/projectIntel';
import { withFrecency } from './frecency';
import { documentPackages } from '../packages/loadedPackages';
import { packageCompletions, type EnvironmentName } from '../packages/packageCompletions';
import { offeringPackage, packageSuggestions } from '../packages/packageSuggestions';
import { commonEnvFacts } from '$lib/languages/latex/knowledge/environments/envFacts';
import { commandTokensOf } from '../../syntax/commandTokens';
import { innermostEnvironmentAt } from '../../syntax/innermostEnvironment';
import { codeOnly } from '../../texCode';
import { latexTreeAt } from './mathContext';
import { definedIn } from '../../userDefinitions';

// LW body snippets: list envs start with their first \item instead of an empty line
function envBody(name: string): string {
	const facts = commonEnvFacts(name);
	if (!facts.item?.includes('item')) return '\n\t${0}';
	return facts.labels ? '\n\t\\item[${1}] ${0}' : '\n\t\\item ${0}';
}

function asNameOption(name: string, detail?: string): Completion {
	return { label: name, type: 'class', detail };
}

function forBeginOption(name: string, detail?: string): Completion {
	const option = templateCompletion(`${name}}${envBody(name)}\n\\end{${name}}`, { label: name, type: 'class', detail });
	// for handeling auto closing [] and {}...etc
	const apply = option.apply as Exclude<Completion['apply'], string | undefined>;
	return {
		...option,
		apply: (view, completion, from, to) => apply(view, completion, from, to + (view.state.sliceDoc(to, to + 1) === '}' ? 1 : 0))
	};
}

const macroForms = new WeakMap<EnvironmentName[], Completion[]>();

/** \envname entries for the macro dropdown: accepting builds the whole block (LW's AsMacro form). */
export function environmentMacroOptions(envs: EnvironmentName[]): Completion[] {
	let options = macroForms.get(envs);
	if (!options) {
		options = envs.map(({ name }) =>
			templateCompletion(`\\begin{${name}}${envBody(name)}\n\\end{${name}}`, {
				label: '\\' + name,
				type: 'class',
				detail: 'environment'
			})
		);
		macroForms.set(envs, options);
	}
	return options;
}

const ENV_NAME = /^[a-zA-Z][^{}\s]*$/;
let usedCache: { text: string; names: string[] } | null = null;

// environments \begin-used or defined in the buffer
function bufferEnvNames(text: string): string[] {
	if (usedCache?.text === text) return usedCache.names;
	const names = new Set(definedIn(codeOnly(text), 'environment').map((d) => d.name));
	for (const { name } of commandTokensOf(text).begins) if (ENV_NAME.test(name)) names.add(name);
	usedCache = { text, names: [...names].sort((a, b) => a.localeCompare(b)) };
	return usedCache.names;
}

// the environment the \end being typed at pos closes, so \end{ offers its name first (LW's closeenv)
function openEnvName(state: EditorState, pos: number): string | null {
	const tree = latexTreeAt(state, pos);
	return (tree && innermostEnvironmentAt(tree, docText(state.doc), pos)?.name) || null;
}

const BEGIN_OR_END = /\\(begin|end)\{([a-zA-Z*]*)$/;
const BEGIN_CLOSED = /\\begin\{([^{}\s]+)\}$/; // fires the instant the closing brace is typed by hand

export async function environmentCompletionSource(ctx: CompletionContext): Promise<CompletionResult | null> {
	const closed = ctx.matchBefore(BEGIN_CLOSED);
	if (closed) {
		const name = closed.text.slice('\\begin{'.length, -1);
		return {
			from: closed.to,
			options: [templateCompletion('\n${0}\n\\end{' + name + '}', { label: `\\end{${name}}`, type: 'class' })],
			validFor: /^$/
		};
	}

	const match = ctx.matchBefore(BEGIN_OR_END);
	if (!match) return null;
	const from = match.from + match.text.indexOf('{') + 1;
	const isBegin = match.text.startsWith('\\begin');
	// "fresh" \begin{: nothing but the closing brace follows on this line, and no other content
	// already sits after the cursor — mid-edit renames (content already typed after) get the
	// plain name instead of duplicating a \end.
	const afterCursor = ctx.state.sliceDoc(ctx.pos, ctx.state.doc.lineAt(ctx.pos).to);
	const isFresh = isBegin && /^\*?\}?\s*$/.test(afterCursor);
	const text = ctx.state.doc.toString();
	const loaded = await documentPackages(text);
	const { envs, envNames } = packageCompletions(loaded);
	// without the name being typed: the editor closes its brace, so it would read as a \begin of its own
	const fromBuffer = bufferEnvNames(text.slice(0, from) + text.slice(ctx.pos)).filter((n) => !envNames.has(n));
	const taken = new Set([...envNames, ...fromBuffer]);
	const fromProject = [...new Set(projectIntelStore.current.envs.map((e) => e.name))].filter((n) => !taken.has(n) && (taken.add(n), true));
	const suggested = isBegin
		? (await packageSuggestions(loaded, text)).envs.filter((e) => !taken.has(e.name) && (taken.add(e.name), true))
		: [];
	let options = [
		...envs.map((e) => (isFresh ? forBeginOption(e.name, e.detail) : asNameOption(e.name, e.detail))),
		...fromBuffer.map((n) => (isFresh ? forBeginOption(n, 'in this file') : asNameOption(n, 'in this file'))),
		...fromProject.map((n) => (isFresh ? forBeginOption(n, 'in this project') : asNameOption(n, 'in this project'))),
		...suggested.map((e) => offeringPackage(isFresh ? forBeginOption(e.name) : asNameOption(e.name), e.pkg))
	];
	if (!isBegin) {
		const open = openEnvName(ctx.state, match.from);
		if (open) {
			const known = options.some((o) => o.label === open);
			options = known
				? options.map((o) => (o.label === open ? { ...o, boost: 99 } : o))
				: [{ ...asNameOption(open, 'closes the open \\begin'), boost: 99 }, ...options];
		}
	}
	return { from, options: withFrecency(options), validFor: /^[a-zA-Z*]*$/ };
}
