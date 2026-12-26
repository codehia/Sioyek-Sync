import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'os';
import { basename, join } from 'path';
import { Notice, Plugin } from 'obsidian';
import { DEFAULT_SETTINGS, SioyekSyncSettings, SioyekSettingTab } from './settings';
import fs from 'fs';

interface HighlightDetails {
	id: string;
	text: string;
	annotation: string | null;
	distanceFromTop: number;
}

interface Documents {
	highlightDetails: HighlightDetails[];
	highlightDetailsString: string;
	bookPath: string;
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
		if (this.importing) {
			return;
		}

		this.importing = true;
		this.settings.outputDir ||= DEFAULT_SETTINGS.outputDir;
		const folderPath =
			this.app.vault.getFolderByPath(this.settings.outputDir) ??
			(await this.app.vault.createFolder(this.settings.outputDir));

		const sharedDb = this.getDbPathfromDataHome('shared');
		const localDb = this.getDbPathfromDataHome('local');

		const [pathsExist, failedPath] = this.checkPathsExist([
			sharedDb,
			localDb,
		]);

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

		const documents = this.query<Documents>(
			sharedDb,
			documentsQuery,
			localDbAttachQuery,
		);
		for (const document of documents) {
			document.highlightDetails = JSON.parse(document.highlightDetailsString,) as HighlightDetails[];
		}

		for (const document of documents) {
			// TODO: if the note exists, update it instead

			if (!document.highlightDetails.length) {
				continue;
			}
			let fileName = basename(document.bookPath, '.pdf');
			fileName = this.sanitizeFileName(fileName);
			const file = await this.app.vault.create(`${folderPath.path}/${fileName}.md`, '',);
			await this.app.fileManager.processFrontMatter(file, (frontmatter: Record<string, string>) => (frontmatter['sioyek-id'] = document.sioyekId));
			const fileBody = this.createFileBody(document.highlightDetails);
			await this.app.vault.append(file, fileBody);
		}
	}

	private createFileBody(highlights: HighlightDetails[]): string {
		const bodyTexts: string[] = [];

		for (const highlight of highlights) {
			bodyTexts.push(
				`${highlight.text.trim()} ^${highlight.id.replaceAll(/[{}]/g, '').trim()}`,
			);
			bodyTexts.push('\n---');
		}

		return bodyTexts.join('\n');
	}

	private sanitizeFileName(fileName: string): string {
		const authorStart = fileName.lastIndexOf(' -');
		fileName =
			authorStart !== -1 ? fileName.slice(0, authorStart) : fileName;
		return fileName.replaceAll(/[:#|^%[\]]+/g, '-').trim();
	}

	private getDbPathfromDataHome(dbname: string): string {
		const dataDir = `${process.env.XDG_DATA_HOME ?? join(homedir(), '.local/share')}/sioyek`;
		return `${dataDir}/${dbname}.db`;
	}

	private query<T>(
		file: string,
		sql: string,
		setUpQueries: string[] = [],
	): T[] {
		const database = new DatabaseSync(file, { readOnly: true });
		if (setUpQueries) {
			for (const setup of setUpQueries) {
				database.prepare(setup).run();
			}
		}
		try {
			return database.prepare(sql).all() as T[];
		} finally {
			database.close();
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
