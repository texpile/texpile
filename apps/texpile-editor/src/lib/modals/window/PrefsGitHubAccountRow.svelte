<script lang="ts">
	import { onMount } from 'svelte';
	import GitHubMark from '$lib/components/GitHubMark.svelte';
	import { m } from '$lib/paraglide/messages';
	import { githubStatus, signInToGithub, signOutOfGithub } from '$lib/workspace/scm/remote/githubSignIn.svelte';
	import PrefsRow from './rows/PrefsRow.svelte';

	const login = $derived(githubStatus.current.login);

	onMount(() => void githubStatus.refresh());
</script>

<PrefsRow id="github-account">
	<div class="flex items-center gap-3">
		{#if login}
			<span class="max-w-48 truncate text-sm">{login}</span>
			<button class="btn btn-sm preset-tonal" onclick={() => void signOutOfGithub()}>{m.github_sign_out()}</button>
		{:else}
			<button class="btn btn-sm preset-tonal" onclick={() => void signInToGithub()}>
				<GitHubMark /><span class="cap-center">{m.github_signin_browser()}</span>
			</button>
		{/if}
	</div>
</PrefsRow>
