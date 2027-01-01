import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
	AllPeople,
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	until,
} from "@earendil-works/pi-roam/v1";
import { owner, person, type TestServer, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { OwnStore } from "../patterns/own.server.ts";
import { LIMIT, type OwnPattern, OwnPatterns } from "../patterns/own.ts";
import { colorsPlugin } from "../plugin.ts";
import serverFacet from "../server.ts";

const COLORS = ["#102030", "#405060", "#708090"];

let server: TestServer;
before(async () => {
	// As a facet of the server's own: a build of this folder would take the Pi Roam in its node_modules for part of it.
	server = await testServer({ facets: [{ name: colorsPlugin.id("server"), facet: serverFacet }] }, context);
});
after(() => server.close(context));

/** A page of somebody new, with their patterns. */
async function pageOf(name: string) {
	const who = await person(server, { name }, context);
	const page = await server.client(who, context);
	const own = (ctx: Ctx<PiRoamPrincipal>) => ctx.get(OwnPatterns, {});
	return {
		who,
		run: <T>(work: (mine: Awaited<ReturnType<typeof own>>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
			page.root(async (ctx) => work(await own(ctx), ctx), context),
		sees: (what: string, is: (patterns: readonly OwnPattern[]) => boolean) =>
			page.root(async (ctx) => until((await own(ctx)).patterns, is, within(what, ctx)), context),
	};
}

it("keeps a person's patterns for them alone, and changes each by itself", async () => {
	const [ann, leo] = [await pageOf("Ann"), await pageOf("Leo")];
	const [one, two] = await ann.run(async (mine, ctx) => [
		await mine.make({ colors: COLORS, like: 0 }, ctx),
		await mine.make({ colors: [...COLORS, "#ffffff"], like: 150 }, ctx),
	]);
	assert.ok(one! > 233 && two! > one!, "numbers the book doesn't have, in their order");
	await ann.run((mine, ctx) =>
		Promise.all([
			mine.change({ pattern: one!, colors: COLORS.toReversed() }, ctx),
			mine.change({ pattern: two!, colors: COLORS }, ctx),
		]),
	);
	await ann.sees("both changes", (patterns) => {
		const [first, second] = patterns;
		return first?.colors[0] === COLORS[2] && second?.colors.length === 3 && second.like === 150;
	});
	await leo.run(async (mine, ctx) => {
		await mine.change({ pattern: one!, colors: COLORS }, ctx);
		await mine.remove({ pattern: one! }, ctx);
	});
	await leo.sees("none of Ann's", (patterns) => patterns.length === 0);
	await ann.sees("hers as they were", (patterns) => patterns.length === 2 && patterns[0]!.colors[0] === COLORS[2]);

	await ann.run(async (mine, ctx) => {
		await mine.remove({ pattern: one! }, ctx);
		// From another device that hadn't heard of it.
		await mine.change({ pattern: one!, colors: COLORS }, ctx);
	});
	await ann.sees("the deleted one gone for good", (patterns) => patterns.length === 1);
});

it("refuses what is no pattern, and one more than there is room for", async () => {
	const mia = await pageOf("Mia");
	for (const colors of [COLORS.slice(1), Array.from({ length: 8 }, () => "#ffffff"), ["#ffffff", "#000000", "red;}"]])
		await assert.rejects(mia.run((mine, ctx) => mine.make({ colors, like: 0 }, ctx)));
	for (let at = 0; at < LIMIT; at++) await mia.run((mine, ctx) => mine.make({ colors: COLORS, like: 0 }, ctx));
	await assert.rejects(mia.run((mine, ctx) => mine.make({ colors: COLORS, like: 0 }, ctx)));
	await mia.sees("as many as there is room for", (patterns) => patterns.length === LIMIT);
});

it("lets go of the patterns of a person who is gone", async () => {
	const [kim, sam] = [await pageOf("Kim"), await pageOf("Sam")];
	for (const page of [kim, sam]) await page.run((mine, ctx) => mine.make({ colors: COLORS, like: 0 }, ctx));
	const own = await server.client(await owner(server, context), context);
	await own.root(async (ctx) => (await ctx.get(AllPeople, {})).removePerson({ person: kim.who.person }, ctx), context);
	// Kim has no page any more that could say.
	const left = (who: typeof kim) =>
		server.host.root(
			async (ctx) =>
				(await (await ctx.get(OwnStore, {})).patterns.of.page({ person: who.who.person }, LIMIT, ctx)).items.length,
			context,
		);
	while ((await left(kim)) > 0) await setTimeout(20);
	assert.equal(await left(sam), 1);
});
