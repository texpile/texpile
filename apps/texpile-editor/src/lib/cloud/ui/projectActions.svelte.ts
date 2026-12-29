// what a listed project's row does; one known by name only waits for the server first
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import type { CloudProject } from '../cloudApi';
import { cloudProjects } from '../projects/cloudProjects.svelte';
import type { KnownProject } from '../projects/knownProjects';
import { serverLogin } from '../servers/serverLogin';
import { openCloudProject } from '../projects/openCloudProject';
import { confirmRemoveProject } from '../projects/removeCloudProject';

export class ProjectActions {
	/** the project whose row waits */
	waiting = $state('');
	sharing = $state<CloudProject | null>(null);
	shareOpen = $state(false);

	private async withProject(listed: KnownProject, work: (project: CloudProject) => unknown): Promise<void> {
		if (this.waiting) return;
		this.waiting = listed.id;
		try {
			const project = await cloudProjects.find(listed);
			if (project) await work(project);
			else if (cloudProjects.error(listed.server))
				toaster.error({ title: m.cloud_projects_failed(), description: cloudProjects.error(listed.server) });
		} finally {
			this.waiting = '';
		}
	}

	open(listed: KnownProject): Promise<void> {
		return this.withProject(listed, (project) => {
			const login = serverLogin(project.server);
			if (!login || project.paused) return;
			cloudProjects.opened(project.id);
			void openCloudProject(project, login);
		});
	}

	share(listed: KnownProject): Promise<void> {
		return this.withProject(listed, (project) => {
			this.sharing = project;
			this.shareOpen = true;
		});
	}

	remove(listed: KnownProject): Promise<void> {
		return this.withProject(listed, confirmRemoveProject);
	}
}
