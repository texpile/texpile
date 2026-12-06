import { joinPath } from '$lib/workspace/fileSystem';
import { toLf } from '$lib/workspace/edits/lineEndings';
import { gitShowHead } from './git';

/** the file reads as the last commit has it, as a pull, a branch switch or a discard leaves it */
export async function readsAsCommitted(root: string | null, file: string, text: string): Promise<boolean> {
	if (!root) return false;
	const head = await gitShowHead(joinPath(root, file));
	return head.ok && head.hasHead && head.content !== undefined && toLf(head.content) === text;
}
