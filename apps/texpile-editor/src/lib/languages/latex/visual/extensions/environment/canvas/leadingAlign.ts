import type { Node as PMNode } from 'prosemirror-model';
import type { EnvironmentLook } from '../environmentLook';

const SWITCHES: Record<string, 'center' | 'right'> = { centering: 'center', raggedleft: 'right' };

/** a box whose first line is \centering sets what it holds centered */
export function leadingAlignOf(node: PMNode): 'center' | 'right' | null {
	const first = node.firstChild;
	const chip = first?.type.name === 'paragraph' && first.childCount === 1 ? first.firstChild : null;
	const name = chip?.type.name === 'inline_latex' ? /^\\([a-zA-Z]+)\s*$/.exec(chip.textContent)?.[1] : undefined;
	return name && Object.hasOwn(SWITCHES, name) ? SWITCHES[name] : null;
}

export function withLeadingAlign(look: EnvironmentLook, node: PMNode): EnvironmentLook {
	const align = look.kind === 'layout' ? leadingAlignOf(node) : null;
	return look.kind === 'layout' && align ? { ...look, align } : look;
}
