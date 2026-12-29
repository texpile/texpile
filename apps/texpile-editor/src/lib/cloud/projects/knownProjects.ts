// what the start screen shows before the servers answer: whose projects, and their names. Never a link's code
import { updateUserData, userData } from '$lib/storage/userData';
import { TEXPILE_SERVER } from '../servers/serverAddress';

/** a project's name without its links */
export type KnownProject = { id: string; server: string; fullName: string; paused: string | null };
/** last opened first over all servers. `login`: whose the ones on Texpile's server are; `answered`: the servers that
 *  listed theirs, so that having none is known too */
export type KnownProjects = { login: string | null; answered: string[]; projects: KnownProject[] };

const NONE: KnownProjects = { login: null, answered: [], projects: [] };

function known(): KnownProjects {
	return userData.current.sharedProjects ?? NONE;
}

/** null when the server never listed any for this login */
export function knownProjectsOf(server: string, login: string): KnownProject[] | null {
	const k = known();
	if (!k.answered.includes(server) || (server === TEXPILE_SERVER && k.login !== login)) return null;
	return k.projects.filter((p) => p.server === server);
}

/** as known; one not known yet is new and leads */
export function inKnownOrder<T extends { id: string }>(projects: T[]): T[] {
	const at = new Map(known().projects.map((p, i) => [p.id, i]));
	return projects.toSorted((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1));
}

/** a server's first list goes under what was opened last; one new on a server listed before leads */
export function keepKnownProjects(server: string, login: string, projects: KnownProject[]): void {
	const k = known();
	const names = projects.map(({ id, fullName, paused }) => ({ id, server, fullName, paused }));
	const others = k.projects.filter((p) => p.server !== server);
	const listed = k.answered.includes(server);
	updateUserData({
		sharedProjects: {
			login: server === TEXPILE_SERVER ? login : k.login,
			answered: listed ? k.answered : [...k.answered, server],
			projects: listed ? inKnownOrder([...names, ...others]) : [...others, ...names]
		}
	});
}

export function leadKnownProjects(id: string): void {
	const k = known();
	updateUserData({ sharedProjects: { ...k, projects: k.projects.toSorted((a, b) => Number(b.id === id) - Number(a.id === id)) } });
}

export function forgetKnownProjects(server: string): void {
	const k = known();
	updateUserData({
		sharedProjects: {
			login: server === TEXPILE_SERVER ? null : k.login,
			answered: k.answered.filter((s) => s !== server),
			projects: k.projects.filter((p) => p.server !== server)
		}
	});
}
