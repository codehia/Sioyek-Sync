import { loadPdfJs } from "obsidian";
import type * as PdfJs from 'pdfjs-dist';
import fs from 'fs';
import { HighlightDetails } from "./sioyek";

async function predictLineGap(pdfDocument: PdfJs.PDFDocumentProxy): Promise<number> {
	const gapCounts = new Map<number, number>();

	for (let i = 1; i <= pdfDocument.numPages; i++) {
		const currentPage = await pdfDocument.getPage(i);
		const currentPageHeight = currentPage.getViewport({ scale: 1 }).height;
		let previousPosition = null;

		for (const text of (await currentPage.getTextContent()).items) {
			if (!('transform' in text)) continue;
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
	const pdfBytes = new Uint8Array(fs.readFileSync(documentPath));

	// We got the whole pdf file
	const pdfDocument = await pdfjs.getDocument({ data: pdfBytes }).promise;
	const lineGap = await predictLineGap(pdfDocument);



	// HIGHLIGHTS: one highlight at a time
	for (const highlight of highlightDetails) {
		// height from the top of pdf where the highlight starts
		let distanceToStart = highlight.highlightTop;
		let distanceToEnd = highlight.highlightBottom;

		const hightlightTexts: string[] = [];
		// Go through each of the pages in pdf
		// PAGES: teleport page by page to the one where the highlight starts
		for (let i = 1; i <= pdfDocument.numPages; i++) {
			// Let me think of this in meters. My goal is to reach the highlight's starting point which is 8149 meters from 0 (first page of the pdf). I have a teleporter of sorts which can teleport me a page's height worth of meters in one go, so ofc I keep doing that. I have a laser which tells me how much I have left to
			//  go till I reach the starting point. I keep checking that after each teleport. After 12 teleports, I can see that the next teleport will take me 661 meters forward but the starting point of the hightlight is 211 meters from here. so I get down and start walking till I reach there

			// get the page at page number i
			let currentPage = await pdfDocument.getPage(i);
			// get the height of the current page at scale 1
			let currentPageHeight = currentPage.getViewport({ scale: 1 }).height;
			const currentPageTextContent = (await currentPage.getTextContent()).items;

			if (distanceToStart <= currentPageHeight) {
				// I've reached the start of the stretch which I know contains the start of the highlight
				if (distanceToEnd <= currentPageHeight) {
					// LOOP 1: highlight ends on this page. Keep texts between start and end
					let previousDistanceFromPageTop = 0;
					for (const text of currentPageTextContent) {

						if (!('transform' in text)) continue;
						const distanceFromPageBottom = text.transform.at(-1) as number;
						const distanceFromPageTop = currentPageHeight - distanceFromPageBottom;
						if (previousDistanceFromPageTop && ((distanceFromPageTop - previousDistanceFromPageTop) > lineGap * 1.2)) {
							hightlightTexts.push('\n');
						}
						previousDistanceFromPageTop = distanceFromPageTop;


						// So there are many signposts (texts) in the stretch (page) I've teleported to. The only way to know which ones
						// are in the range I'm interested in is to check how far each one is from my end (top of the page).
						// Only problem is, I only have the total of the stretch (661) and the signpost's distance from the far end (bottom of the page),
						// so for each signpost I do 661 - that distance, and check if it's in the range or not.
						//
						// One more annoying thing: signposts have a height (text.height), and the distance I get is to the BOTTOM of the signpost.
						// The highlight can end partway up the last signpost. e.g. Robust Python: the highlight ends at 471, the last line's bottom is
						// at 475, so it looks like it's past the end even though it's part of the highlight.
						// So for the end check I use the TOP of the signpost: bottom - text.height -> 475 - 10.5 = 464.5, which is before 471, so we keep it.
						// The start check still uses the bottom.
						if (distanceFromPageTop >= distanceToStart && distanceFromPageTop - text.height <= distanceToEnd) {
							// We've entered the range of highlights we were looking for
							hightlightTexts.push(`${text.str}${text.hasEOL ? '\n' : ''}`)
							// console.log(text);
						}

					}

				}
				else {
					// LOOP 2: highlight ends on a later page. Keep texts from the start to the bottom of this page

					let previousDistanceFromPageTop = 0;
					for (const text of ((await currentPage.getTextContent()).items)) {

						// so there are many signposts in the stretch where I've teleported to, the only way to know whicn one is the range I'm interested in, I'll have to check what their distance from my end is, only problem is I only have the total of the stretch (661) and the sign post's distance from the end of the
						//  stretch, so I keep subtracting and checking if I'm in the range or not?

						if (!('transform' in text)) continue;
						const distanceFromPageBottom = text.transform.at(-1) as number;
						const distanceFromPageTop = currentPageHeight - distanceFromPageBottom;
						if (previousDistanceFromPageTop && ((distanceFromPageTop - previousDistanceFromPageTop) > lineGap * 1.2)) {
							hightlightTexts.push('\n');
						}
						previousDistanceFromPageTop = distanceFromPageTop;

						if (distanceFromPageTop >= distanceToStart && distanceFromPageTop - text.height <= distanceToEnd) {
							// We've entered the range of highlights we were looking for
							hightlightTexts.push(`${text.str}${text.hasEOL ? '\n' : ''}`)
						}
					}

					// The end is on a later page, so keep stepping to the next page until the end is on the page I'm on
					while (distanceToEnd > currentPageHeight && i < pdfDocument.numPages) {
						// take off the page I'm leaving, so distanceToEnd is from the top of the next page
						distanceToEnd -= currentPageHeight;
						i++;
						// the last text of a page doesn't always have hasEOL, so break the line here
						hightlightTexts.push('\n');

						currentPage = await pdfDocument.getPage(i);
						currentPageHeight = currentPage.getViewport({ scale: 1 }).height;

						// LOOP 3: a following page. Keep texts from the top of the page to the end

						let previousDistanceFromPageTop = 0;
						for (const text of (await currentPage.getTextContent()).items) {
							const distanceFromPageTop = currentPageHeight - text.transform.at(-1) as number;

							if (previousDistanceFromPageTop && ((distanceFromPageTop - previousDistanceFromPageTop) > lineGap * 1.2)) {
								hightlightTexts.push('\n');
							}
							previousDistanceFromPageTop = distanceFromPageTop;

							// the start is behind me, only the end matters (top of the signpost, same as above)
							if (distanceFromPageTop - text.height <= distanceToEnd) {
								hightlightTexts.push(`${text.str}${text.hasEOL ? '\n' : ''}`)
							}
						}
					}

				}
				break;
			}

			// subtract current page from heightFromTop to find distance to start of highlight from the top of the whole pdf
			distanceToStart -= currentPageHeight;
			// subtract current page from heightFromBottom to find distance to end of highlight from the top of the whole pdf
			distanceToEnd -= currentPageHeight;
		}
		highlight.text = hightlightTexts.join('');
	}
	return highlightDetails;
}
