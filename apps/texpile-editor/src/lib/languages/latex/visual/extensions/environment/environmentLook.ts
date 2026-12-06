import type { EnvironmentHeads, TheoremStyle } from './environmentHeads';

export type EnvironmentLook =
	| { kind: 'theorem'; head: string; note: string | null; style: TheoremStyle }
	| { kind: 'proof'; head: string }
	| { kind: 'align'; align: 'center' | 'left' | 'right' }
	| { kind: 'layout'; align: 'center' | 'left' | 'right'; width: string | null }
	| { kind: 'box'; label: string };

const ALIGNED: Record<string, 'center' | 'left' | 'right'> = { center: 'center', flushleft: 'left', flushright: 'right' };

/** a minipage's width as a share of the text: `{0.6\textwidth}` */
function shareOf(args: string): string | null {
	const m = /\{\s*(\d*\.?\d+)\s*\\(?:text|line|column)width\s*\}/.exec(args);
	return m ? `${Math.min(100, Number(m[1]) * 100)}%` : null;
}

// boxes that only place their content print no frame or name, so they draw as on the page
function layoutLook(name: string, args: string): EnvironmentLook | null {
	if (name === 'minipage') return { kind: 'layout', align: 'left', width: shareOf(args) };
	if (name !== 'adjustbox') return null;
	const align = /\b(center|right)\b/.exec(args)?.[1] as 'center' | 'right' | undefined;
	return { kind: 'layout', align: align ?? 'left', width: null };
}

export function noteOf(args: string): string | null {
	const m = /^\s*\[([\s\S]*)\]\s*$/.exec(args);
	return m && !m[1].includes(']') ? m[1].trim() : null;
}

export function environmentLook(name: string, args: string, heads: EnvironmentHeads | undefined): EnvironmentLook {
	if (Object.hasOwn(ALIGNED, name) && !args.trim()) return { kind: 'align', align: ALIGNED[name] };
	const layout = layoutLook(name, args);
	if (layout) return layout;
	const head = heads && Object.hasOwn(heads, name) ? heads[name] : null;
	const note = noteOf(args);
	// amsthm's proof takes its optional argument as the whole head: \begin{proof}[Proof of Lemma 2]
	if (/proof$/i.test(head?.wraps ?? name) && (head || note !== null)) return { kind: 'proof', head: note || head?.text || '' };
	if (head && (note !== null || !args.trim())) return { kind: 'theorem', head: head.text, note, style: head.style };
	return { kind: 'box', label: name };
}
