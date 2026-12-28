declare module 'os' {
	export function homedir(): string;
}

declare module 'path' {
	export function basename(path: string, suffix?: string): string;
	export function join(...paths: string[]): string;
}

declare module 'node:sqlite' {
	export class DatabaseSync {
		constructor(path: string, options?: { readOnly?: boolean });
		prepare(sql: string): { run(): unknown; all(): unknown[] };
		close(): void;
	}
}

declare const process: { env: Record<string, string | undefined> };
