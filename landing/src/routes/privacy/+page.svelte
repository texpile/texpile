<script lang="ts">
	import { localizeHref } from '$lib/paraglide/runtime';

	// English only, like the docs: every locale serves this text and points its canonical here
	const url = 'https://texpile.com/privacy';
	const title = 'Privacy - Texpile';
	const description = 'What Texpile and texpile.com send, where it goes, and how to turn it off.';
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />

	<meta property="og:url" content={url} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />

	<meta property="twitter:url" content={url} />
	<meta property="twitter:title" content={title} />
	<meta property="twitter:description" content={description} />

	<link rel="canonical" href={url} />
</svelte:head>

<section class="flex-1 bg-white py-14 md:py-16">
	<article lang="en" class="doc prose container mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
		<h1>Privacy</h1>
		<p>
			Texpile keeps your documents on your computer and has no access to them. The exception is shared projects, where Texpile's server
			keeps a working copy of the text. Texpile shows no ads and sells no data.
		</p>
		<p>Questions? Write to <a href="mailto:support@texpile.com">support@texpile.com</a>.</p>
		<p><em>Last updated: December 31, 2026</em></p>
		<p>
			All Texpile websites and servers, including texpile.com, dl.texpile.com and updates.texpile.com, are hosted on Cloudflare. Cloudflare
			processes your IP address to deliver requests and protect against attacks. See
			<a href="https://www.cloudflare.com/privacypolicy/">Cloudflare's privacy policy</a>.
		</p>
		<p>
			texpile.com counts visits and downloads with <a href="https://plausible.io/data-policy">Plausible</a>, which sets no cookies.
			Cloudflare also measures page speed. The site sets two cookies: one keeps your language and one is Cloudflare's bot check.
			The browser version of Texpile at join.texpile.com also counts visits with Plausible. Plausible never receives the code in a shared
			link.
		</p>

		<h2>Texpile Desktop App</h2>
		<p>The app works offline and needs no account. Its only analytics is a count of update checks.</p>
		<p>
			<strong>Update check.</strong> On launch, Texpile asks updates.texpile.com for a newer version. Texpile counts active installs from
			these checks by version, operating system and country. To stop the check, turn off
			<code class="whitespace-normal">Preferences › Startup › Check for updates on launch</code>.
		</p>
		<p>
			<strong>AI features.</strong> Your text goes from your computer to the provider of the agent you choose, such as Claude Code or Codex, under
			that provider's privacy terms.
		</p>
		<p>
			<strong>Other services.</strong> Git, Overleaf, citation search, Typst templates and Typst packages connect your computer directly to
			the service you use.
		</p>
		<p>
			<a href={localizeHref('/docs/reference/privacy')}>Privacy in the docs</a> lists the app's connections and how to turn them off.
		</p>

		<h2>Shared sessions</h2>
		<p>
			Shared sessions are end-to-end encrypted. Texpile's relay server passes the messages on and cannot read them. It can see connection
			details such as network addresses.
		</p>

		<h2>Shared projects</h2>
		<p>
			A shared project lives in a GitHub repository, on your account or an organization's. Texpile's server keeps a working copy so people
			can edit it together. The copy is not end-to-end encrypted. The server reads it only to sync the project and save it to GitHub. The
			server does not log the text of your documents.
		</p>
		<table>
			<thead>
				<tr><th>What the server keeps</th><th>Until</th></tr>
			</thead>
			<tbody>
				<tr><td>Your GitHub username, account number and sign-in dates</td><td>You ask for deletion</td></tr>
				<tr><td>The project's text, comments, file list and share links</td><td>You click <strong>Stop Sharing</strong></td></tr>
				<tr><td>Server error logs</td><td>7 days</td></tr>
			</tbody>
		</table>
		<p>
			The server saves only to the repositories you allow on GitHub. The app sends your GitHub sign-in to the server to check who you are.
			The server does not store it.
		</p>
		<p>
			Texpile counts how many projects and links are used each day, week and month. It also counts the most people in a project at once,
			and whether links can edit or view and open in the app or a browser. The counts hold no names, links or network addresses.
		</p>
		<p>A shared project can also be kept on a self-hosted server. Whoever runs that server can read it.</p>
		<p>Anyone with a link can open the project. A <strong>Can edit</strong> link also shows earlier versions of its files.</p>

		<h2>Deleting your data</h2>
		<p>
			<strong>Stop Sharing</strong> deletes the project from Texpile's server. The repository stays on GitHub. Uninstalling the Texpile app
			on GitHub only pauses the project, so click <strong>Stop Sharing</strong> as well.
		</p>
		<p>
			To delete your GitHub username and account number, write to <a href="mailto:support@texpile.com">support@texpile.com</a>. Texpile's
			servers run on Cloudflare, where deleted data can remain in backups for up to 30 days.
		</p>

		<h2>Your rights</h2>
		<p>
			Write to <a href="mailto:support@texpile.com">support@texpile.com</a> to get a copy of your data, correct it or delete it. Texpile uses
			shared project data to provide the service, and usage counts out of a legitimate interest in knowing how many people use the app. In the
			European Union and the United Kingdom, you can also complain to your data protection authority.
		</p>
	</article>
</section>
