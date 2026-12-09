// a title field drawn once with its suggested letters marked in place: the old ones struck where they stood
import { diffArrays } from 'diff';
import { PLACEHOLDER_CLASS, staticMathSource } from '$lib/editor/visual/extensions/mathlivebridge/mathStatic';

/** one character of a text node, or a formula whole */
type FaceUnit = { key: string; node: Node; at: number };

function unitsOf(root: Node, out: FaceUnit[] = []): FaceUnit[] {
	for (const child of root.childNodes) {
		if (child instanceof HTMLElement && child.classList.contains(PLACEHOLDER_CLASS))
			out.push({ key: `$${staticMathSource(child) ?? child.textContent}$`, node: child, at: 0 });
		else if (child.nodeType === Node.TEXT_NODE) {
			const text = child.textContent ?? '';
			for (let i = 0; i < text.length; i++) out.push({ key: text[i], node: child, at: i });
		} else unitsOf(child, out);
	}
	return out;
}

function wrapperOf(tag: 'ins' | 'del'): HTMLElement {
	const el = document.createElement(tag);
	el.className = tag === 'ins' ? 'title-letters-added' : 'title-letters-removed';
	return el;
}

function removedOf(old: FaceUnit[]): HTMLElement {
	const del = wrapperOf('del');
	for (const u of old) {
		if (u.node.nodeType !== Node.TEXT_NODE) del.append(u.node);
		else if (del.lastChild?.nodeType === Node.TEXT_NODE) del.lastChild.textContent += u.key;
		else del.append(u.key);
	}
	return del;
}

/** marks in `now`, drawn from the field's source, what differs from `was`, drawn from its old source */
export function markTitleChanges(now: HTMLElement, was: HTMLElement): void {
	const a = unitsOf(was);
	const b = unitsOf(now);
	const added = new Array<boolean>(b.length).fill(false);
	// old units put back before new unit i, the last entry after the last one
	const before = new Map<number, FaceUnit[]>();
	let i = 0;
	let j = 0;
	for (const p of diffArrays(
		a.map((u) => u.key),
		b.map((u) => u.key)
	)) {
		const n = p.count ?? p.value.length;
		if (p.added) added.fill(true, j, j + n);
		else if (p.removed) before.set(j, [...(before.get(j) ?? []), ...a.slice(i, i + n)]);
		if (!p.added) i += n;
		if (!p.removed) j += n;
	}
	if (!before.size && !added.includes(true)) return;
	if (!b.length) {
		now.append(removedOf(before.get(0) ?? []));
		return;
	}
	// each text node and formula of the new face, written again as its pieces
	let k = 0;
	while (k < b.length) {
		const node = b[k].node;
		const out = document.createDocumentFragment();
		let run = '';
		let runAdded = false;
		function flush(): void {
			if (!run) return;
			if (runAdded) out.append(Object.assign(wrapperOf('ins'), { textContent: run }));
			else out.append(run);
			run = '';
		}
		for (; k < b.length && b[k].node === node; k++) {
			const old = before.get(k);
			if (old) {
				flush();
				out.append(removedOf(old));
			}
			if (node.nodeType !== Node.TEXT_NODE) continue;
			if (added[k] !== runAdded) flush();
			runAdded = added[k];
			run += b[k].key;
		}
		flush();
		const tail = k === b.length ? before.get(k) : undefined;
		if (node.nodeType === Node.TEXT_NODE) {
			if (tail) out.append(removedOf(tail));
			(node as Text).replaceWith(out);
			continue;
		}
		const parent = node.parentNode!;
		parent.insertBefore(out, node);
		let outer = node as ChildNode;
		if (added[k - 1]) {
			const wrap = wrapperOf('ins');
			parent.insertBefore(wrap, node);
			wrap.append(node);
			outer = wrap;
		}
		if (tail) outer.after(removedOf(tail));
	}
}
