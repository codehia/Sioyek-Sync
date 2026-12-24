import { spawn } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { readFile } from 'fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'os';
import { basename, extname, join } from 'path';
import { loadPdfJs, normalizePath, Notice, Plugin, stringifyYaml, TFile } from 'obsidian';
import { DEFAULT_SETTINGS, SioyekSettingTab, SioyekSyncSettings } from './settings';

const ID_KEY = 'sioyek-id';
const PDF_KEY = 'pdf';
const SECTION_START = '%% sioyek-sync start: import overwrites everything until the end marker %%';
const SECTION_END = '%% sioyek-sync end %%';

/** Sioyek stores positions as the distance from the top of the whole document. */
interface Highlight {
	id: string;
	text: string | null;
	comment: string | null;
	y: number;
}

interface Mark {
	id: string;
	symbol: string;
	y: number;
}

/** The parts of the PDF.js API used here; Obsidian exposes it untyped. */
interface PdfJs {
	getDocument(source: { data: Uint8Array }): {
		promise: Promise<{
			numPages: number;
			getPage(page: number): Promise<{
				getViewport(options: { scale: number }): { height: number };
			}>;
		}>;
		destroy(): Promise<void>;
	};
}

export default class SioyekSync extends Plugin {
	/** The current settings, loaded in {@link SioyekSync.onload}. */
	settings!: SioyekSyncSettings;
	private importing = false;

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new SioyekSettingTab(this.app, this));
		this.addRibbonIcon('highlighter', 'Import from Sioyek', () => {
			void this.importFromSioyek();
		});
		this.registerObsidianProtocolHandler('sioyek-sync', ({ id, page, y }) => {
			void this.openInSioyek(id ?? '', Number(page), Number(y));
		});
	}

	async importFromSioyek() {
		if (this.importing) return;
		this.importing = true;
		try {
			const sharedDb = this.findSharedDb();
			const highlights = this.query<Highlight>(
				sharedDb,
				'SELECT document_path AS id, desc AS text, text_annot AS comment, min(begin_y, end_y) AS y FROM highlights ORDER BY y',
			);
			const marks = this.query<Mark>(
				sharedDb,
				'SELECT document_path AS id, symbol, offset_y AS y FROM marks ORDER BY y',
			);

			// Documents that already have a note are included so that deleting
			// their last highlight in Sioyek also clears it from the note.
			const notes = this.findNotes();
			const ids = new Set([...highlights, ...marks].map((row) => row.id));
			for (const id of notes.keys()) ids.add(id);

			let updated = 0;
			const failed: string[] = [];
			for (const id of ids) {
				try {
					await this.updateNote(
						id,
						notes.get(id),
						highlights.filter((row) => row.id === id),
						marks.filter((row) => row.id === id),
					);
					updated++;
				} catch (error) {
					console.error(`Sioyek Sync: could not import ${id}`, error);
					failed.push(error instanceof Error ? error.message : String(error));
				}
			}
			new Notice([`Sioyek: ${updated} notes up to date`, ...failed].join('\n'));
		} catch (error) {
			console.error('Sioyek Sync: import failed', error);
			new Notice(`Sioyek import failed: ${String(error)}`);
		} finally {
			this.importing = false;
		}
	}

	private findDataDir(): string {
		const share = join(homedir(), '.local/share');
		const dir = [process.env.XDG_DATA_HOME || share, share]
			.map((base) => join(base, 'sioyek'))
			.find((candidate) => existsSync(join(candidate, 'local.db')));
		if (!dir) throw new Error('Sioyek database not found');
		return dir;
	}

	/** Sioyek's `shared_database_path` preference can move shared.db elsewhere. */
	private findSharedDb(): string {
		const dataDir = this.findDataDir();
		for (const dir of [join(homedir(), '.config/sioyek'), dataDir]) {
			const prefs = join(dir, 'prefs_user.config');
			if (!existsSync(prefs)) continue;
			const path = /^[ \t]*shared_database_path[ \t]+(.+?)[ \t]*$/m.exec(
				readFileSync(prefs, 'utf8'),
			)?.[1];
			if (path) return path.replace(/^~/, homedir());
		}
		return join(dataDir, 'shared.db');
	}

	private query<T>(file: string, sql: string, ...params: string[]): T[] {
		const database = new DatabaseSync(file, { readOnly: true });
		try {
			return database.prepare(sql).all(...params) as unknown[] as T[];
		} finally {
			database.close();
		}
	}

	/** Finds a PDF by its Sioyek ID, which is the MD5 of the file's contents. */
	private async findPdf(id: string): Promise<{ path: string; data: Uint8Array }> {
		const rows = this.query<{ path: string }>(
			join(this.findDataDir(), 'local.db'),
			'SELECT path FROM document_hash WHERE hash = ? ORDER BY id DESC',
			id,
		);
		for (const { path } of rows) {
			if (!existsSync(path)) continue;
			const data = await readFile(path);
			if (createHash('md5').update(data).digest('hex') === id) {
				return { path, data: new Uint8Array(data) };
			}
		}
		throw new Error(
			`PDF moved or changed, open it in Sioyek again: ${rows[0]?.path ?? id}`,
		);
	}

	/** Returns the distance from the top of the document to the top of each page. */
	private async findPageTops(data: Uint8Array): Promise<number[]> {
		const pdfjs = (await loadPdfJs()) as PdfJs;
		const task = pdfjs.getDocument({ data });
		try {
			const pdf = await task.promise;
			const tops: number[] = [];
			let top = 0;
			for (let page = 1; page <= pdf.numPages; page++) {
				tops.push(top);
				top += (await pdf.getPage(page)).getViewport({ scale: 1 }).height;
			}
			return tops;
		} finally {
			await task.destroy();
		}
	}

	private findNotes(): Map<string, TFile> {
		const notes = new Map<string, TFile>();
		for (const file of this.app.vault.getMarkdownFiles()) {
			const id: unknown =
				this.app.metadataCache.getFileCache(file)?.frontmatter?.[ID_KEY];
			if (typeof id === 'string') notes.set(id, file);
		}
		return notes;
	}

	private async updateNote(
		id: string,
		note: TFile | undefined,
		highlights: Highlight[],
		marks: Mark[],
	) {
		const { path, data } = await this.findPdf(id);
		const pdf = basename(path);
		const hasContent = highlights.length > 0 || marks.length > 0;
		const tops = hasContent ? await this.findPageTops(data) : [];
		const section = this.renderSection(id, tops, highlights, marks);

		if (!note) {
			const frontmatter = stringifyYaml({ [ID_KEY]: id, [PDF_KEY]: pdf });
			await this.app.vault.create(
				await this.newNotePath(id, pdf),
				`---\n${frontmatter}---\n\n${section}\n`,
			);
			return;
		}

		await this.app.vault.process(note, (content) => {
			// The last start marker, so a damaged older section can never make
			// this replace text the user wrote between two sections.
			const start = content.lastIndexOf(SECTION_START);
			const end = content.indexOf(SECTION_END, start);
			if (start < 0 || end < 0) return `${content.trimEnd()}\n\n${section}\n`;
			return (
				content.slice(0, start) +
				section +
				content.slice(end + SECTION_END.length)
			);
		});
		if (this.app.metadataCache.getFileCache(note)?.frontmatter?.[PDF_KEY] !== pdf) {
			await this.app.fileManager.processFrontMatter(
				note,
				(frontmatter: Record<string, unknown>) => {
					frontmatter[PDF_KEY] = pdf;
				},
			);
		}
	}

	private async newNotePath(id: string, pdf: string): Promise<string> {
		const { vault } = this.app;
		const { folder } = this.settings;
		if (!vault.getFolderByPath(folder)) await vault.createFolder(folder);

		// Obsidian forbids some of these characters, the others break links.
		const name = basename(pdf, extname(pdf)).replace(/[\\/:*?"<>|#^[\]]/g, '-');
		const path = normalizePath(`${folder}/${name}.md`);
		return vault.getAbstractFileByPath(path)
			? normalizePath(`${folder}/${name} (${id.slice(0, 6)}).md`)
			: path;
	}

	private renderSection(
		id: string,
		tops: number[],
		highlights: Highlight[],
		marks: Mark[],
	): string {
		const link = (position: number) => {
			let page = 1;
			while (page < tops.length && (tops[page] ?? 0) < position) page++;
			const y = (position - (tops[page - 1] ?? 0)).toFixed(1);
			return `[Page ${page}](obsidian://sioyek-sync?id=${id}&page=${page}&y=${y})`;
		};
		// Book text is not Markdown: `List<T>` or `#include` must show as written.
		const quote = (text: string) =>
			'> ' +
			text
				.replace(/\s+/g, ' ')
				.trim()
				.replace(/[\\`*_[\]<>#$~|]|==|%%/g, '\\$&');

		const blocks = highlights.flatMap(({ text, comment, y }) => [
			quote(text ?? ''),
			comment?.trim() ?? '',
			link(y),
		]);
		if (marks.length > 0) {
			blocks.push(
				'## Marks',
				marks.map(({ symbol, y }) => `- \`${symbol}\` ${link(y)}`).join('\n'),
			);
		}
		return [SECTION_START, ...blocks, SECTION_END].filter(Boolean).join('\n\n');
	}

	private async openInSioyek(id: string, page: number, y: number) {
		try {
			// Any web page can open an obsidian:// link, so check what it passes.
			if (!Number.isInteger(page) || page < 1 || !Number.isFinite(y)) {
				throw new Error('The link is not valid');
			}
			const { path } = await this.findPdf(id);
			const child = spawn('sioyek', [`--page=${page}`, `--yloc=${y}`, path], {
				detached: true,
				stdio: 'ignore',
			});
			child.on('error', (error) => {
				new Notice(`Could not start Sioyek: ${error.message}`);
			});
			child.unref();
		} catch (error) {
			new Notice(`Could not open Sioyek: ${String(error)}`);
		}
	}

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
