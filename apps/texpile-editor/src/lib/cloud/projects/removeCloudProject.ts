import { promptAsk } from '$lib/modals/confirm.svelte';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { CloudApiError, removeCloudProject, type CloudProject } from '../cloudApi';
import { cloudErrorText } from '../cloudErrorText';
import { TEXPILE_SERVER } from '../servers/serverAddress';
import { serverName, serverStorageName } from '../servers/serverNames.svelte';
import { cloudProjects } from './cloudProjects.svelte';

async function agreedTo(message: string, label: string): Promise<boolean> {
	const go = await promptAsk({
		title: m.cloud_remove_project(),
		message,
		buttons: [
			{ id: 'remove', label, primary: true },
			{ id: 'cancel', label: m.cloud_cancel() }
		],
		cancelId: 'cancel',
		danger: true
	});
	return go === 'remove';
}

/** false when the storage does not have the last edits and the owner keeps the project for them */
async function removeSaved(project: CloudProject): Promise<boolean> {
	try {
		await removeCloudProject(project);
	} catch (e) {
		if (!(e instanceof CloudApiError) || e.code !== 'unsaved') throw e;
		if (
			!(await agreedTo(
				m.cloud_remove_unsaved_detail({ name: project.fullName, place: serverStorageName(project.server) }),
				m.cloud_remove_unsaved()
			))
		)
			return false;
		await removeCloudProject(project, true);
	}
	return true;
}

/** Stop Sharing: every link stops working, the files stay where they are */
export async function confirmRemoveProject(project: CloudProject): Promise<void> {
	const detail =
		project.server === TEXPILE_SERVER
			? m.cloud_remove_project_detail({ name: project.fullName })
			: m.cloud_remove_server_project_detail({ name: project.fullName, server: serverName(project.server) });
	if (!(await agreedTo(detail, m.cloud_remove_project()))) return;
	try {
		if (await removeSaved(project)) cloudProjects.drop(project);
	} catch (e) {
		toaster.error({ title: m.cloud_remove_failed(), description: cloudErrorText(e) });
	}
}
