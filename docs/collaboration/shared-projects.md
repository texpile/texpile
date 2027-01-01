---
nav: Shared projects
description: Work on a project together from one link, like Overleaf or Google Docs, with the files kept in a GitHub repository.
order: 1
---

# Shared projects (experimental)

A shared project is a way for people to collaborate permanently with a given link, like Overleaf, Google Docs, and other real-time online editors. The link works in Texpile or in a browser, even when your computer is off. The files are kept in your GitHub repository.

Shared projects are free during the beta. We might charge a fee after the beta to help us cover operating costs.

## Share a project

1. On the start screen, click **New Shared Project** and sign in to GitHub.
2. Pick a repository, or click **Upload a Folder** to make a private repository from a folder on your computer.
3. When the project opens, choose `File › Share` and add a link for each person or group. A link can be **Can edit** or **Can view**.

Only you need a GitHub account. The people you share with open the link and start working.

Everyone compiles their own PDF, and a browser can do it too. A paper that uses biber or a font from your computer needs the desktop app.

## GitHub

Texpile commits everyone's edits to the repository about two minutes after the last one. If you push to the repository yourself, your changes show up in the project.

You can also share an organization's repository, though an owner might have to approve Texpile first. Everyone who can write to that repository can open the project and manage its links. If someone leaves the organization, they can still get in until you stop sharing the project.

## Who can read it

Shared projects are not end-to-end encrypted. Texpile's server keeps a copy of the text and has to read it to save to GitHub while your computer is off. If that is a problem for your paper, use a [shared session](README.md), which is end-to-end encrypted.

**Stop Sharing** turns off every link and deletes the copy on Texpile's server. Your repository stays on GitHub. See [Privacy](https://texpile.com/privacy) for what else the server keeps.

## Limits

Up to 8 people can be in a project at once. A project holds 12 MB of text, and each image or other file can be up to 100 MB. You can have 20 shared projects.

## Your own server

You can host shared projects on your own computer or server with [texpile-selfhost](https://github.com/texpile/texpile-selfhost). Whoever runs the server can read every project on it.

If someone gave you an address and a key, add them under **Servers** in `Preferences › Collaboration`. These projects open in the desktop app only.

## Turn it on or off

**Show shared projects** in `Preferences › Collaboration` shows or hides them on the start screen. It is on by default.
