import { collabGuest } from '$lib/collab/guestStore.svelte';
import { CLOUD_PDF_UPLOAD, MAX_CLOUD_PDF_BYTES } from '$lib/collab/protocol';
import { fileService } from '$lib/files/service/fileService';
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { basename } from '$lib/workspace/fileSystem';

/** a desktop guest of a shared project hands its fresh PDF to the room, which keeps it for web guests */
export async function shareCloudPdf(absPath: string): Promise<void> {
	if (!collabGuest.joined || !collabGuest.cloud || collabGuest.link.viewOnly) return;
	const bytes = await fileService.readBytes(absPath, workspaceRoot.current ?? absPath).catch(() => null);
	if (!bytes?.byteLength || bytes.byteLength > MAX_CLOUD_PDF_BYTES) return;
	collabGuest.uploadFile(`${CLOUD_PDF_UPLOAD}${basename(absPath)}`, bytes);
}
