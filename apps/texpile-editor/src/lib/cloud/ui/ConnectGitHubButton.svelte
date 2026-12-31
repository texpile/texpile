<script lang="ts">
	import { onMount } from 'svelte';
	import { Loader2 } from '@lucide/svelte';
	import GitHubMark from '$lib/components/GitHubMark.svelte';
	import { m } from '$lib/paraglide/messages';
	import { githubStatus } from '$lib/workspace/scm/remote/githubSignIn.svelte';
	import { cloudAccount } from '../cloudAccount.svelte';

	type Props = { onclick: () => void; class?: string };
	const props: Props = $props();
	const login = $derived(githubStatus.current.login);

	onMount(() => void githubStatus.refresh());
</script>

<button class="btn preset-filled-primary-500 {props.class ?? ''}" disabled={cloudAccount.connecting} onclick={props.onclick}>
	{#if cloudAccount.connecting}<Loader2 class="size-4 animate-spin" />{:else}<GitHubMark />{/if}
	<span class="cap-center">{login ? m.cloud_continue_as({ login }) : m.github_signin_browser()}</span>
</button>
