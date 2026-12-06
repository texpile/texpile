// how Overleaf's server stores text, and the Latin-1 framing joinDoc puts around it

/** the most UTF-16 units a doc may hold */
export const OVERLEAF_MAX_DOC_LENGTH = 2 * 1024 * 1024;

export type OverleafRewriteKind = 'astral' | 'carriage-return' | 'nul';

const utf8 = new TextDecoder('utf-8');

/** joinDoc sends UTF-8 bytes as Latin-1 characters, lines and range texts alike */
export function decodeOverleafString(text: string): string {
	let ascii = true;
	for (let k = 0; k < text.length && ascii; k++) ascii = text.charCodeAt(k) < 0x80;
	if (ascii) return text;
	const bytes = new Uint8Array(text.length);
	for (let k = 0; k < text.length; k++) bytes[k] = text.charCodeAt(k);
	return utf8.decode(bytes);
}

export function decodeOverleafLines(lines: readonly string[]): string {
	return lines.map(decodeOverleafString).join('\n');
}

// the server turns every surrogate unit into U+FFFD, a valid pair too, and splits lines on \r
const UNSTORABLE = /[\uD800-\uDFFF\0]|\r\n?/g;

export type StorableSpan = { at: number; length: number; text: string; kind: OverleafRewriteKind };

/** the stretches of `text` the server would store differently, with what it stores */
export function unstorableSpans(text: string): StorableSpan[] {
	const spans: StorableSpan[] = [];
	for (const match of text.matchAll(UNSTORABLE)) {
		const found = match[0];
		if (found[0] === '\r') spans.push({ at: match.index, length: found.length, text: '\n', kind: 'carriage-return' });
		else spans.push({ at: match.index, length: 1, text: '�', kind: found === '\0' ? 'nul' : 'astral' });
	}
	return spans;
}

export function storableText(text: string): string {
	return text.replace(UNSTORABLE, (found) => (found[0] === '\r' ? '\n' : '�'));
}
