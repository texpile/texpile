<script lang="ts">
	// the repos they may write to on GitHub, organizations' included, searched as the Overleaf projects are
	import { Loader2, Search } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import { getLocale } from '$lib/paraglide/runtime';
	import type { NewCloudProject } from '../projects/newCloudProject.svelte';
	import { listRepos, REPOS_SHOWN } from '../projects/repoList';

	const props: { flow: NewCloudProject } = $props();
	const flow = $derived(props.flow);
	let query = $state('');
	const found = $derived(listRepos(flow.repos ?? [], query));
	const shown = $derived(found.slice(0, REPOS_SHOWN));
	const day = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium' });
</script>

<label class="relative mb-2 block">
	<Search class="text-muted pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
	<input
		class="input w-full pl-8 text-sm"
		placeholder={m.cloud_repos_search()}
		aria-label={m.cloud_repos_search()}
		autocomplete="off"
		spellcheck="false"
		bind:value={query}
		onkeydown={(e) => e.key === 'Enter' && query.trim() && shown[0] && !flow.busy && void flow.openRepo(shown[0])}
	/>
</label>
<div class="h-60 overflow-y-auto" data-repo-list>
	{#if !flow.repos}
		{#if flow.checking}
			<p class="text-muted reveal-late flex items-center gap-2 px-2 py-1.5 text-sm">
				<Loader2 class="size-4 shrink-0 animate-spin" /><span class="cap-center">{m.cloud_repos_loading()}</span>
			</p>
		{:else}
			<button class="btn btn-sm preset-tonal" onclick={() => void flow.check()}>{m.cloud_try_again()}</button>
		{/if}
	{:else if !shown.length}
		<p class="text-muted px-2 py-1.5 text-sm">{flow.repos.length ? m.cloud_repos_no_match() : m.cloud_no_repos()}</p>
	{:else}
		{#each shown as repo (repo.id)}
			<button
				class="hover:preset-tonal rounded-base flex w-full min-w-0 items-center gap-3 px-2 py-1.5 text-left text-sm disabled:opacity-50"
				disabled={flow.busy}
				onclick={() => void flow.openRepo(repo)}
			>
				<span class="min-w-0 flex-1 truncate">{repo.fullName}</span>
				{#if flow.openingRepo === repo.id}
					<Loader2 class="text-muted size-4 shrink-0 animate-spin" />
				{:else if repo.pushedAt}
					<span class="text-faint shrink-0 text-xs">{day.format(new Date(repo.pushedAt))}</span>
				{/if}
			</button>
		{/each}
		{#if found.length > shown.length}
			<p class="text-muted px-2 py-1.5 text-xs">{m.cloud_repos_more({ count: found.length - shown.length })}</p>
		{/if}
	{/if}
</div>
