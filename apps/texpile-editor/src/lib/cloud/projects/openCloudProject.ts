// the owner opens a project through their own link, as anyone with a link joins it
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { navigate } from '$lib/router.svelte';
import { box } from '$lib/runes/box.svelte';
import { userData } from '$lib/storage/userData';
import type { CloudProject } from '../cloudApi';

/** the project being opened from the start screen, which shows its own card in place of the join form */
export const cloudOpening = box<{ project: CloudProject; login: string } | null>(null);

export async function openCloudProject(project: CloudProject, login: string): Promise<void> {
	const link = project.links.find((l) => l.own);
	if (!link) return;
	cloudOpening.current = { project, login };
	navigate('/session');
	await collabGuest.join({ code: link.code, cloud: true, server: project.server }, userData.current.collabName.trim() || login);
}

export function stopOpening(): void {
	collabGuest.reset();
	navigate('/');
}
