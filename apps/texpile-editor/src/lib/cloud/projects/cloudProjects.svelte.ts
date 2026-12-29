// the owner's shared projects on every server they are signed in to, for the start screen and the Share dialog
import { normalizeShareCode } from '$lib/collab/e2e/shareCode';
import { CloudApiError, cloudProjects as fetchProjects, type CloudProject } from '../cloudApi';
import { cloudErrorText } from '../cloudErrorText';
import { serverLogin, signedInServers, signedOutOf } from '../servers/serverLogin';
import { inKnownOrder, keepKnownProjects, knownProjectsOf, leadKnownProjects, type KnownProject } from './knownProjects';

class CloudProjects {
	private answers = $state<Record<string, { login: string; projects: CloudProject[] }>>({});
	private errors = $state<Record<string, string>>({});
	private readonly running = new Map<string, Promise<void>>();

	/** null until the server answered for who is signed in now */
	private answerOf(server: string): CloudProject[] | null {
		const answer = this.answers[server];
		return answer && answer.login === serverLogin(server) ? answer.projects : null;
	}

	private knownOf(server: string): KnownProject[] | null {
		const login = serverLogin(server);
		return login ? knownProjectsOf(server, login) : null;
	}

	/** as the servers have them, links included; none of a server until it answered */
	get list(): CloudProject[] {
		return inKnownOrder(signedInServers().flatMap((s) => this.answerOf(s) ?? []));
	}

	/** what a screen lists: the names known from last time until their server answers */
	get rows(): KnownProject[] {
		return inKnownOrder(signedInServers().flatMap((s): KnownProject[] => this.answerOf(s) ?? this.knownOf(s) ?? []));
	}

	/** signed in, and nothing to list yet */
	get loading(): boolean {
		return signedInServers().some((s) => !this.answerOf(s) && !this.errors[s] && !this.knownOf(s));
	}

	/** the servers that did not answer and never listed anything before */
	get failed(): string[] {
		return signedInServers().filter((s) => this.errors[s] && !this.answerOf(s) && !this.knownOf(s)?.length);
	}

	error(server: string): string {
		return this.errors[server] ?? '';
	}

	async refresh(): Promise<void> {
		await Promise.all(signedInServers().map((s) => this.refreshServer(s)));
	}

	private refreshServer(server: string): Promise<void> {
		const running = this.running.get(server) ?? this.fetch(server).finally(() => this.running.delete(server));
		this.running.set(server, running);
		return running;
	}

	private async fetch(server: string): Promise<void> {
		const login = serverLogin(server);
		if (!login) return;
		this.errors[server] = '';
		try {
			const projects = await fetchProjects(server);
			if (serverLogin(server) === login) this.keep(server, projects);
		} catch (e) {
			if (e instanceof CloudApiError && e.status === 401) signedOutOf(server);
			else this.errors[server] = cloudErrorText(e);
		}
	}

	private keep(server: string, projects: CloudProject[]): void {
		const login = serverLogin(server);
		if (!login) return;
		this.answers[server] = { login, projects };
		keepKnownProjects(server, login, projects);
	}

	/** a listed project with its links, asked of the server when only its name is known */
	async find({ id, server }: KnownProject): Promise<CloudProject | null> {
		if (!this.answerOf(server)) await this.refreshServer(server);
		return this.list.find((p) => p.id === id) ?? null;
	}

	/** the owner's project a link's code opens */
	ofCode(code: string): CloudProject | null {
		const wanted = normalizeShareCode(code);
		return this.list.find((p) => p.links.some((l) => normalizeShareCode(l.code) === wanted)) ?? null;
	}

	opened(id: string): void {
		leadKnownProjects(id);
	}

	drop({ id, server }: KnownProject): void {
		this.keep(
			server,
			(this.answerOf(server) ?? []).filter((p) => p.id !== id)
		);
	}

	set(project: CloudProject): void {
		const had = this.answerOf(project.server) ?? [];
		this.keep(
			project.server,
			had.some((p) => p.id === project.id) ? had.map((p) => (p.id === project.id ? project : p)) : [project, ...had]
		);
	}
}

export const cloudProjects = new CloudProjects();
