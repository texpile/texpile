// New Shared Project: the server when there are several. Texpile's asks for the GitHub sign-in, then the source, then
// GitHub's permission for a repo Texpile does not reach yet; a self-hosted one takes a folder
import { pickFolder } from '$lib/workspace/fileSystem';
import { m } from '$lib/paraglide/messages';
import { cloudAccount } from '../cloudAccount.svelte';
import { CloudApiError, cloudRepos, createCloudProject, repoHasDocuments, type CloudProject } from '../cloudApi';
import type { CloudRepo } from '../cloudBridge';
import { cloudErrorText } from '../cloudErrorText';
import { connectGithub } from '../connectGithub';
import { selfHostedServers } from '../servers/selfHostedServers.svelte';
import { TEXPILE_SERVER } from '../servers/serverAddress';
import { signedOutOf } from '../servers/serverLogin';
import { serverName } from '../servers/serverNames.svelte';
import { cloudProjects } from './cloudProjects.svelte';
import { repoNameOf, uploadFolderToGithub, uploadFolderToServer } from './uploadFolder';

export type NewCloudStep = 'checking' | 'connect' | 'confirm' | 'allow' | 'source';
type GithubAnswer = { login: string; repos: CloudRepo[]; organizationsUrl: string };

// the dialog opens on what GitHub said last time and asks again behind it
let lastAnswer: GithubAnswer | null = null;

export class NewCloudProject {
	private github = $state.raw<GithubAnswer | null>(lastAnswer?.login === cloudAccount.login ? lastAnswer : null);
	/** the repo GitHub is asked to let Texpile reach, and its page for that */
	allowing = $state.raw<{ repo: CloudRepo; url: string } | null>(null);
	/** the picked repo with no LaTeX or Typst file, until they say it is the right one */
	confirming = $state.raw<CloudRepo | null>(null);
	checking = $state(false);
	uploading = $state(false);
	openingRepo = $state<number | null>(null);
	error = $state('');
	private chosen = $state(cloudAccount.login ? TEXPILE_SERVER : (selfHostedServers.connected[0]?.address ?? TEXPILE_SERVER));
	private awaitsGithub = false;

	constructor(private readonly opened: (project: CloudProject) => void) {}

	/** where it is made; Texpile's when the chosen one refused its key meanwhile */
	get server(): string {
		return selfHostedServers.connected.some((s) => s.address === this.chosen) ? this.chosen : TEXPILE_SERVER;
	}

	choose(server: string): void {
		this.chosen = server;
		this.error = '';
		this.start();
	}

	/** only Texpile's server lists repos */
	start(): void {
		if (this.server === TEXPILE_SERVER) void this.check();
	}

	get step(): NewCloudStep {
		if (!cloudAccount.login) return cloudAccount.checked ? 'connect' : 'checking';
		if (this.allowing) return 'allow';
		return this.confirming ? 'confirm' : 'source';
	}

	/** null until GitHub answered */
	get repos(): CloudRepo[] | null {
		return this.github?.repos ?? null;
	}

	get busy(): boolean {
		return this.uploading || this.openingRepo !== null;
	}

	private async run(work: () => Promise<void>): Promise<void> {
		this.error = '';
		try {
			await work();
		} catch (e) {
			if (e instanceof CloudApiError && e.status === 401) signedOutOf(e.server);
			else if (e instanceof CloudApiError && e.code === 'name-taken')
				this.error = m.cloud_name_taken_server({ server: serverName(e.server) });
			else this.error = cloudErrorText(e);
		}
	}

	/** the repos GitHub lists now */
	async check(): Promise<void> {
		if (this.checking) return;
		this.checking = true;
		await this.run(async () => {
			await cloudAccount.refresh();
			const login = cloudAccount.login;
			if (login) this.github = lastAnswer = { login, ...(await cloudRepos()) };
		});
		this.checking = false;
	}

	async connect(): Promise<void> {
		if (await connectGithub()) await this.check();
	}

	private openGithub(url: string | undefined): void {
		if (!url) return;
		this.awaitsGithub = true;
		window.open(url, '_blank', 'noopener,noreferrer');
	}

	allowRepo(): void {
		this.openGithub(this.allowing?.url);
	}

	/** GitHub's page where the sign-in asks an organization for its repos */
	allowOrganization(): void {
		this.openGithub(this.github?.organizationsUrl);
	}

	/** coming back from GitHub's page is the moment to look again */
	onFocus(): void {
		if (this.awaitsGithub) void (this.allowing ? this.tryAllowed() : this.check());
	}

	async tryAllowed(): Promise<void> {
		const repo = this.allowing?.repo;
		if (!repo || this.checking) return;
		this.checking = true;
		await this.run(() => this.make(repo));
		this.checking = false;
	}

	backToSource(): void {
		this.allowing = this.confirming = null;
		this.awaitsGithub = false;
		this.error = '';
		void this.check();
	}

	upload(): Promise<void> {
		return this.run(async () => {
			const root = await pickFolder();
			if (!root) return;
			this.uploading = true;
			if (this.server !== TEXPILE_SERVER)
				return this.done(await uploadFolderToServer(root, this.server).finally(() => (this.uploading = false)));
			const made = await uploadFolderToGithub(root)
				.then(async (res) => {
					if (res.ok) await this.make(res.repo);
					return res;
				})
				.finally(() => (this.uploading = false));
			if (made.ok) return;
			if (made.failure === 'signed-out') cloudAccount.signedOut();
			else if (made.failure === 'name-taken') this.error = m.cloud_name_taken({ name: repoNameOf(root) });
			else this.error = m.cloud_error({ message: made.error ?? made.failure });
		});
	}

	/** a repo picked in the list; one already shared was the right one before */
	openRepo(repo: CloudRepo): Promise<void> {
		return this.withRepo(repo, async () => {
			const shared = cloudProjects.list.some((p) => p.server === TEXPILE_SERVER && p.fullName === repo.fullName);
			if (shared || (await repoHasDocuments(repo))) await this.make(repo);
			else this.confirming = repo;
		});
	}

	useRepo(repo: CloudRepo): Promise<void> {
		return this.withRepo(repo, () => this.make(repo));
	}

	private withRepo(repo: CloudRepo, work: () => Promise<void>): Promise<void> {
		this.openingRepo = repo.id;
		return this.run(work).finally(() => (this.openingRepo = null));
	}

	private async make(repo: CloudRepo): Promise<void> {
		const made = await createCloudProject(repo);
		if ('project' in made) this.done(made.project);
		else this.allowing = { repo, url: made.allowUrl };
	}

	private done(project: CloudProject): void {
		cloudProjects.set(project);
		this.opened(project);
	}
}
