// The share code: the session's root secret. Generate a fresh one, or normalize/validate a typed one.

// a session code is short enough to read out and type; a shared project's link lives for good and is only ever copied
const SESSION_LENGTH = 26;
const CLOUD_LENGTH = 36;
// Crockford-ish: drops I/L/O/U plus 0/1, so 30 symbols not 32. upper-case, hyphen every 5 chars
const B32 = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

function randomCode(bytes: number, length: number): string {
	const raw = new Uint8Array(bytes);
	crypto.getRandomValues(raw);
	// base-30 is 4.91 bits/char, so 26 chars is the shortest that still holds ~128 bits. 30^26 is
	// just under 2^128, so the last divide drops a remainder: 127-bit min-entropy, not an exact 128
	let n = 0n;
	for (const b of raw) n = (n << 8n) | BigInt(b);
	let s = '';
	for (let i = 0; i < length; i++) {
		s = B32[Number(n % 30n)] + s;
		n /= 30n;
	}
	return s;
}

export function generateShareCode(): string {
	return formatShareCode(randomCode(16, SESSION_LENGTH));
}

/** the code of a shared project's link, about 176 bits */
export function generateCloudCode(): string {
	return randomCode(24, CLOUD_LENGTH);
}

/** canonical form: strip separators/case noise so retyped codes still derive the same keys. */
export function normalizeShareCode(code: string): string {
	return code.toUpperCase().replace(/[^A-Z2-9]/g, '');
}

/**
 * Display form: normalized, then grouped like a generated code. What the join field shows while
 * someone types, so a hand-entered code lines up with the one they are reading off a screen.
 *
 * The separator is inserted only BETWEEN groups - the lookahead is what makes that true - and never
 * trailing. A trailing hyphen would be re-added the instant backspace removed it, which makes the
 * field impossible to delete backwards through.
 *
 * Separators and anything non-alphanumeric are dropped, but the four letters the alphabet omits -
 * I, L, O, U - are deliberately NOT. They have no digit to fold into (0 and 1 are excluded too), so
 * there is no correction to apply, and silently swallowing them would leave someone retyping a code
 * that looks complete while a character they pressed had vanished. Kept visible, the field simply
 * stays invalid and the Join button stays disabled.
 */
export function formatShareCode(code: string): string {
	return normalizeShareCode(code)
		.slice(0, SESSION_LENGTH)
		.replace(/(.{5})(?=.)/g, '$1-');
}

function inAlphabet(code: string): boolean {
	return [...code].every((ch) => B32.includes(ch));
}

export function isValidShareCode(code: string): boolean {
	const c = normalizeShareCode(code);
	return (c.length === SESSION_LENGTH || c.length === CLOUD_LENGTH) && inAlphabet(c);
}

/** a cloud link's code pasted without its link */
export function isCloudCode(code: string): boolean {
	const c = normalizeShareCode(code);
	return c.length === CLOUD_LENGTH && inAlphabet(c);
}
