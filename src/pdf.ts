import { FileSystemAdapter, loadPdfJs } from "obsidian";
import type * as PdfJs from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { HighlightDetails } from "./sioyek";

interface TextRange {
	distanceToStart: number;
	distanceToEnd: number;
	lineGap: number;
}

const PARAGRAPH_GAP_RATIO = 1.2
async function predictLineGap(pdfDocument: PdfJs.PDFDocumentProxy): Promise<number> {
	const gapCounts = new Map<number, number>();

	for (let i = 1; i <= pdfDocument.numPages; i++) {
		const currentPage = await pdfDocument.getPage(i);
		const currentPageHeight = currentPage.getViewport({ scale: 1 }).height;
		let previousPosition = null;

		for (const text of (await currentPage.getTextContent()).items as TextItem[]) {
			const distanceFromPageBottom = text.transform.at(-1) as number;
			const distanceFromPageTop = currentPageHeight - distanceFromPageBottom;
			if (previousPosition) {
				const gap = Math.round(distanceFromPageTop - previousPosition)
				if (gap > 0) {
					gapCounts.set(gap, (gapCounts.get(gap) ?? 0) + 1);
				}
			};
			previousPosition = distanceFromPageTop;
		}
	}

	let lineGap = 0;
	let maxGapCount = 0;
	for (const [key, value] of gapCounts) {
		if (value > maxGapCount) {
			lineGap = key;
			maxGapCount = value;
		}
	}
	return lineGap;
}

export async function parsePdfJs(documentPath: string, highlightDetails: HighlightDetails[]) {
	const pdfjs = (await loadPdfJs()) as typeof PdfJs;
	const pdfBytes = new Uint8Array(await FileSystemAdapter.readLocalFile(documentPath));
	const pdfDocument = await pdfjs.getDocument({ data: pdfBytes }).promise;

	const lineGap = await predictLineGap(pdfDocument);
	// Highlights are sorted by where they start, so pages before this one are never needed again
	let firstPage = 1;
	let distanceToFirstPage = 0;

	for (const highlight of highlightDetails) {
		// Distance to the start and the end of the highlight text from the top for the entire pdf
		let distanceToStart = highlight.highlightTop - distanceToFirstPage;
		let distanceToEnd = highlight.highlightBottom - distanceToFirstPage;

		const highlightTexts: string[] = [];

		for (let i = firstPage; i <= pdfDocument.numPages; i++) {
			const currentPage = await pdfDocument.getPage(i);
			const currentPageHeight = currentPage.getViewport({ scale: 1 }).height;
			if (distanceToStart <= currentPageHeight) {
				highlightTexts.push(await getTextInRange(currentPage, { distanceToStart, distanceToEnd, lineGap }))
			}
			if (distanceToEnd <= currentPageHeight) {
				break;
			}
			if (distanceToStart > currentPageHeight) {
				firstPage = i + 1;
				distanceToFirstPage += currentPageHeight;
			}
			distanceToStart -= currentPageHeight;
			distanceToEnd -= currentPageHeight;
		}
		highlight.text = highlightTexts.join('\n');
	}
	return highlightDetails;
}

async function getTextInRange(page: PdfJs.PDFPageProxy, range: TextRange): Promise<string> {
	const { distanceToStart, distanceToEnd, lineGap } = range;
	const currentPageHeight = page.getViewport({ scale: 1 }).height;
	let previousDistanceFromPageTop = 0;
	const highlightTexts: string[] = [];

	for (const text of (await page.getTextContent()).items as TextItem[]) {
		const distanceFromPageTop = currentPageHeight - text.transform.at(-1);
		if (previousDistanceFromPageTop && ((distanceFromPageTop - previousDistanceFromPageTop) > lineGap * PARAGRAPH_GAP_RATIO)) {
			highlightTexts.push('\n');
		}
		previousDistanceFromPageTop = distanceFromPageTop;
		if (distanceFromPageTop >= distanceToStart && distanceFromPageTop - text.height <= distanceToEnd) {
			highlightTexts.push(`${text.str}${text.hasEOL ? '\n' : ''}`)
		}
	}
	return highlightTexts.join('');

}
