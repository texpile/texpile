---
order: 1
description: Switch to Suggesting mode so your edits become suggestions, and how suggestions behave in LaTeX, Typst and Markdown source files.
---

# Suggesting changes

Suggesting mode works as in Google Docs: your edits become suggestions that someone accepts or rejects. Switch with the pencil button at the top of the PDF, or in the title bar while the PDF is closed. Texpile remembers the mode per project.

![The edit mode menu](../../landing/src/lib/assets/showcase/docs/review/mode-picker.png 'The button turns blue in Suggesting mode.')

The same menu has **Viewing** for reading the document. The editor is locked, and comments, the format bar, **Accept** and **Reject** are left out. Other programs can still change the files, so the [Agent tab](../ai-assistant/agent-panel.md) asks the agent to check with you first.

## Suggestions in source files

Your file already holds the suggested text, so the PDF shows every suggestion as if accepted. The old words are kept in the hidden `.texpile` folder until someone accepts or rejects them. Commit `.texpile` with the file.

In the source editor, spaces and line breaks are suggested like any other text. The visual editor suggests only paragraph breaks.

## Changes from other programs

In Suggesting mode, a change that another program makes to a file in the folder becomes your suggestion. This covers the agent in the Agent tab and any other editor. A change that leaves the file as its last commit has it, such as a pull or a discard, stays as it is. This works in your own folders. An Overleaf project takes its suggestions from Overleaf.

## Accept or reject

Accept or reject suggestions one at a time, each on its own card.

![A Delete card and a Replace card, each with Accept and Reject](../../landing/src/lib/assets/showcase/docs/review/suggestion-card-delete-replace.png)

- Suggestions cover whole words. Fixing a typo replaces the word.
- In Editing mode, typing inside a suggestion splits it around your words, and replacing all of it closes it as **Closed by an edit**.
- [Refine](../ai-assistant/refine.md) and AI assistants connected over MCP leave suggestions under their own name.
- Suggesting needs the whole folder open. It is off for a single file opened on its own.

## Changes the visual editor cannot show

A change in a formula, a table or LaTeX commands shows as a yellow paragraph with **Some changes cannot be shown here**. A change in the preamble or a `%` comment shows only in the Comments tab, as **Not in this view**. Switch to **Source** to review either.
