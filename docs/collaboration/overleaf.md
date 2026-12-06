---
description: Open an Overleaf project in Texpile as a folder that stays in sync with Overleaf.
blurb: Edit an Overleaf project as a local folder while others edit it in Overleaf.
icon: cloud
order: 32
section: Review and collaboration
---

# Overleaf projects

Open an Overleaf project in Texpile and edit it with people who stay in Overleaf's web editor. Texpile keeps a copy of the project in a folder on your computer. Your edits reach Overleaf as you type, and theirs reach the folder.

> [!REQUIRES] an internet connection and an Overleaf account

## Open a project

On the start screen, click **Open Overleaf Project**. Texpile lists your projects, newest first, with their owner and the date of the last change. Search by name or owner, then click a project to open it. Archived and trashed projects stay hidden.

The button has a switch, **Overleaf projects**, in `Preferences › Integrations`. It is on by default. **Turn Off Overleaf** in the sign-in dialog turns it off too.

Texpile is an unofficial Overleaf client. A change on Overleaf can break it at any time.

Texpile downloads the project's text files into a new folder on your computer and opens it. Images and other files follow in the background and appear in the folder as they arrive. The folder is temporary and does not appear in Recent. Find in files, Format Document, the terminal, the Agent tab and Local History work in it like in any other folder. Source Control is left out.

## Sign in

The first time, Texpile opens Overleaf's own sign-in page in a window. Sign in there and the window closes. Texpile never sees your password. **Sign Out** in the project list removes the account from Texpile.

| Field    | Description                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------- |
| `Server` | The Overleaf address. The default is `https://www.overleaf.com`. Enter your own server to use it. |

Click **Server** in the sign-in dialog to change the address. Texpile remembers the last one. A folder from another server shows **Sign in to <server>** in the title bar. Click it to sign in to that server.

## What syncs

While the project is open, edits sync both ways.

- Text files. Typing in Texpile or saving from another program reaches Overleaf, and edits made in Overleaf reach the editor and the file on disk. Cursors of the people in the project show in both places.
- Files and folders. Create, rename, move and delete in the file tree or in your file manager. Added images and other files upload to Overleaf.
- Comments. Overleaf's comments show beside the text they are on. Replies, edits, resolve and delete reach Overleaf, and the same actions in Overleaf reach Texpile.
- Tracked changes. They show as suggestions. Accepting or rejecting a suggestion in Texpile accepts or rejects the change in Overleaf.
- Suggesting mode. When you type in suggesting mode, or when track changes is on for you in Overleaf, your edits arrive in Overleaf as tracked changes. A project shared with you for review works the same way.
- The main file. **Set as main file** sets Overleaf's main document. A change of main document in Overleaf sets the folder's main file.

## What stays local

- The folders `.texpile` and `.git`, and every file whose name starts with a dot.
- Build output such as `.aux` files and a PDF beside a `.tex` file of the same name. A file Overleaf already has still syncs.
- Emoji. Overleaf removes emoji from the text it stores.

## Deleting files

Deleting one file outside Texpile removes it from Overleaf. Deleting several files at once from outside Texpile asks first. **Delete on Overleaf** removes them from the project. **Keep on Overleaf** brings them back into the folder.

## Close a project

Closing the folder deletes it. **File › Close Workspace**, opening another folder, closing the window and quitting all close it. Opening the project again downloads it fresh. A folder left by a crash is deleted the next time Texpile starts.

If Texpile cannot reach Overleaf, the folder is read only. The title bar shows **Offline. Editing resumes when Overleaf reconnects.** Edits sent before the connection dropped go out when it returns. Changes that other programs make to files in the folder meanwhile are merged then too. When both sides changed the same text, Overleaf keeps its version and Texpile saves yours beside it as `<name> (offline copy)`.

Closing while Overleaf has not confirmed every edit shows **Some edits have not reached Overleaf yet.** **Wait** keeps the folder open. **Close anyway** deletes the folder with those edits.

## Compile

Compile runs on Overleaf. The PDF and the log appear in the preview and in the Problems tab like those of a local compile, and SyncTeX moves between the text and the PDF.

## Projects shared as read only

A project shared with you as read only opens read only. The editor and the file tree stay locked, and the title bar shows **Read only**.
