---
nav: MCP tools
description: Reference for every tool the Texpile MCP server offers.
order: 5
---

# MCP tools

The tools an assistant gets from the [MCP server](mcp.md). Every tool except `get_editor_state` takes an optional `root`, the project folder to act on. By default, the tool acts on the window you last focused.

| Tool                 | What it does                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_editor_state`   | Every open window: folder, main file, active file, view, tabs, unsaved changes, cursor, selection, compile mode.                                |
| `get_unsaved`        | The text of the active file and of every other file with unsaved changes.                                                                       |
| `get_diagnostics`    | Compile errors and warnings with file and line, and whether a compile is running.                                                               |
| `get_problems`       | The Problems tab: compile problems, checks, spelling, grammar, style and references, with file and line. Ignored rows are left out.             |
| `get_compile_config` | Compile command, format, engine, output folder, PDF and log paths.                                                                              |
| `open_file`          | Opens a file. With a `line`, in the source editor.                                                                                              |
| `show_diff`          | Opens a comparison tab against the last commit, in a git repository.                                                                            |
| `set_view_mode`      | `visual` or `source`. `diff` opens a comparison tab, as `show_diff` does.                                                                       |
| `synctex_to_line`    | Shows where a line appears in the PDF. For Typst, moves the live preview, which must be running.                                                |
| `set_main_file`      | Sets the main file (`.tex` or `.typ`), or clears it when `path` is left out.                                                                    |
| `compile`            | Compiles. A command compile returns at once, so poll `get_diagnostics` until it finishes. Live mode and the Typst preview rebuild on their own. |
| `set_live_preview`   | Turns live mode on or off for a LaTeX main file, and the preview for a Typst main file.                                                         |
| `set_output_paths`   | Changes the output folder, PDF path or log path. An empty string clears one.                                                                    |
| `get_annotations`    | Comments and suggestions with the line each sits on. A suggestion lists its author and its old and new words. Detached threads say so.          |
| `add_comment`        | Adds a thread on a quote that appears exactly once in the file.                                                                                 |
| `reply_to_comment`   | Replies to a thread.                                                                                                                            |
| `resolve_comment`    | Resolves a thread. `resolved: false` reopens it.                                                                                                |
| `reanchor_comment`   | Moves a thread onto new text.                                                                                                                   |
| `suggest_edit`       | Puts a change into the open file as a suggestion.                                                                                               |
| `decide_suggestion`  | Accepts or rejects a suggestion. A reject needs its file open in the editor.                                                                    |

Comment tools take `by`, the author name, default "AI assistant". `prefix`, `suffix` and `line` pick between copies of a quote.

`suggest_edit` works on the file open in the editor, with a quote that matches exactly once (markup included) and a replacement that differs from it. As a shared session guest it needs Suggesting mode, and the host records the suggestion under your name. In LaTeX it is also refused if the new text cites a key your bibliography lacks or removes a `\label`.

Every tool reply ends with the window's edit mode. In Editing a file edit applies as written. In Suggesting Texpile records every file edit as a suggestion, so an assistant edits with its own file tools. In Viewing Texpile does not block file edits, so an assistant edits a file only after you confirm.
