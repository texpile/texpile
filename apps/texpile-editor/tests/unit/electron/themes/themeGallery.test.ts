import { describe, it, expect, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	clearGalleryCache,
	galleryEntry,
	installTheme,
	listGallery,
	removeTheme
} from '../../../../../../electron/src/themes/themeGallery';

function file(path: string, body: string) {
	return {
		path,
		size: Buffer.byteLength(body),
		sha: createHash('sha1')
			.update(`blob ${Buffer.byteLength(body)}\0${body}`)
			.digest('hex')
	};
}

const ENTRY = { name: 'sepia', label: 'Sepia', author: 'someone', description: 'Warm paper.', repo: 'someone/sepia' };

describe('galleryEntry', () => {
	// the index comes from the web, and its paths become paths in the themes folder
	it.each(['../sepia.css', 'sepia/../../evil.css', 'other.css', 'sepia/run.js', '/etc/sepia.css', 'sepia/'])('refuses %s', (path) => {
		expect(galleryEntry({ ...ENTRY, files: [file('sepia.css', 'a{}'), file(path, 'x')] })).toBeNull();
	});
});

describe('installTheme', () => {
	beforeEach(() => clearGalleryCache());

	it('writes nothing when a file does not match its hash', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'themes-'));
		// sepia.css as GitHub lists it (git hash-object)
		const files = [{ path: 'sepia.css', size: 3, sha: '8f0ede12302e72f971c2f86cc20bdf5ae4300e4b' }, file('sepia/paper.png', 'png')];
		const served: Record<string, string> = { 'sepia.css': 'a{}', 'sepia/paper.png': 'tampered' };
		const fetch = async (url: string) =>
			url.endsWith('index.json')
				? new Response(JSON.stringify({ v: 1, themes: [{ ...ENTRY, files }] }))
				: new Response(served[url.split('/files/sepia/')[1]]);
		await expect(installTheme(fetch, 'test', dir, 'sepia')).rejects.toThrow('does not match');
		expect(readdirSync(dir)).toEqual([]);
		served['sepia/paper.png'] = 'png';
		await installTheme(fetch, 'test', dir, 'sepia');
		expect(readFileSync(join(dir, 'sepia/paper.png'), 'utf8')).toBe('png');
		expect(readdirSync(dir).sort()).toEqual(['.gallery.json', 'sepia', 'sepia.css']);
	});

	function served(css: string) {
		const files = [file('sepia.css', css)];
		return async (url: string) =>
			url.endsWith('index.json') ? new Response(JSON.stringify({ v: 1, themes: [{ ...ENTRY, files }] })) : new Response(css);
	}
	const stateIn = async (fetch: ReturnType<typeof served>, dir: string) => {
		clearGalleryCache();
		const list = await listGallery(fetch, 'test', dir);
		return list.ok ? list.themes[0].state : list.reason;
	};

	it('leaves a theme of the same name that it did not install alone', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'themes-'));
		writeFileSync(join(dir, 'sepia.css'), 'mine{}');
		const fetch = served('a{}');
		expect(await stateIn(fetch, dir)).toBe('taken');
		await expect(installTheme(fetch, 'test', dir, 'sepia')).rejects.toThrow('already in the themes folder');
		await expect(removeTheme(dir, 'sepia')).rejects.toThrow();
		expect(readFileSync(join(dir, 'sepia.css'), 'utf8')).toBe('mine{}');
	});

	it('tells an update by the author from an edit on this computer', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'themes-'));
		await installTheme(served('a{}'), 'test', dir, 'sepia');
		expect(await stateIn(served('a{}'), dir)).toBe('installed');
		expect(await stateIn(served('b{}'), dir)).toBe('changed');
		writeFileSync(join(dir, 'sepia.css'), 'edited{}');
		expect(await stateIn(served('b{}'), dir)).toBe('edited');
		await removeTheme(dir, 'sepia');
		expect(readdirSync(dir)).toEqual(['.gallery.json']);
	});
});
