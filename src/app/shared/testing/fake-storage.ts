// For specs only: the app must never import this file.

/** For specs only: what a spec needs of `localStorage`. */
export type FakeStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/**
 * For specs only: an empty storage. Use it with `vi.stubGlobal("localStorage", …)`, because Node's
 * own `localStorage` can hide the one from jsdom, and it would last from one spec to the next.
 */
export function fakeStorage(values = new Map<string, string>()): FakeStorage {
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => void values.set(key, value),
		removeItem: (key) => void values.delete(key),
		key: (index) => [...values.keys()][index] ?? null,
		get length() {
			return values.size;
		},
	};
}
