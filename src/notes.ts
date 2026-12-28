import { App, TFile } from "obsidian";
import { HighlightDetails } from "./sioyek";
import { basename } from "path";


export async function createNoteForHighlight(app: App, folderPath: string, filename: string, sioyekId: string, highlightDetails: HighlightDetails[]) {
	const fileName = sanitizeFileName(basename(filename, '.pdf'));
	const noteFileName = `${folderPath}/${fileName}.md`;
	const file = app.vault.getFileByPath(noteFileName) ?? await app.vault.create(noteFileName, '')
	await app.fileManager.processFrontMatter(file, (frontmatter: Record<string, string>) => (frontmatter['sioyek-id'] = sioyekId));

	highlightDetails = filterExistingHighlights(app, file, highlightDetails);
	const fileBody = createFileBody(highlightDetails);
	await app.vault.append(file, fileBody);
}

function createFileBody(highlights: HighlightDetails[]): string {
	const bodyTexts: string[] = [];

	for (const highlight of highlights) {
		bodyTexts.push(`${highlight.text.trim()} ^${highlight.id.trim()}`);
		bodyTexts.push('\n---\n');
	}
	return bodyTexts.join('\n');
}

function sanitizeFileName(fileName: string): string {
	const authorStart = fileName.lastIndexOf(' -');
	fileName =
		authorStart !== -1 ? fileName.slice(0, authorStart) : fileName;
	return fileName.replaceAll(/[:#|^%[\]]+/g, '-').trim();
}


function filterExistingHighlights(app: App, file: TFile, highlightDetails: HighlightDetails[]): HighlightDetails[] {
	const blocks = app.metadataCache.getFileCache(file)?.blocks;
	return blocks ? highlightDetails.filter(highlight => !(highlight.id in blocks)) : highlightDetails;
}
