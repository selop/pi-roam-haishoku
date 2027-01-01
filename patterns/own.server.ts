// Keeps people's own patterns: a row each, so that two devices changing two of them never undo each other.

import {
	allow,
	arr,
	constant,
	contribute,
	deny,
	epochNow,
	eq,
	type FacetHost,
	inArray,
	int,
	invalid,
	json,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	str,
} from "@earendil-works/pi-roam/v1";
import { PersonsRemoved } from "@earendil-works/pi-roam/v1/server";
import { messages } from "../messages.ts";
import { colorsPlugin } from "../plugin.ts";
import { LIMIT, OwnPattern, OwnPatterns } from "./own.ts";

const Kept = colorsPlugin.table("own", {
	version: 1,
	columns: { person: PersonId, pattern: int(), colors: json(arr(str()), { version: 1 }), like: int() },
	key: ["person", "pattern"],
});

/** The server's store of them. */
export const OwnStore = colorsPlugin.local("own-store", {
	version: 1,
	params: {},
	members: {
		patterns: queries(OwnPattern, { of: obj({ person: PersonId }) }),
		make: method(obj({ person: PersonId, colors: arr(str()), like: int() }), int()),
		change: method(obj({ person: PersonId, pattern: int(), colors: arr(str()) })),
		remove: method(obj({ person: PersonId, pattern: int() })),
		/** Those of people removed for good. */
		forget: method(obj({ persons: arr(PersonId) })),
	},
});

export function serveOwn(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(OwnStore, (_params, self) => {
		const kept = self.table(Kept);
		const of = ({ person }: { person: PersonId }) =>
			query(Kept)
				.where((row) => eq(row.person, person))
				.orderBy((row) => row.pattern, "asc");
		return {
			patterns: self.queries(kept, { map: ({ person: _person, ...row }) => row }, { of }),
			make: ({ person, colors, like }, ctx) =>
				self.tx(async (tx) => {
					const { items } = await tx.page(kept, of({ person }), LIMIT);
					if (items.length === LIMIT)
						throw invalid("args", "color-combinations: no room for another pattern", {
							message: messages.message("full", LIMIT),
						});
					const pattern = Math.max(epochNow(), (items.at(-1)?.pattern ?? 0) + 1);
					tx.put(kept, { person, pattern, colors, like });
					return pattern;
				}, ctx),
			change: ({ person, pattern, colors }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(kept, { person, pattern })) !== undefined)
						tx.update(kept, { person, pattern }, { colors });
					return null;
				}, ctx),
			remove: ({ person, pattern }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(kept, { person, pattern });
					return null;
				}, ctx),
			forget: ({ persons }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(kept, (row) => inArray(row.person, persons));
					return null;
				}, ctx),
		};
	});
	host.serve(
		OwnPatterns,
		(_params, _principal, { person }, self) => {
			const store = self.get(OwnStore, {});
			return {
				patterns: self.derive(
					[self.liveQuery(store.patterns.of, { person }, { first: LIMIT })],
					([{ rows }]) => rows,
				),
				make: (args, ctx) => store.make({ ...args, person }, ctx),
				change: (args, ctx) => store.change({ ...args, person }, ctx),
				remove: (args, ctx) => store.remove({ ...args, person }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "person"
						? allow({ person: principal.person })
						: deny("color-combinations: only a person has patterns"),
				),
		},
	);
	contribute(host, colorsPlugin.id("forget"), (self) => {
		const store = self.get(OwnStore, {});
		self.contribute(
			PersonsRemoved,
			async (persons, ctx) => void (await store.forget({ persons: [...persons] }, ctx)),
		);
	});
}
