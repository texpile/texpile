import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { folderFiles } from '../../../../../../electron/src/cloud/folderFiles';
import { AVAILABLE, run, tempDir, removeTempDirs } from './gitLiveFixture';

afterEach(removeTempDirs);

it.skipIf(!AVAILABLE)('an uploaded folder leaves out what .gitignore does', async () => {
	const root = tempDir('texpile-upload-');
	mkdirSync(join(root, 'raw'));
	const files = ['main.tex', 'notes é.txt', 'raw/big.csv', '.gitignore'];
	for (const f of files) writeFileSync(join(root, f), f === '.gitignore' ? 'raw/\nnotes*\n' : f);
	run(root, 'init', '-q');
	const uploaded = await Array.fromAsync(folderFiles(root, files));
	expect(uploaded.map((f) => f.path)).toEqual(['main.tex', '.gitignore']);
});
