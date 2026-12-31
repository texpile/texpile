// a shared project's versions are its commits on GitHub, asked of the room, and nothing of it is kept on this computer
import { serverStorageName } from '$lib/cloud/servers/serverNames.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { relativeTo } from '$lib/comments/store.svelte';
import { workspaceRoot } from '../workspaceStore';
import type { LocalHistoryEntry } from './localHistory.svelte';

// Version History opens on a list and its panel asks for the same one
const LIST_MS = 10_000;

let last: { file: string; at: number; list: Promise<LocalHistoryEntry[] | null> } | null = null;
const texts = new Map<string, string>();

export function inCloudProject(): boolean {
	return collabGuest.joined && collabGuest.cloud;
}

/** where its versions are kept, by name */
export function cloudHistoryPlace(): string {
	return serverStorageName(collabGuest.link.server);
}

function fileOf(path: string): string | null {
	return workspaceRoot.current ? relativeTo(workspaceRoot.current, path) : null;
}

async function ask(file: string): Promise<LocalHistoryEntry[] | null> {
	const versions = await collabGuest.versions.list(file);
	return versions?.map(({ id, at, by, title }) => ({ id, timestamp: at, cloud: { by, title } })) ?? null;
}

/** newest first; null when the room or GitHub did not answer */
export function listCloudVersions(path: string): Promise<LocalHistoryEntry[] | null> {
	const file = fileOf(path);
	if (!file) return Promise.resolve(null);
	if (last?.file !== file || Date.now() - last.at > LIST_MS) last = { file, at: Date.now(), list: ask(file) };
	return last.list;
}

export function forgetCloudVersions(): void {
	last = null;
}

export async function readCloudVersion(path: string, id: string): Promise<string | null> {
	const file = fileOf(path);
	if (!file) return null;
	const key = `${id} ${file}`;
	const text = texts.get(key) ?? (await collabGuest.versions.text(file, id));
	if (text !== null) texts.set(key, text);
	return text;
}
