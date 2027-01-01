---
nav: Shared projects
description: Keep a project in a GitHub repository or on a self-hosted server, open it with other people at any time, and what the server can read.
order: 1
---

# Shared projects (experimental)

A shared project is kept in a GitHub repository, on your account or an organization's. People with a link can open it at any time, in Texpile or in a browser, even when your computer is off.

Shared projects are free during the beta. We might charge a fee after the beta to help us cover operating costs. Your files stay in your GitHub repository either way.

## How it works

Texpile's server keeps a working copy of the project's text and comments and passes edits between the people in it. It saves both to the GitHub repository two minutes after the last edit, every ten minutes during steady typing, and when the last person leaves. Changes pushed to the repository appear in the project.

Texpile's server uses GitHub for storage. Google Drive may be added later.

Everyone compiles their own PDF. The desktop app compiles with the programs on your computer. In a browser, **Compile** runs the engine that the project's compile command names, or LuaLaTeX when there is no command. The arrow beside it changes the engine to LuaLaTeX, pdfLaTeX or XeLaTeX in this browser. The first compile that needs another LaTeX package downloads it. The compile command is stored in `.texpile/config.json` in the repository. The desktop app asks before it uses a project's command. The preview of a Typst file follows your typing. Papers that need biber, or a font from your computer compile in the desktop app.

## GitHub access

Shared projects use the same GitHub sign-in as Source Control. **New Shared Project**, under **Shared projects** on the start screen, lists every repository you can write to. The first time you open one, GitHub asks you to allow Texpile to use it. Texpile's server saves with this permission while your computer is off.

**Manage Repos** in `Preferences › Collaboration` opens the GitHub page where you add or remove repositories. Removing a repository there pauses its shared project.

An organization might have two approvals for its owner to give: one for the sign-in, so that its repositories are listed, and one for the repository. **Allow it on GitHub** under the list asks for the first. Everyone who can write to an organization's repository opens the same shared project and can share or stop it. Someone who leaves the organization keeps access until a teammate clicks **Stop Sharing**.

**Sign Out** in `Preferences › Version Control` or `Preferences › Collaboration` signs out of GitHub for Source Control and shared projects. Your shared projects stay online.

## Encryption

Shared projects are not end-to-end encrypted. Texpile's server has to read the text because it saves the project to GitHub while your computer is off. The connection to the server is encrypted, and the server does not log the text of your documents.

A [shared session](README.md) is end-to-end encrypted. Use one when only the people in it may read the text.

**Stop Sharing** deletes the working copy from Texpile's server. The repository stays on GitHub. [Privacy](https://texpile.com/privacy) lists what the server keeps and for how long.

## Limits

- Up to 8 people can have a project open at the same time.
- A project holds up to 12 MB of text. Images and other files can be up to 100 MB each.
- You can have up to 20 shared projects, with up to 50 links each.
- **Upload a Folder** leaves out compile output and the files in `.gitignore`.
- A deleted file comes back from the repository's history on GitHub. **Restore Deleted File** works in local folders.
- Version History needs a **Can edit** link.

## Self-hosted servers

A shared project can also be kept on a server that you, your group or your university runs. Whoever runs the server chooses where the files are stored and can read them. These projects open in the desktop app only.

The server and its setup guide are in [texpile/texpile-selfhost](https://github.com/texpile/texpile-selfhost) on GitHub.

Add a server under **Servers** in `Preferences › Collaboration` with the address and key from the person who runs it. You can use several servers at once.

## Turn it on or off

**Show shared projects** in `Preferences › Collaboration` shows or hides **Shared projects** on the start screen. It is on by default.
