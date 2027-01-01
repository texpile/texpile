import { app, type WebContents } from 'electron';
import { createHash } from 'node:crypto';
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

/** a new folder for a mirror, known as one by its mirror.json; it is deleted with its window or by `disposeTempFolder`.
 *  `id` picks its parent: tabs and Version History are remembered by path, and two projects can have one name */
export async function makeTempFolder(sender: WebContents, kind: TempKind, id: string, name: string, config: object): Promise<string> {
	const parent = path.join(tempRoot(), kind, createHash('sha256').update(id).digest('hex').slice(0, 8));
	await fs.promises.mkdir(parent, { recursive: true });
	const taken = new Set((await fs.promises.readdir(parent)).map((n) => n.toLowerCase()));
	const folder = path.join(
		parent,
		freeFolderName(mirrorFolderName(name), (candidate) => taken.has(candidate.toLowerCase()))
	);
	live.add(folder);
	await fs.promises.mkdir(path.join(folder, '.texpile'), { recursive: true });
	await fs.promises.writeFile(path.join(folder, '.texpile', 'mirror.json'), JSON.stringify(config, null, '\t') + '\n');
	sender.once('destroyed', () => void disposeTempFolder(folder));
	return folder;
}

export function isTempFolder(folder: string): boolean {
	return path.resolve(folder).startsWith(tempRoot() + path.sep);
}

export async function disposeTempFolder(folder: string): Promise<void> {
	if (!live.delete(folder)) return;
	await fs.promises.rm(folder, { recursive: true, force: true });
	// stays while another window has the same project
	await fs.promises.rmdir(path.dirname(folder)).catch(() => {});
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
			if (![...live].some((f) => path.dirname(f) === folder))
				await fs.promises.rm(folder, { recursive: true, force: true }).catch(() => {});
		}
	}
}
