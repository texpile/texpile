// an editor caught up with the shared text edits the words it shows, even ones a collaborator deleted and typed again
import { it, expect } from 'vitest';
import * as Y from 'yjs';
import { LocalFork } from '$lib/collab/localFork';

function sharedWithFork(text: string, remoteClient?: number) {
	const shared = new Y.Doc();
	shared.getText('f').insert(0, text);
	const fork = new LocalFork(shared);
	const remote = new Y.Doc();
	if (remoteClient !== undefined) remote.clientID = remoteClient;
	Y.applyUpdate(remote, Y.encodeStateAsUpdate(shared));
	remote.on('update', (u: Uint8Array, origin: unknown) => {
		if (origin !== shared) Y.applyUpdate(shared, u, remote);
	});
	shared.on('update', (u: Uint8Array, origin: unknown) => {
		if (origin !== remote) Y.applyUpdate(remote, u, shared);
	});
	// this side typed once, so the fork's copy stands at this state
	fork.fold(shared.getText('f'), text + '!', text, 'edit');
	return { shared, fork, remote };
}

it('deletes the words a collaborator deleted and took back with undo', () => {
	const { shared, fork, remote } = sharedWithFork('the foo bar');
	const theirs = remote.getText('f');
	const undo = new Y.UndoManager(theirs, { captureTimeout: 0 });
	theirs.delete(4, 4);
	undo.undo();
	expect(shared.getText('f').toString()).toBe('the foo bar!');
	fork.fold(shared.getText('f'), 'the bar!', 'the foo bar!', 'edit');
	expect(shared.getText('f').toString()).toBe('the bar!');
	expect(theirs.toString()).toBe('the bar!');
	fork.destroy();
});

it('types after a word a collaborator deleted and typed again, not before it', () => {
	// either side of the fork's own client id, which decides where an edit beside dead words lands
	for (const client of [1, 0xfffffffe]) {
		const { shared, fork, remote } = sharedWithFork('the foo bar', client);
		const theirs = remote.getText('f');
		theirs.delete(4, 3);
		theirs.insert(4, 'foo');
		expect(shared.getText('f').toString()).toBe('the foo bar!');
		fork.fold(shared.getText('f'), 'the food bar!', 'the foo bar!', 'edit');
		expect(shared.getText('f').toString(), `remote client ${client}`).toBe('the food bar!');
		fork.destroy();
	}
});

it('leaves a word somebody else is typing whole when one edit changes the text on both sides of it', () => {
	const { shared, fork, remote } = sharedWithFork('The theater Ha opens  early.');
	const theirs = remote.getText('f');
	const at = Y.createRelativePositionFromTypeIndex(theirs, 'The theater Ha'.length, -1);
	fork.fold(shared.getText('f'), 'The theater\n\nHa opens early.!', 'The theater Ha opens  early.!', 'edit');
	theirs.insert(Y.createAbsolutePositionFromRelativePosition(at, remote)!.index, 'l32');
	expect(shared.getText('f').toString()).toBe('The theater\n\nHal32 opens early.!');
	fork.destroy();
});

it('keeps the first letter of a word typed before one that begins alike and is taken out meanwhile', () => {
	for (const typed of ['E ', 'E']) {
		const { shared, fork, remote } = sharedWithFork('The river Eve94 opens.');
		remote.getText('f').delete('The river '.length, 'Eve94 '.length);
		fork.fold(shared.getText('f'), `The river ${typed}Eve94 opens.!`, 'The river Eve94 opens.!', 'edit');
		expect(shared.getText('f').toString()).toBe(`The river ${typed}opens.!`);
		fork.destroy();
	}
});

it('puts a letter doubled at the end of a word after the first one, where the caret is', () => {
	const { shared, fork, remote } = sharedWithFork('The a opens.');
	const theirs = remote.getText('f');
	const first = Y.createRelativePositionFromTypeIndex(theirs, 'The '.length);
	fork.fold(shared.getText('f'), 'The aa opens.!', 'The a opens.!', 'edit');
	expect(Y.createAbsolutePositionFromRelativePosition(first, remote)!.index).toBe('The '.length);
	fork.destroy();
});
