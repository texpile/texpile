// what Share does for the folder this window has open
import { cloudProjects } from '$lib/cloud/projects/cloudProjects.svelte';
import type { CloudProject } from '$lib/cloud/cloudApi';
import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
import { m } from '$lib/paraglide/messages';
import { collabGuest } from './guestStore.svelte';

/** the reader's own cloud project, when that is what the window has open */
export function ownedCloudProject(): CloudProject | null {
	return collabGuest.joined && collabGuest.cloud ? cloudProjects.ofCode(collabGuest.link.code) : null;
}

/** a guest is in someone's session, and only the owner of a cloud project hands out its links */
export function canShareFolder(): boolean {
	return !(collabGuest.joined || mirrorStatus.kind === 'session') || !!ownedCloudProject();
}

export function shareLabel(): string {
	return ownedCloudProject() ? m.session_cloud_share() : m.menubar_share_session();
}
