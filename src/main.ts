import { Notice, Plugin } from 'obsidian';
import { DEFAULT_SETTINGS, SioyekSyncSettings, SioyekSettingTab } from './settings';
import { getDocumentsFromSioyekDb } from './sioyek';
import { parsePdfJs } from './pdf';
import { createNoteForHighlight } from './notes';

export default class SioyekSync extends Plugin {
	settings!: SioyekSyncSettings;
	private importing = false;

	async importFromSioyek() {
		if (this.importing) {
			return;
		}
		this.importing = true;
		this.settings.outputDir ||= DEFAULT_SETTINGS.outputDir;
		const folderPath = this.app.vault.getFolderByPath(this.settings.outputDir) ?? (await this.app.vault.createFolder(this.settings.outputDir));
		const documents = getDocumentsFromSioyekDb();

		for (const document of documents) {
			if (!document.highlightDetails.length) {
				continue;
			}
			try {
				document.highlightDetails = await parsePdfJs(document.bookPath, document.highlightDetails);
				await createNoteForHighlight(this.app, folderPath.path, document.bookPath, document.sioyekId, document.highlightDetails);
			} catch (error) {
				console.error(error);
				new Notice(`Could not import ${document.bookPath}`);
			}
		}
	}

	private async handleSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<SioyekSyncSettings>);
		this.addSettingTab(new SioyekSettingTab(this.app, this));
	}

	async onload() {
		await this.handleSettings();
		this.addRibbonIcon('highlighter', 'Import from Sioyek', () => {
			void this.importFromSioyek().finally(
				() => (this.importing = false),
			);
		});
	}
}
