import { App, PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import SioyekSync from './main';

export const DEFAULT_SETTINGS = { outputDir: 'Sioyek' };
export interface SioyekSyncSettings {
	outputDir: string;
}

export class SioyekSettingTab extends PluginSettingTab {
	plugin: SioyekSync;

	constructor(app: App, plugin: SioyekSync) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem<string>[] {
		return [
			{
				name: 'Sync folder',
				desc: `Changing the Sync Folder, does not move the files from the old folder.
				The files need to be moved manually.
				The new folder will resync all the highlights from sioyek from the scratch.`,
				control: {
					type: 'text',
					key: 'outputDir',
					placeholder: 'Sioyek',
				},
			},
		];
	}
}
