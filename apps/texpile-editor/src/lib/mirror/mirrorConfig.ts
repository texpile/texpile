import { fileService } from '$lib/files/service/fileService';
import { texpilePath } from '$lib/workspace/texpileDir';

/** `.texpile/mirror.json`, which the main process writes when it makes the folder: what the folder mirrors */
export type OverleafMirrorConfig = { kind: 'overleaf'; server: string; projectId: string };
export type MirrorConfig = OverleafMirrorConfig | { kind: 'session' };

export async function readMirrorConfig(root: string): Promise<MirrorConfig | null> {
	const path = texpilePath(root, 'mirror.json');
	if (!path) return null;
	try {
		const config = JSON.parse(await fileService.readText(path)) as Partial<MirrorConfig> & Record<string, unknown>;
		if (config.kind === 'session') return { kind: 'session' };
		return config.kind === 'overleaf' && typeof config.projectId === 'string' && typeof config.server === 'string'
			? (config as MirrorConfig)
			: null;
	} catch {
		return null;
	}
}
