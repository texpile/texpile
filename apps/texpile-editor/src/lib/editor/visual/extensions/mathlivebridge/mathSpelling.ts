import { diffArrays } from 'diff';

// MathLive writes the whole formula back in its own spelling (`E = mc^2` comes back `E=mc^2`), so an
// edit keeps the source's spacing and comments wherever its tokens did not change

type MathToken = {
	lead: string;
	text: string;
	key: string;
};

// text mode, where a space is printed and so is part of the formula
const TEXT_COMMANDS = new Set(['\\text', '\\textrm', '\\textbf', '\\textit', '\\textsf', '\\texttt', '\\textnormal', '\\mbox', '\\hbox']);
const TOKEN = /\\[a-zA-Z@]+|\\[^a-zA-Z@]|[\s\S]/uy;
const TRIVIA = /(?:\s+|%[^\n]*\n?)+/y;

function mathTokensOf(latex: string): { tokens: MathToken[]; tail: string } {
	const tokens: MathToken[] = [];
	let at = 0;
	let textDepth = 0;
	let textNext = false;
	while (at < latex.length) {
		TRIVIA.lastIndex = at;
		const trivia = TRIVIA.exec(latex)?.[0] ?? '';
		if (trivia && textDepth > 0 && !trivia.includes('%')) {
			tokens.push({ lead: '', text: trivia, key: ' ' });
			at += trivia.length;
			continue;
		}
		at += trivia.length;
		if (at >= latex.length) return { tokens, tail: trivia };
		TOKEN.lastIndex = at;
		const text = TOKEN.exec(latex)![0];
		at += text.length;
		tokens.push({ lead: trivia, text, key: text });
		if (text === '{' && (textNext || textDepth > 0)) textDepth++;
		else if (text === '}' && textDepth > 0) textDepth--;
		textNext = TEXT_COMMANDS.has(text);
	}
	return { tokens, tail: '' };
}

/** true when the two hold the same tokens, so TeX typesets them alike */
export function sameMathTokens(a: string, b: string): boolean {
	const x = mathTokensOf(a).tokens;
	const y = mathTokensOf(b).tokens;
	return x.length === y.length && x.every((token, i) => token.key === y[i].key);
}

function spellToken(done: string, token: MathToken): string {
	const runsIntoControlWord = !token.lead && /\\[a-zA-Z@]+$/.test(done) && /^[a-zA-Z@]/.test(token.text);
	return done + (runsIntoControlWord ? ' ' : token.lead) + token.text;
}

/** `written` spelled as `stored` was, wherever the two hold the same tokens */
export function keepSourceSpelling(stored: string, written: string): string {
	const { tokens: before, tail } = mathTokensOf(stored);
	const { tokens: after } = mathTokensOf(written);
	const parts = diffArrays(
		before.map((t) => t.key),
		after.map((t) => t.key)
	);
	let done = '';
	let i = 0;
	let j = 0;
	let endKept = false;
	for (const part of parts) {
		const count = part.count ?? part.value.length;
		endKept = !part.added && !part.removed;
		if (part.added) {
			for (const token of after.slice(j, j + count)) done = spellToken(done, token);
			j += count;
		} else if (part.removed) i += count;
		else {
			for (const token of before.slice(i, i + count)) done = spellToken(done, token);
			i += count;
			j += count;
		}
	}
	// the space after the last token stays only with that token: a new formula holds a lone space until typed in
	return done + (endKept ? tail : '');
}
