# Sioyek Sync

Import your PDF highlights from [Sioyek](https://sioyek.info) into your [Obsidian](https://obsidian.md) vault.

## Features

- **One note per book**: All highlights from a pdf document lives in a single note.
- **Clean text**: The highlights are read from the PDF itself, so paragraphs, headings and lists stay separate.
- **Long highlights**: The highlights that run over several pages are imported in full.
- **Linkable highlights**: Every highlight has its own block ID, so you can link to it from any note.
- **Works offline**: No account needed.

## Installation

1. In Obsidian, open **Settings → Community plugins** -> **Browse** -> Search for `Sioyek Sync` -> **Install** -> **Enable**.

Requires Obsidian 1.13.1 or later on Linux.

## Usage

1. Highlight text in Sioyek.
2. In Obsidian, select the **Import from Sioyek** icon  ( <img src="https://api.iconify.design/lucide/highlighter.svg?color=%23888888" width="16" alt="highlighter icon"> )  in the ribbon.
3. Open the `Sioyek` folder (or the folder name specified in the settings) in your vault to find your notes.

Keep your PDFs where they were when you opened them in Sioyek, so the plugin can find them.

## Settings

- **Sync folder**: the folder for your notes. The default is `Sioyek`. Changing it doesn't move existing notes, but any future syncs re-creates the old files if they don't exist in the new folder already.

## Known limitations

- Page headers and footers are included when a highlight runs over several pages.
- Code blocks lose their indentation.
- Changes in Obsidian are not sent back to Sioyek.
- Highlights deleted in Sioyek stay in your notes.
- Renaming a note makes the next import cretae a new one.

## Privacy

The plugin makes no network requests. It reads these files outside your vault and never changes them:

- **Sioyek's databases** (`shared.db` and `local.db` in `~/.local/share/sioyek` or `$XDG_DATA_HOME/sioyek`), to find your highlights and PDFs.
- **Your highlighted PDFs**, to get the text of the highlights.

## License

[MIT](LICENSE)
