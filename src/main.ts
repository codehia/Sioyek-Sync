import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'os';
import { join } from 'path';
import { Notice, Plugin } from 'obsidian';
import { DEFAULT_SETTINGS, SioyekSyncSettings, SioyekSettingTab } from './settings';
import fs from 'fs';

interface HighlightDetails {
	id: string,
	text: string,
	annotation: string | null,
	distanceFromTop: number
}

interface Documents {
	highlightDetails: HighlightDetails[],
	highlightDetailsString: string,
	bookPath: string,
	sioyekId: string;
}


export default class SioyekSync extends Plugin {
	settings!: SioyekSyncSettings;

	private importing = false;

	private checkPathsExist(paths: string[]): [boolean, string] {
		for (const path of paths) {
			if (!fs.existsSync(path)) {
				return [false, path];
			}
		}
		return [true, ''];

	}


	async importFromSioyek() {
		if (this.importing) return;

		this.importing = true;

		const sharedDb = this.getDbPathfromDataHome("shared");
		const localDb = this.getDbPathfromDataHome("local");

		const [pathsExist, failedPath] = this.checkPathsExist([sharedDb, localDb]);

		if (!pathsExist) {
			new Notice(`${failedPath} not found!`);
			throw new Error(`${failedPath} not found!`);
		}

		const localDbAttachQuery = [`ATTACH DATABASE '${localDb}' as local;`];
		const documentsQuery = `
			SELECT
				JSON_GROUP_ARRAY(
					JSON_OBJECT(
						'id', h.uuid,
						'text', h.desc,
						'annotation', h.text_annot,
						'distanceFromTop', h.begin_y
					)
					ORDER BY h.begin_y
				) FILTER ( WHERE h.uuid IS NOT NULL) highlightDetailsString,
				doc_hash.path as bookPath,
				books.path as sioyekId
			FROM
				highlights h
				RIGHT OUTER JOIN opened_books books ON books.path = h.document_path
				INNER JOIN local.document_hash doc_hash ON books.path = doc_hash.hash
			GROUP BY
				doc_hash.hash`;

		const documents = this.query<Documents>(sharedDb, documentsQuery, localDbAttachQuery);

		for (let document of documents) {
			document.highlightDetails = JSON.parse(document.highlightDetailsString);
		}
	}

	private getDbPathfromDataHome(dbname: string): string {
		const dataDir = `${process.env.XDG_DATA_HOME ?? join(homedir(), '.local/share')}/sioyek`;
		return `${dataDir}/${dbname}.db`;
	};




	private query<T>(file: string, sql: string, setUpQueries: string[] = []): T[] {
		const database = new DatabaseSync(file, { readOnly: true });

		if (setUpQueries) {
			for (const setup of setUpQueries) {
				try {
					database.prepare(setup).run();
					console.log('setup', setup);
				} catch (error) {
					console.log(error);
				}
			}
		}
		try {
			return database.prepare(sql).all() as T[];
		} finally {
			database.close();
		}
	}


	private async handleSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
		this.addSettingTab(new SioyekSettingTab(this.app, this));
	};
	async saveSettings() {
		await this.saveData(this.settings);
	}

	async onload() {
		await this.handleSettings();
		this.addRibbonIcon('highlighter', 'Import from Sioyek', () => {
			void this.importFromSioyek().finally(() => this.importing = false);
		});
	}
}
