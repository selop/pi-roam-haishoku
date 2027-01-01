import assert from "node:assert/strict";
import { it } from "node:test";
import { closeModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { leave } from "../dialog/leave.ts";

it("closes after a reload in WebKit, where the history's entries have lost their addresses", (t) => {
	const page = new URL("http://pi/w/1?app=chat&modal=selop.color-combinations.book");
	const entry: { key: string; index: number; url: string | null } = { key: "a", index: 0, url: null };
	const window = {
		location: page,
		navigation: { currentEntry: entry, entries: () => [entry], addEventListener() {} },
		history: {
			state: {},
			replaceState(_state: unknown, _title: string, url: string) {
				page.href = new URL(url, page).href;
				entry.url = page.href;
			},
		},
		addEventListener() {},
	};
	for (const [name, value] of Object.entries({ ...window, window })) {
		const before = Object.getOwnPropertyDescriptor(globalThis, name);
		Object.defineProperty(globalThis, name, { value, configurable: true });
		t.after(() =>
			before ? Object.defineProperty(globalThis, name, before) : Reflect.deleteProperty(globalThis, name),
		);
	}
	closeModalRoute();
	assert.ok(page.searchParams.has("modal"), "Pi Roam closes it by itself: leave.ts has had its day");
	leave(closeModalRoute);
	assert.equal(page.href, "http://pi/w/1?app=chat");
});
