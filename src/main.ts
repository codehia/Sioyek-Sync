import { Editor, MarkdownView, MarkdownFileInfo, Modal, Notice, Plugin, } from 'obsidian';
import { DEFAULT_SETTINGS, SioyekSyncSettings, SampleSettingTab, } from './settings';

export default class SioyekSync extends Plugin {
	/** The current settings, loaded in {@link SioyekSync.onload}. */
	settings!: SioyekSyncSettings;
	async findDataDir() {
		return `${process.env.XDG_DATA_HOME}/sioyek`;
	};

	async importFromSioyek() {
		const dataDir = await this.findDataDir();
		const sharedDb = `${dataDir}/shared.db`;
		const { DatabaseSync } = require('node:sqlite');
		const database = new DatabaseSync(sharedDb);
		const query = database.prepare('SELECT desc FROM highlights;');
		new Notice(JSON.stringify(query.all()));

		// Check if sioyek is installed
		// Find and store the data dir for sioyek
		// Check if the data dir stored matches the new one or not

	};

	async onload() {
		await this.loadSettings();
		this.addRibbonIcon('highlighter', 'Import from Sioyek', () => {
			this.importFromSioyek();
		});

		// This adds a status bar item to the bottom of the app. Does not work on mobile apps.
		const statusBarItemEl = this.addStatusBarItem();
		statusBarItemEl.setText('Status bar text');

		// This adds a simple command that can be triggered anywhere
		this.addCommand({
			id: 'open-modal-simple',
			name: 'Open modal (simple)',
			callback: () => {
				new SampleModal(this.app).open();
			},
		});
		// This adds an editor command that can perform some operation on the current editor instance
		this.addCommand({
			id: 'replace-selected',
			name: 'Replace selected content',
			editorCallback: (
				editor: Editor,
				_ctx: MarkdownView | MarkdownFileInfo,
			) => {
				editor.replaceSelection('Sample editor command');
			},
		});
		// This adds a complex command that can check whether the current state of the app allows execution of the command
		this.addCommand({
			id: 'open-modal-complex',
			name: 'Open modal (complex)',
			checkCallback: (checking: boolean) => {
				// Conditions to check
				const markdownView =
					this.app.workspace.getActiveViewOfType(MarkdownView);
				if (markdownView) {
					// If checking is true, we're simply "checking" if the command can be run.
					// If checking is false, then we want to actually perform the operation.
					if (!checking) {
						new SampleModal(this.app).open();
					}

					// This command will only show up in Command Palette when the check function returns true
					return true;
				}
				return false;
			},
		});

		// This adds a settings tab so the user can configure various aspects of the plugin
		this.addSettingTab(new SampleSettingTab(this.app, this));

		// If the plugin hooks up any global DOM events (on parts of the app that doesn't belong to this plugin)
		// Using this function will automatically remove the event listener when this plugin is disabled.
		this.registerDomEvent(activeDocument, 'click', (_evt: MouseEvent) => {
			new Notice('Click');
		});

		// When registering intervals, this function will automatically clear the interval when the plugin is disabled.
		this.registerInterval(
			window.setInterval(() => console.log('setInterval'), 5 * 60 * 1000),
		);
	}

	/**
	 * Called when the plugin is disabled. Anything registered with the
	 * `register*` helpers is cleaned up automatically.
	 */
	onunload() { }

	/**
	 * Loads the saved settings, filling in a default for every value that
	 * has not been saved yet.
	 */
	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<SioyekSyncSettings>,
		);
	}

	/** Saves the current settings to the plugin's `data.json`. */
	async saveSettings() {
		await this.saveData(this.settings);
	}
}

/** A modal that shows a short message, opened by the sample commands. */
class SampleModal extends Modal {
	onOpen() { const { contentEl } = this; contentEl.setText('Woah!'); }
	onClose() { const { contentEl } = this; contentEl.empty(); }
}
