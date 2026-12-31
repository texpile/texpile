<script lang="ts">
	// Texpile's own server, which keeps projects on the reader's GitHub
	import { Loader2 } from '@lucide/svelte';
	import { cloudAccount } from '$lib/cloud/cloudAccount.svelte';
	import { cloudMe } from '$lib/cloud/cloudApi';
	import { cloudErrorText } from '$lib/cloud/cloudErrorText';
	import { connectGithub } from '$lib/cloud/connectGithub';
	import ConnectGitHubButton from '$lib/cloud/ui/ConnectGitHubButton.svelte';
	import GitHubMark from '$lib/components/GitHubMark.svelte';
	import { toaster } from '$lib/modals/toaster-svelte';
	import { signOutOfGithub } from '$lib/workspace/scm/remote/githubSignIn.svelte';
	import { m } from '$lib/paraglide/messages';
	import ServerRow from './ServerRow.svelte';

	let asking = $state(false);

	async function manageRepos() {
		asking = true;
		try {
			window.open((await cloudMe()).manageUrl, '_blank', 'noopener,noreferrer');
		} catch (e) {
			toaster.error({ title: cloudErrorText(e) });
		} finally {
			asking = false;
		}
	}
</script>

<ServerRow icon={GitHubMark} name="Texpile" detail={cloudAccount.login ? `GitHub - ${cloudAccount.login}` : 'GitHub'}>
	{#if cloudAccount.login}
		<button class="btn btn-sm preset-tonal shrink-0" disabled={asking} onclick={() => void manageRepos()}>
			{#if asking}<Loader2 class="size-4 animate-spin" />{/if}<span class="cap-center">{m.cloud_manage_repos()}</span>
		</button>
		<button class="btn btn-sm preset-tonal shrink-0" onclick={() => void signOutOfGithub()}
			><span class="cap-center">{m.github_sign_out()}</span></button
		>
	{:else}
		<ConnectGitHubButton class="btn-sm" onclick={() => void connectGithub()} />
	{/if}
</ServerRow>
