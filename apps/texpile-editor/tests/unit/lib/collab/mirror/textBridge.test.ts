import * as Y from 'yjs';
import { expect, it } from 'vitest';
import { TextBridge, mergeBridgeTexts } from '$lib/collab/mirror/textBridge';

function pair(local: string, remote: string, base?: string) {
	const a = new Y.Doc();
	const b = new Y.Doc();
	a.getText('t').insert(0, local);
	b.getText('t').insert(0, remote);
	const bridge = new TextBridge(a.getText('t'), b.getText('t'), () => {});
	bridge.join(base);
	return { local: a.getText('t'), remote: b.getText('t'), bridge };
}

it('carries each edit to the other doc, whichever side made it', () => {
	const { local, remote } = pair('one two', 'one two');
	local.insert(3, ' A');
	remote.insert(0, 'B ');
	remote.delete(remote.length - 3, 3);
	expect(local.toString()).toBe(remote.toString());
	expect(local.toString()).toBe('B one A ');
});

it('merges what each side changed since the base and keeps the remote text when they overlap', () => {
	expect(mergeBridgeTexts('a b c d e', 'a X c d e', 'a b c d Y').text).toBe('a X c d Y');
	const overlap = mergeBridgeTexts('a b c', 'a X c', 'a Z c');
	expect(overlap).toMatchObject({ text: 'a Z c', conflict: true, localText: 'a X c' });
});
