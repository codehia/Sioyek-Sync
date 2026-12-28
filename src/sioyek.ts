import fs from 'fs';
import { homedir } from "os";
import { join } from "path";
import { DatabaseSync } from 'node:sqlite';
import { Notice } from 'obsidian';

export interface HighlightDetails {
	id: string;
	text: string;
	annotation: string | null;
	highlightTop: number;
	highlightBottom: number;
}

export interface Documents {
	highlightDetails: HighlightDetails[];
	highlightDetailsString: string;
	bookPath: string;
	sioyekId: string;
}


const DOCUMENTS_QUERY = `
			SELECT
			JSON_GROUP_ARRAY(
					JSON_OBJECT(
						'id', trim(h.uuid, '{}'),
						'text', h.desc,
						'annotation', h.text_annot,
						'highlightTop', h.begin_y,
						'highlightBottom', h.end_y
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


export function getDocumentsFromSioyekDb() {
	const sharedDb = getDbPathfromDataHome('shared');
	const localDb = getDbPathfromDataHome('local');

	const [pathsExist, failedPath] = checkPathsExist([sharedDb, localDb,]);

	if (!pathsExist) {
		new Notice(`${failedPath} not found!`);
		throw new Error(`${failedPath} not found!`);
	}
	const localDbAttachQuery = [`ATTACH DATABASE '${localDb}' as local;`];

	const documents = query<Documents>(sharedDb, DOCUMENTS_QUERY, localDbAttachQuery,);

	for (const document of documents) {
		document.highlightDetails = JSON.parse(document.highlightDetailsString,) as HighlightDetails[];
	}
	return documents;
};

function getDbPathfromDataHome(dbname: string): string {
	const dataDir = `${process.env.XDG_DATA_HOME ?? join(homedir(), '.local/share')}/sioyek`;
	return `${dataDir}/${dbname}.db`;
}

function query<T>(file: string, sql: string, setUpQueries: string[] = [],): T[] {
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

function checkPathsExist(paths: string[]): [boolean, string] {
	for (const path of paths) {
		if (!fs.existsSync(path)) {
			return [false, path];
		}
	}
	return [true, ''];
}
