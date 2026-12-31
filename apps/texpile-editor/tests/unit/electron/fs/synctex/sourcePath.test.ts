import { afterAll, beforeAll, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourcePath } from '../../../../../../../electron/src/fs/synctex/sourcePath';

let root: string;
let pdf: string;
beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), 'texpile-synctex-'));
	mkdirSync(join(root, 'output'));
	pdf = join(root, 'output', 'main.pdf');
	for (const name of ['中文.tex', '联通.tex']) writeFileSync(join(root, name), '');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const gbk = (...bytes: number[]) => Buffer.concat([Buffer.from(bytes), Buffer.from('.tex')]);

it('reads a source path in the Windows code page as well as in UTF-8', () => {
	expect(sourcePath(gbk(0xd6, 0xd0, 0xce, 0xc4), pdf, 'gb18030')).toBe(join(root, '中文.tex'));
	expect(sourcePath(Buffer.from(join(root, '.', '中文.tex')), pdf, 'gb18030')).toBe(join(root, '中文.tex'));
	// these bytes are valid UTF-8 too, for another name
	expect(sourcePath(gbk(0xc1, 0xaa, 0xcd, 0xa8), pdf, 'gb18030')).toBe(join(root, '联通.tex'));
});
