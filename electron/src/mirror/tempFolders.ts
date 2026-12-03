import { app, type WebContents } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { isDev } from '../appIdentity';
import { freeFolderName, mirrorFolderName } from './mirrorFolderName';

export type TempKind = 'sessions' | 'overleaf';

const KINDS: TempKind[] = ['sessions', 'overleaf'];
const live = new Set<string>();
let swept = false;

function tempRoot(): string {
	if (isDev && process.env.TEXPILE_MIRROR_ROOT) return path.join(process.env.TEXPILE_MIRROR_ROOT, 'temp');
	return path.join(app.getPath('userData'), 'temp');
}

/** a new folder for a mirror, known as one by its mirror.json; it is deleted with its window or by `disposeTempFolder` */
export async function makeTempFolder(sender: WebContents, kind: TempKind, name: string, config: object): Promise<string> {
	const parent = path.join(tempRoot(), kind);
	await fs.promises.mkdir(parent, { recursive: true });
	const taken = new Set((await fs.promises.readdir(parent)).map((n) => n.toLowerCase()));
	const folder = path.join(
		parent,
		freeFolderName(mirrorFolderName(name), (candidate) => taken.has(candidate.toLowerCase()))
	);
	await fs.promises.mkdir(path.join(folder, '.texpile'), { recursive: true });
	await fs.promises.writeFile(path.join(folder, '.texpile', 'mirror.json'), JSON.stringify(config, null, '\t') + '\n');
	live.add(folder);
	sender.once('destroyed', () => void disposeTempFolder(folder));
	return folder;
}

export function isTempFolder(folder: string): boolean {
	return path.resolve(folder).startsWith(tempRoot() + path.sep);
}

export async function disposeTempFolder(folder: string): Promise<void> {
	if (!live.delete(folder)) return;
	await fs.promises.rm(folder, { recursive: true, force: true });
}

/** what a killed app left under temp/, once per launch */
export async function sweepTempFolders(): Promise<void> {
	if (swept) return;
	swept = true;
	for (const kind of KINDS) {
		const parent = path.join(tempRoot(), kind);
		const names = await fs.promises.readdir(parent).catch(() => [] as string[]);
		for (const name of names) {
			const folder = path.join(parent, name);
			if (!live.has(folder)) await fs.promises.rm(folder, { recursive: true, force: true }).catch(() => {});
		}
	}
}
