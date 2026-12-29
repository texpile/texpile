// adding, changing and removing one project's links, kept in the project list as they change
import { SvelteSet } from 'svelte/reactivity';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { normalizeShareCode } from '$lib/collab/e2e/shareCode';
import {
	addCloudLink,
	changeCloudLink,
	newOwnCloudLink,
	removeCloudLink,
	type CloudLink,
	type CloudProject,
	type CloudRole
} from '../cloudApi';
import { cloudErrorText } from '../cloudErrorText';
import { cloudProjects } from '../projects/cloudProjects.svelte';

export class ProjectLinks {
	/** the links a call is out for; the other rows stay usable */
	readonly busy = new SvelteSet<string>();
	adding = $state(false);
	error = $state('');
	/** an own link on its way out, no longer listed */
	private leaving = $state('');

	constructor(private readonly of: () => CloudProject) {}

	get project(): CloudProject {
		const id = this.of().id;
		return cloudProjects.list.find((p) => p.id === id) ?? this.of();
	}

	get shown(): CloudLink[] {
		return this.project.links.filter((l) => l.id !== this.leaving);
	}

	private setLinks(change: (links: CloudLink[]) => CloudLink[]): void {
		const p = this.project;
		cloudProjects.set({ ...p, links: change(p.links) });
	}

	private async run(linkId: string | null, work: () => Promise<void>): Promise<boolean> {
		if (linkId) this.busy.add(linkId);
		this.error = '';
		try {
			await work();
			return true;
		} catch (e) {
			this.error = cloudErrorText(e);
			return false;
		} finally {
			if (linkId) this.busy.delete(linkId);
		}
	}

	async add(name: string, role: CloudRole): Promise<boolean> {
		this.adding = true;
		const done = await this.run(null, async () => {
			const link = await addCloudLink(this.project, name, role);
			this.setLinks((links) => [...links, link]);
		});
		this.adding = false;
		return done;
	}

	/** shown at once, and put back when the server refuses */
	async changeRole(linkId: string, role: CloudRole): Promise<void> {
		const set = (to: CloudRole) => this.setLinks((links) => links.map((l) => (l.id === linkId ? { ...l, role: to } : l)));
		const before = this.project.links.find((l) => l.id === linkId)?.role;
		set(role);
		if (!(await this.run(linkId, async () => void (await changeCloudLink(this.project, linkId, role)))) && before) set(before);
	}

	/** the owner's own link replaced; a window open on the old one goes on under the new one before the old one ends */
	async replaceOwn(): Promise<void> {
		const old = this.project.links.find((l) => l.own);
		if (!old) return;
		await this.run(old.id, async () => {
			const link = await newOwnCloudLink(this.project);
			this.leaving = old.id;
			this.setLinks((links) => [link, ...links.map((l) => ({ ...l, own: false }))]);
			if (collabGuest.joined && collabGuest.link.code === normalizeShareCode(old.code)) await collabGuest.switchLink(link.code);
			await removeCloudLink(this.project, old.id);
			this.setLinks((links) => links.filter((l) => l.id !== old.id));
		});
		this.leaving = '';
	}

	remove(linkId: string): Promise<boolean> {
		return this.run(linkId, async () => {
			await removeCloudLink(this.project, linkId);
			this.setLinks((links) => links.filter((l) => l.id !== linkId));
		});
	}
}
