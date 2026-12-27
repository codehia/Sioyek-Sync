import { App } from "obsidian";
import { HighlightDetails } from "./sioyek";
import { basename } from "path";

export async function createNoteForHighlight(app: App, folderPath: string, filename: string, sioyekId: string, highlightDetails: HighlightDetails[]) {
	// TODO: if the note exists, update it instead
	const fileName = sanitizeFileName(basename(filename, '.pdf'));

	const noteFileName = `${folderPath}/${fileName}.md`;
	const file = app.vault.getFileByPath(noteFileName) ?? await app.vault.create(noteFileName, '')

	await app.fileManager.processFrontMatter(file, (frontmatter: Record<string, string>) => (frontmatter['sioyek-id'] = sioyekId));
	const fileBody = createFileBody(highlightDetails);
	await app.vault.append(file, fileBody);
}

function createFileBody(highlights: HighlightDetails[]): string {
	const bodyTexts: string[] = [];

	for (const highlight of highlights) {
		bodyTexts.push(
			`${highlight.text.trim()} ^${highlight.id.replaceAll(/[{}]/g, '').trim()}`,
		);
		bodyTexts.push('\n---');
	}

	return bodyTexts.join('\n');
}

function sanitizeFileName(fileName: string): string {
	const authorStart = fileName.lastIndexOf(' -');
	fileName =
		authorStart !== -1 ? fileName.slice(0, authorStart) : fileName;
	return fileName.replaceAll(/[:#|^%[\]]+/g, '-').trim();
}

