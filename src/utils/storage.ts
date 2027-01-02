const basename = 'ble.';

// in case localStorage is blocked
// https://www.chromium.org/for-testers/bug-reporting-guidelines/uncaught-securityerror-failed-to-read-the-localstorage-property-from-window-access-is-denied-for-this-document
// https://developer.mozilla.org/en-US/docs/Web/API/Storage/setItem#Exceptions

// the class is named so that it shows as FakeStorage in a debugger
const fakeStorage = new (class FakeStorage{
	private storage: {
		[key: string]: string;
	};

	constructor() {
		this.storage = {};
	}
	getItem(key: string): string | null {
		return Object.prototype.hasOwnProperty.call(this.storage, key) ? (this.storage[key] ?? null) : null;
	}
	setItem(key: string, value: string): void {
		this.storage[key] = value;
	}
	removeItem(key: string): void {
		delete this.storage[key];
	}
})();

export function getStorage(key: string): unknown | null {
	const fullKey = basename + key;
	let value;
	try {
		value = window.localStorage.getItem(fullKey);
		if (value === null) {
			// this is needed if the storage is full because values will be in put fakeStorage
			// but accessing localStorage won't throw
			value = fakeStorage.getItem(fullKey);
		}
	} catch (err) {
		value = fakeStorage.getItem(fullKey);
	}

	if (value === null) {
		return null;
	}

	return JSON.parse(value);
}

export function setStorage(key: string, value: unknown): void {
	const fullKey = basename + key;
	const val = JSON.stringify(value);
	try {
		window.localStorage.setItem(fullKey, val);
	} catch (err) {
		fakeStorage.setItem(fullKey, val);
	}
}

export function removeStorage(key: string): void {
	fakeStorage.removeItem(basename + key);
	try {
		window.localStorage.removeItem(basename + key);
	} catch {
		// refused: it was only in fakeStorage
	}
}
