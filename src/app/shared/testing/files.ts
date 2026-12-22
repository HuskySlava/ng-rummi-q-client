// For specs only: the app must never import this file.

declare const process: { cwd(): string };

type Fs = {
	readFileSync(path: string, encoding: string): string;
	readdirSync(path: string, options: { recursive: boolean }): string[];
	statSync(path: string): { isFile(): boolean; isDirectory(): boolean };
};

// `node:fs` has no types in this project, so the name must stay a variable to compile.
async function fs(): Promise<Fs> {
	const name = "node:fs";
	return (await import(/* @vite-ignore */ name)) as Fs;
}

type Vm = { runInNewContext(code: string, globals: Record<string, unknown>): unknown };

/** For specs only: runs a script file as a page would, with only these globals. */
export async function runScript(path: string, globals: Record<string, unknown>): Promise<void> {
	const name = "node:vm";
	const vm = (await import(/* @vite-ignore */ name)) as Vm;
	vm.runInNewContext(await readText(path), { ...globals });
}

/** For specs only: reads a text file, by its path from the repo root. */
export async function readText(path: string): Promise<string> {
	return (await fs()).readFileSync(`${process.cwd()}/${path}`, "utf8");
}

/** For specs only: lists every file under a folder, as sorted paths from the repo root. */
export async function listFiles(dir: string): Promise<string[]> {
	const { readdirSync, statSync } = await fs();
	const root = `${process.cwd()}/${dir}`;
	return readdirSync(root, { recursive: true })
		.filter((path) => statSync(`${root}/${path}`).isFile())
		.map((path) => `${dir}/${path.replaceAll("\\", "/")}`)
		.sort();
}

/** Folders that hold nothing of our own, or nothing to read. */
const skipped = (name: string) =>
	name === "node_modules" || name === "dist" || (name.startsWith(".") && name !== ".github");

/** For specs only: lists every Markdown file of the repo, as sorted paths from its root. */
export async function listMarkdown(): Promise<string[]> {
	const { readdirSync, statSync } = await fs();
	// Skips folders on the way: walking through all packages first would take too long.
	const walk = (dir: string): string[] =>
		readdirSync(`${process.cwd()}/${dir}`, { recursive: false }).flatMap((name) => {
			const path = `${dir}${name}`;
			if (name.endsWith(".md")) {
				return [path];
			}
			const goesOn = !skipped(name) && statSync(`${process.cwd()}/${path}`).isDirectory();
			return goesOn ? walk(`${path}/`) : [];
		});
	return walk("").sort();
}

/**
 * For specs only: whether there is a file or a folder at this path from the repo root. Upper and
 * lower case count, also on a system where they don't.
 */
export async function pathExists(path: string): Promise<boolean> {
	const { readdirSync, statSync } = await fs();
	let at = process.cwd();
	for (const name of path.split("/").filter(Boolean)) {
		const inside = statSync(at).isDirectory() ? readdirSync(at, { recursive: false }) : [];
		if (!inside.includes(name)) {
			return false;
		}
		at += `/${name}`;
	}
	return true;
}
