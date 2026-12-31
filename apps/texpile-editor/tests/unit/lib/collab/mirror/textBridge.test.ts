import * as Y from 'yjs';
import { expect, it } from 'vitest';
import { LocalFork } from '$lib/collab/localFork';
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

it('puts a view-only folder back to the session text', async () => {
	const a = new Y.Doc().getText('t');
	const b = new Y.Doc().getText('t');
	a.insert(0, 'one kept offline');
	b.insert(0, 'one two');
	const bridge = new TextBridge(
		a,
		b,
		() => {},
		() => true
	);
	expect(bridge.join('one').text).toBe('one two');
	a.insert(3, ' A');
	b.insert(0, 'B ');
	await Promise.resolve();
	expect([a.toString(), b.toString()]).toEqual(['B one two', 'B one two']);
});

it('keeps two words whole that are typed at one spot at the same time', () => {
	for (let round = 0; round < 20; round++) {
		const { local, remote } = pair('a |b', 'a |b');
		const theirs = new Y.Doc();
		Y.applyUpdate(theirs, Y.encodeStateAsUpdate(remote.doc!));
		const word = theirs.getText('t');
		const fork = new LocalFork(local.doc!, true);
		let mine = 'a ';
		'MINE'.split('').forEach((ch, i) => {
			// the editor has not taken their letters in yet
			fork.fold(local, `${mine}${ch}|b`, `${mine}|b`, 'edit');
			mine += ch;
			word.insert(2 + i, 'them'[i]);
			Y.applyUpdate(remote.doc!, Y.encodeStateAsUpdate(theirs, Y.encodeStateVector(remote.doc!)));
		});
		expect(remote.toString()).toBe(local.toString());
		expect(['a MINEthem|b', 'a themMINE|b']).toContain(local.toString());
	}
});
