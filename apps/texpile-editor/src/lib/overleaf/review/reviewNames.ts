import type { OverleafJoinedProject } from '../native/overleafTypes';
import { fetchChangeUsers, type OverleafUserInfo } from './overleafReviewApi';

const UNKNOWN = 'Overleaf user';

function displayName(user: OverleafUserInfo): string {
	return [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email || UNKNOWN;
}

// who the authors of comments and tracked changes are, by Overleaf's user id
export class ReviewNames {
	private readonly names = new Map<string, string>();
	private asked = false;

	constructor(
		private readonly projectId: string,
		project: OverleafJoinedProject
	) {
		for (const user of [project.owner, ...(project.members ?? [])]) if (user) this.remember(user);
	}

	remember(user: OverleafUserInfo | undefined): void {
		const id = user?.id ?? user?._id;
		if (user && id) this.names.set(id, displayName(user));
	}

	nameOf(userId: string): string {
		return this.names.get(userId) ?? UNKNOWN;
	}

	/** the users with changes the project does not list as members, asked for once */
	async learn(userIds: string[]): Promise<void> {
		if (this.asked || userIds.every((id) => this.names.has(id))) return;
		this.asked = true;
		for (const user of await fetchChangeUsers(this.projectId).catch(() => [])) this.remember(user);
	}
}
