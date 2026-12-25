import { App, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import SioyekSync from "./main";

export const DEFAULT_SETTINGS = { outputDir: "Sioyek" }
export interface SioyekSyncSettings { outputDir: string; }

export class SioyekSettingTab extends PluginSettingTab {
	plugin: SioyekSync;

	constructor(app: App, plugin: SioyekSync) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem<string>[] {
		return [{
			name: 'Sync Folder',
			control: {
				type: 'folder',
				key: 'outputDir',
				placeholder: 'Sioyek',
			},
		}]
	}
}
