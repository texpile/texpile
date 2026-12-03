import { fileService } from '$lib/files/service/fileService';
import { MirrorRecords } from '$lib/mirror/mirrorRecords';
import { writeProjectConfig } from '$lib/workspace/projectConfig';
import { joinPath } from '$lib/workspace/fileSystem';
import { OverleafConnection } from '../project/overleafConnection';
import { OverleafTree, type OverleafEntity } from '../project/overleafTree';
import { decodeOverleafLines } from '../ot/overleafText';
import { readJoinDocReply } from '../ot/overleafSocket';

const AT_ONCE = 4;

/** the project's text documents into `root`, with the records the mirror reconciles from at its start */
export async function downloadOverleafProject(projectId: string, root: string): Promise<string[]> {
	const connection = await OverleafConnection.open(projectId);
	try {
		const tree = new OverleafTree(connection.joined.project.rootFolder);
		const records = new MirrorRecords(`${root.replace(/[\\/]+$/, '').replace(/\\/g, '/')}/.texpile/mirror`);
		const entities = tree.entities();
		for (const entity of entities.filter((e) => e.kind === 'folder')) {
			if (!(await fileService.exists(joinPath(root, entity.path)))) await fileService.create(joinPath(root, entity.path), 'dir');
			records.record(entity);
		}
		const main = connection.joined.project.rootDoc_id;
		// the main document first; the other files come down once the folder is open
		const files = entities.filter((e) => e.kind === 'doc').sort((a, b) => Number(b.id === main) - Number(a.id === main));
		async function fetchOne(entity: OverleafEntity): Promise<void> {
			const abs = joinPath(root, entity.path);
			const reply = readJoinDocReply(await connection.emit('joinDoc', [entity.id, -1, { encodeRanges: true }]));
			await connection.emit('leaveDoc', [entity.id]).catch(() => {});
			const text = decodeOverleafLines(reply.lines);
			await fileService.writeText(abs, text);
			records.setBase(entity.id, text);
			records.record(entity);
		}
		for (let i = 0; i < files.length; i += AT_ONCE) await Promise.all(files.slice(i, i + AT_ONCE).map(fetchOne));
		const mainPath = main ? tree.byId(main)?.path : undefined;
		if (mainPath) await writeProjectConfig(root, { v: 1, main: mainPath });
		await records.flush();
		return entities.filter((e) => e.kind === 'file').map((e) => e.path);
	} finally {
		connection.close();
	}
}
