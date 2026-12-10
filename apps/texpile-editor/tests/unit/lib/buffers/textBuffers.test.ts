// The one writer: every change to a file's text reaches disk, never over someone else's write, and what the disk
// says comes back in as an edit that is undone like any other: taken whole, merged with unsaved edits, or held for a choice.
import { describe, it, expect, vi } from 'vitest';
import * as Y from 'yjs';
import { TextBuffers, type WriteHooks } from '$lib/buffers/textBuffers';
import { askBeforeDiskUndo } from '$lib/buffers/fileUndo';
import { manifestOf, textOf } from '$lib/collab/session';
import { manifestMoves } from '$lib/collab/manifestMoves';

function fakeDisk(files: Record<string, string>) {
	const disk: Record<string, string> = { ...files };
	const writes: { path: string; content: string }[] = [];
	const fs = {
		readBytes: async (p: string) => {
			const rel = p.replace(/^root\//, '');
			if (!(rel in disk)) throw new Error('ENOENT ' + p);
			return new TextEncoder().encode(disk[rel]);
		},
		writeText: async (p: string, content: string) => {
			writes.push({ path: p, content });
			disk[p.replace(/^root\//, '')] = content;
		},
		listFiles: async () => Object.entries(disk).map(([rel, text]) => ({ rel, size: text.length }))
	};
	return { disk, writes, fs };
}

async function open(files: Record<string, string>, hooks: WriteHooks = {}) {
	const d = fakeDisk(files);
	const buffers = new TextBuffers('root', d.fs, (r, rel) => `${r}/${rel}`);
	buffers.hooks = hooks;
	await buffers.ensure('main.tex');
	const text = buffers.text('main.tex')!;
	return { ...d, buffers, text };
}

describe('TextBuffers writing', () => {
	it('writes an edit, keeping the file line endings, and knows the disk has it', async () => {
		const afterWrite = vi.fn();
		const { buffers, text, disk } = await open({ 'main.tex': 'a\r\nb\r\n' }, { afterWrite });
		buffers.fold('main.tex', 'a\nb!\n');
		expect(buffers.hasPending('main.tex')).toBe(true);
		await buffers.flushAll();
		expect(disk['main.tex']).toBe('a\r\nb!\r\n');
		expect([buffers.isDirty('main.tex'), buffers.hasPending('main.tex'), text.toString()]).toEqual([false, false, 'a\nb!\n']);
		expect(afterWrite).toHaveBeenCalledWith('root/main.tex', 'a\nb!\n');
	});

	it('merges a change on disk in other words into the edit and writes the merge', async () => {
		const { buffers, text, disk } = await open({ 'main.tex': 'Alpha beta gamma.' }, { diskChanged: async () => true });
		buffers.fold('main.tex', 'Alpha NEW beta gamma.');
		disk['main.tex'] = 'Alpha beta OMEGA.';
		await buffers.flushAll();
		expect([text.toString(), disk['main.tex'], buffers.hasPending('main.tex')]).toEqual([
			'Alpha NEW beta OMEGA.',
			'Alpha NEW beta OMEGA.',
			false
		]);
	});

	it('holds an edit to the words the disk changed until the choice; Keep Memory Changes writes it', async () => {
		const conflict = vi.fn();
		const { buffers, disk } = await open({ 'main.tex': 'one' }, { diskChanged: async () => true, conflict });
		buffers.fold('main.tex', 'mine');
		disk['main.tex'] = 'theirs';
		await buffers.flushAll();
		expect([disk['main.tex'], buffers.conflictedFiles]).toEqual(['theirs', ['main.tex']]);
		expect(conflict).toHaveBeenCalledWith('root/main.tex', 'theirs', 'mine');
		await buffers.resolveConflict('main.tex', 'memory');
		expect([disk['main.tex'], buffers.conflictedFiles]).toEqual(['mine', []]);
	});

	it('retries a file the disk holds for a moment, and never calls it deleted', async () => {
		const deleted = vi.fn();
		const failed = vi.fn();
		const { buffers, disk, fs } = await open({ 'main.tex': 'one' }, { diskChanged: async () => true, deleted, failed });
		const read = fs.readBytes;
		fs.readBytes = async () => {
			throw new Error('EBUSY: resource busy or locked');
		};
		buffers.fold('main.tex', 'two');
		await buffers.flushAll();
		fs.readBytes = read;
		await buffers.flushAll();
		expect([deleted.mock.calls.length, failed.mock.calls.length > 0, disk['main.tex']]).toEqual([0, true, 'two']);
	});

	it('takes a file out of the conflict once a write lands', async () => {
		const resolved = vi.fn();
		const { buffers, disk } = await open({ 'main.tex': 'one' }, { diskChanged: async () => true, resolved });
		buffers.fold('main.tex', 'mine');
		disk['main.tex'] = 'theirs';
		await buffers.flushAll();
		disk['main.tex'] = 'one';
		await buffers.save('main.tex');
		expect([buffers.conflictedFiles, resolved.mock.calls[0], disk['main.tex']]).toEqual([[], ['root/main.tex'], 'mine']);
	});

	it('keeps an edit that failed to write, and the next flush lands it', async () => {
		const failed = vi.fn();
		const { buffers, disk, fs } = await open({ 'main.tex': 'one' }, { failed });
		const write = fs.writeText;
		fs.writeText = async () => {
			throw new Error('locked');
		};
		buffers.fold('main.tex', 'two');
		await buffers.flushAll();
		expect([disk['main.tex'], buffers.hasPending('main.tex'), failed.mock.calls.length]).toEqual(['one', true, 1]);
		fs.writeText = write;
		await buffers.flushAll();
		expect(disk['main.tex']).toBe('two');
	});

	it('tries a failed write again on its own, and lists the file as not on disk until it lands', async () => {
		vi.useFakeTimers();
		try {
			const { buffers, disk, fs } = await open({ 'main.tex': 'one' });
			const write = fs.writeText;
			fs.writeText = async () => {
				throw new Error('locked');
			};
			buffers.fold('main.tex', 'two');
			await buffers.flushAll();
			expect(buffers.unwrittenFiles).toEqual(['main.tex']);
			fs.writeText = write;
			await vi.advanceTimersByTimeAsync(10_000);
			expect([disk['main.tex'], buffers.unwrittenFiles]).toEqual(['two', []]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('undoes the save check rewrite together with the edit it saved, and keeps a redo waiting', async () => {
		const { buffers, text, disk } = await open({ 'main.tex': 'one' }, { verify: async (_p, c) => (c === 'two' ? 'TWO' : null) });
		const um = buffers.undoOf('main.tex')!;
		buffers.fold('main.tex', 'two');
		// the write comes after the autosave delay, well past the history's grouping window
		um.stopCapturing();
		await buffers.flushAll();
		expect(disk['main.tex']).toBe('TWO');
		um.undo();
		await buffers.flushAll();
		expect([text.toString(), disk['main.tex'], um.redoStack.length]).toEqual(['one', 'one', 1]);
	});

	it('writes what the save check hands back, and the text takes it too', async () => {
		const { buffers, text, disk } = await open({ 'main.tex': 'one' }, { verify: async (_p, c) => c.toUpperCase() });
		buffers.fold('main.tex', 'two');
		await buffers.flushAll();
		expect([disk['main.tex'], text.toString()]).toEqual(['TWO', 'TWO']);
	});
});

describe('TextBuffers when the disk holds no text', () => {
	// a Latin-1 é, which is no UTF-8
	const latin1 = new Uint8Array([0x63, 0x61, 0x66, 0xe9]);

	async function unreadableOnDisk(hooks: WriteHooks = {}) {
		const conflict = vi.fn();
		const opened = await open({ 'main.tex': 'one' }, { diskChanged: async () => true, conflict, ...hooks });
		opened.buffers.fold('main.tex', 'mine');
		opened.fs.readBytes = async () => latin1;
		await opened.buffers.flushAll();
		return { ...opened, conflict };
	}

	it('asks, as a conflict with no disk text, instead of holding the edits with no way out; Keep writes them', async () => {
		const failed = vi.fn();
		const { buffers, disk, conflict } = await unreadableOnDisk({ failed });
		expect([conflict.mock.calls, failed.mock.calls, buffers.conflictedFiles]).toEqual([
			[['root/main.tex', null, 'mine']],
			[],
			['main.tex']
		]);
		await buffers.resolveConflict('main.tex', 'memory');
		expect([disk['main.tex'], buffers.conflictedFiles, buffers.hasPending('main.tex')]).toEqual(['mine', [], false]);
	});

	it('closes the file when the edits are discarded and the disk still holds no text, writing nothing', async () => {
		const unreadable = vi.fn();
		const { buffers, writes } = await unreadableOnDisk({ unreadable });
		await buffers.resolveConflict('main.tex', 'disk');
		expect([unreadable.mock.calls, writes]).toEqual([[['root/main.tex']], []]);
	});

	it('takes the disk in when it reads as text again by the time the edits are discarded', async () => {
		const unreadable = vi.fn();
		const { buffers, text, fs } = await unreadableOnDisk({ unreadable });
		fs.readBytes = async () => new TextEncoder().encode('fixed outside');
		await buffers.resolveConflict('main.tex', 'disk');
		expect([text.toString(), unreadable.mock.calls]).toEqual(['fixed outside', []]);
	});

	it('drops the question on its own when the disk reads as text again, and the held edits are written', async () => {
		const resolved = vi.fn();
		const { buffers, fs, disk } = await unreadableOnDisk({ resolved });
		fs.readBytes = async () => new TextEncoder().encode('one');
		await buffers.syncFromDisk();
		await buffers.flushAll();
		expect([resolved.mock.calls, buffers.conflictedFiles, disk['main.tex']]).toEqual([[['root/main.tex']], [], 'mine']);
	});

	it('asks nothing for a file with no unsaved edits, and takes the disk in once it reads as text', async () => {
		const conflict = vi.fn();
		const failed = vi.fn();
		const { buffers, text, fs } = await open({ 'main.tex': 'one' }, { diskChanged: async () => true, conflict, failed });
		fs.readBytes = async () => latin1;
		await buffers.syncFromDisk();
		expect([conflict.mock.calls, failed.mock.calls, buffers.conflictedFiles, text.toString()]).toEqual([[], [], [], 'one']);
		fs.readBytes = async () => new TextEncoder().encode('two');
		await buffers.syncFromDisk();
		expect(text.toString()).toBe('two');
	});
});

describe('TextBuffers taking in the disk', () => {
	it('takes a change on disk in as an undoable edit it never writes back; the undo is written', async () => {
		const { buffers, text, disk, writes } = await open({ 'main.tex': 'one' });
		disk['main.tex'] = 'two';
		buffers.adoptDisk('main.tex', 'two');
		await buffers.flushAll();
		expect([text.toString(), writes.length, buffers.isDirty('main.tex')]).toEqual(['two', 0, false]);
		buffers.undoOf('main.tex')!.undo();
		await buffers.flushAll();
		expect([text.toString(), disk['main.tex']]).toEqual(['one', 'one']);
	});

	it('keeps a change on disk when an editor that has not taken it in yet writes', async () => {
		const { buffers, text } = await open({ 'main.tex': '\\documentclass{article}\nAlpha beta.\n' });
		buffers.adoptDisk('main.tex', '\\documentclass{report}\nAlpha beta.\n');
		buffers.fold('main.tex', text.toString());
		buffers.fold('main.tex', '\\documentclass{article}\nAlpha beta.\n', '\\documentclass{article}\nAlpha beta.\n');
		buffers.fold('main.tex', '\\documentclass{article}\nAlpha NEW beta.\n', '\\documentclass{article}\nAlpha beta.\n');
		expect(text.toString()).toBe('\\documentclass{report}\nAlpha NEW beta.\n');
	});

	it('takes a change on disk word by word, so text the disk left alone keeps its place', async () => {
		const { buffers, text } = await open({ 'main.tex': 'New top.\n\n\\begin{tikzpicture}\n\\node {Hello};\n\\end{tikzpicture}\n' });
		const kept = Y.createRelativePositionFromTypeIndex(text, text.toString().indexOf('\\begin'), 0);
		buffers.adoptDisk('main.tex', 'Agent line.\n\nNew top.\n\n\\begin{tikzpicture}\n\\node {Howdy};\n\\end{tikzpicture}\n');
		expect(text.toString()).toContain('{Howdy}');
		expect(Y.getItem(text.doc!.store, kept.item!).deleted).toBe(false);
	});

	it('asks before an undo takes back a disk change, which is a step of its own; typing undoes without asking', async () => {
		const { buffers, text } = await open({ 'main.tex': 'one' });
		const um = buffers.undoOf('main.tex')!;
		buffers.fold('main.tex', 'one typed');
		buffers.adoptDisk('main.tex', 'one typed disk');
		buffers.fold('main.tex', 'one typed disk more');
		let answer = false;
		const asked: string[] = [];
		askBeforeDiskUndo(async (file) => (asked.push(file), answer));
		try {
			um.undo();
			expect(text.toString()).toBe('one typed disk');
			um.undo();
			await vi.waitFor(() => expect(asked).toEqual(['main.tex']));
			await new Promise((r) => setTimeout(r, 0));
			expect(text.toString()).toBe('one typed disk');
			answer = true;
			um.undo();
			await vi.waitFor(() => expect(text.toString()).toBe('one typed'));
			um.undo();
			expect([text.toString(), asked.length]).toEqual(['one', 2]);
		} finally {
			askBeforeDiskUndo(null);
		}
	});

	it('catches a file up with its disk, and merges into one holding edits in other words', async () => {
		const { buffers, text, disk } = await open({ 'main.tex': 'one', 'other.tex': 'x y' }, { diskChanged: async () => true });
		await buffers.ensure('other.tex');
		disk['main.tex'] = 'outside';
		disk['other.tex'] = 'x z';
		buffers.fold('other.tex', 'w x y');
		await buffers.syncFromDisk();
		await buffers.flushAll();
		expect([text.toString(), buffers.text('other.tex')!.toString(), disk['other.tex']]).toEqual(['outside', 'w x z', 'w x z']);
	});

	it('dropping edits held by a conflict leaves the outside change standing, and the next catch-up takes it', async () => {
		const stamped: Record<string, string> = {};
		const d = fakeDisk({ 'main.tex': 'base' });
		const rel = (p: string) => p.replace(/^root\//, '');
		const buffers = new TextBuffers('root', d.fs, (r, x) => `${r}/${x}`);
		buffers.hooks = {
			diskChanged: async (p) => (p in stamped || rel(p) in stamped ? d.disk[rel(p)] !== stamped[rel(p)] : false),
			recordStamp: async (p) => void (stamped[rel(p)] = d.disk[rel(p)])
		};
		await buffers.ensure('main.tex');
		buffers.fold('main.tex', 'mine');
		d.disk['main.tex'] = 'theirs';
		await buffers.flushAll();
		expect(buffers.conflictedFiles).toEqual(['main.tex']);
		buffers.revert('main.tex');
		expect([buffers.conflictedFiles, d.disk['main.tex']]).toEqual([[], 'theirs']);
		await buffers.syncFromDisk();
		expect(buffers.text('main.tex')!.toString()).toBe('theirs');
	});

	it('carries unwritten edits along a rename and writes them at the new name', async () => {
		const { buffers, disk } = await open({ 'main.tex': 'one' });
		buffers.fold('main.tex', 'two');
		disk['ch/main.tex'] = disk['main.tex'];
		delete disk['main.tex'];
		buffers.move('main.tex', 'ch/main.tex');
		await buffers.flushAll();
		expect([disk['ch/main.tex'], buffers.has('main.tex')]).toEqual(['two', false]);
	});
});

describe('TextBuffers and a session', () => {
	it('keeps hidden files out of the doc a session shares, and lists the rest when sharing starts', async () => {
		const { buffers, disk } = await open({ 'main.tex': 'one', '.latexmkrc': '$pdf_mode = 1;', 'refs.bib': '@a{b}' });
		await buffers.ensure('.latexmkrc');
		buffers.fold('.latexmkrc', '$pdf_mode = 4;');
		await buffers.flushAll();
		expect(disk['.latexmkrc']).toBe('$pdf_mode = 4;');
		await buffers.sharing.start();
		const manifest = manifestOf(buffers.shared);
		expect([manifest.get('main.tex')?.kind, manifest.get('refs.bib')?.kind, manifest.has('.latexmkrc')]).toEqual(['text', 'text', false]);
	});

	it('moves a shared file as the same text, so what a guest typed before it heard of the rename is written to the new name', async () => {
		const { buffers, disk } = await open({ 'main.tex': 'one', 'notes.md': 'Some notes.' });
		await buffers.sharing.start();
		const guest = new Y.Doc();
		Y.applyUpdate(guest, Y.encodeStateAsUpdate(buffers.shared));
		textOf(guest, 'notes.md').insert(11, ' And more');
		const typed = Y.encodeStateAsUpdate(guest, Y.encodeStateVector(buffers.shared));
		disk['notes4.md'] = disk['notes.md'];
		delete disk['notes.md'];
		buffers.move('notes.md', 'notes4.md');
		Y.applyUpdate(buffers.shared, typed);
		Y.applyUpdate(guest, Y.encodeStateAsUpdate(buffers.shared, Y.encodeStateVector(guest)));
		await buffers.flushAll();
		expect([disk['notes4.md'], textOf(guest, 'notes4.md').toString(), manifestMoves(['notes.md', 'main.tex'], manifestOf(guest))]).toEqual([
			'Some notes. And more',
			'Some notes. And more',
			[['notes.md', 'notes4.md']]
		]);
	});
});

describe('TextBuffers around writes that race', () => {
	it('holds a file outside the folder by its own path, writes it there and never shares it', async () => {
		const { buffers, disk } = await open({ 'main.tex': 'one', '/elsewhere/defs.tex': 'defs' });
		await buffers.ensure('/elsewhere/defs.tex');
		buffers.fold('/elsewhere/defs.tex', 'defs changed');
		await buffers.flushAll();
		expect([disk['/elsewhere/defs.tex'], buffers.inShared('/elsewhere/defs.tex')]).toEqual(['defs changed', false]);
	});

	it('saves the text when the comment log cannot be written', async () => {
		const beforeWrite = async () => {
			throw new Error('read-only .texpile');
		};
		const { buffers, disk } = await open({ 'main.tex': 'one' }, { beforeWrite });
		buffers.fold('main.tex', 'two');
		await buffers.flushAll();
		expect(disk['main.tex']).toBe('two');
	});

	it('writes nothing to a file deleted outside, Ctrl+S neither, and says it is gone', async () => {
		const deleted = vi.fn();
		const d = fakeDisk({ 'main.tex': 'one' });
		const buffers = new TextBuffers('root', d.fs, (r, rel) => `${r}/${rel}`);
		buffers.hooks = { diskChanged: async (p) => (p.replace(/^root\//, '') in d.disk ? false : 'gone'), deleted };
		await buffers.ensure('main.tex');
		buffers.fold('main.tex', 'two');
		delete d.disk['main.tex'];
		await buffers.flushAll();
		await buffers.save('main.tex');
		expect(['main.tex' in d.disk, deleted.mock.calls[0]]).toEqual([false, ['root/main.tex']]);
	});

	it('writes nothing over a change on disk made while the save check ran', async () => {
		const stamped: Record<string, string> = {};
		const d = fakeDisk({ 'main.tex': 'one' });
		const rel = (p: string) => p.replace(/^root\//, '');
		const buffers = new TextBuffers('root', d.fs, (r, x) => `${r}/${x}`);
		buffers.hooks = {
			diskChanged: async (p) => p in stamped && d.disk[rel(p)] !== stamped[p],
			recordStamp: async (p) => void (stamped[p] = d.disk[rel(p)]),
			verify: async () => {
				d.disk['main.tex'] = 'theirs';
				return null;
			}
		};
		await buffers.ensure('main.tex');
		await Promise.resolve();
		buffers.fold('main.tex', 'mine');
		await buffers.flushAll();
		expect([d.disk['main.tex'], buffers.conflictedFiles]).toEqual(['theirs', ['main.tex']]);
	});

	it('a rename while a write waits on the save check leaves the old name gone', async () => {
		let release = () => {};
		let entered = () => {};
		const checked = new Promise<void>((r) => (release = r));
		const inCheck = new Promise<void>((r) => (entered = r));
		const verify = async () => {
			entered();
			await checked;
			return null;
		};
		const { buffers, disk } = await open({ 'main.tex': 'one' }, { verify });
		buffers.fold('main.tex', 'two');
		const writing = buffers.flushAll();
		await inCheck;
		disk['ch.tex'] = disk['main.tex'];
		delete disk['main.tex'];
		buffers.move('main.tex', 'ch.tex');
		release();
		await writing;
		await buffers.flushAll();
		expect(['main.tex' in disk, disk['ch.tex']]).toEqual([false, 'two']);
	});

	it('keeps a byte order mark through a save', async () => {
		const { buffers, disk } = await open({ 'main.tex': '﻿one' });
		buffers.fold('main.tex', buffers.text('main.tex')!.toString() + '!');
		await buffers.flushAll();
		expect(disk['main.tex']).toBe('﻿one!');
	});
});

describe('TextBuffers when a session starts', () => {
	it('sends nothing deleted before it started', async () => {
		const { buffers, text } = await open({ 'main.tex': 'one' });
		buffers.fold('main.tex', 'one secret words');
		buffers.undoOf('main.tex')!.stopCapturing();
		buffers.fold('main.tex', 'one');
		await buffers.sharing.start();
		expect([text.toString(), new TextDecoder().decode(Y.encodeStateAsUpdate(buffers.shared)).includes('secret')]).toEqual(['one', false]);
	});

	it('keeps the edits of a file opened while its files were read', async () => {
		let release = () => {};
		const slow = new Promise<void>((r) => (release = r));
		const { buffers, fs } = await open({ 'main.tex': 'one', 'ch.tex': 'disk' });
		const read = fs.readBytes;
		let reads = 0;
		// the session's read of ch.tex waits; the editor's own read of it does not
		fs.readBytes = async (p: string) => {
			if (p === 'root/ch.tex' && reads++ === 0) await slow;
			return read(p);
		};
		const starting = buffers.sharing.start();
		await new Promise((r) => setTimeout(r, 0));
		await buffers.ensure('ch.tex');
		buffers.fold('ch.tex', 'typed meanwhile');
		release();
		await starting;
		expect(buffers.text('ch.tex')!.toString()).toBe('typed meanwhile');
	});
});
