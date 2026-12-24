import { App, PluginSettingTab, Setting } from 'obsidian';
import SioyekSync from './main';

/** The settings this plugin saves. */
export interface SioyekSyncSettings {
	/** The vault folder where new notes are created. */
	folder: string;
}

/** The value of each setting until the user changes it. */
export const DEFAULT_SETTINGS: SioyekSyncSettings = {
	folder: 'Sioyek',
};

/** The plugin's tab in the Obsidian settings window. */
export class SioyekSettingTab extends PluginSettingTab {
	plugin: SioyekSync;

	constructor(app: App, plugin: SioyekSync) {
		super(app, plugin);
		this.plugin = plugin;
	}

	/** Builds the tab's content each time the user opens it. */
	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		// The default and the saved folder may not exist in the vault yet.
		const folders = new Set([
			DEFAULT_SETTINGS.folder,
			this.plugin.settings.folder,
			...this.app.vault.getAllFolders(true).map((folder) => folder.path),
		]);

		new Setting(containerEl)
			.setName('Note folder')
			.setDesc('New notes are created here. Existing notes stay where they are.')
			.addDropdown((dropdown) => {
				for (const folder of [...folders].sort()) {
					dropdown.addOption(folder, folder);
				}
				dropdown
					.setValue(this.plugin.settings.folder)
					.onChange(async (value) => {
						this.plugin.settings.folder = value;
						await this.plugin.saveSettings();
					});
			});
	}
}
