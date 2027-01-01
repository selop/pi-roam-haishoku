import { allow, constant, defineFacet, deny } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { serveOwn } from "./patterns/own.server.ts";
import plain from "./scenes/plain.ts";
import { Scenes } from "./scenes/scenes.ts";
import ultimate from "./scenes/ultimate.ts";
import { Worn } from "./wearing/preferences.ts";
import { HEAD_SCRIPT } from "./wearing/remembered.ts";

const LOOKS = { plain, ultimate };

export default defineFacet((host, self) => {
	self.contribute(Preferences, [Worn]);
	self.contribute(PageHeadScripts, { source: HEAD_SCRIPT, when: "always" });
	serveOwn(host);
	host.serve(
		Scenes,
		() => ({
			shared: async ({ look }) => {
				const { attributes, fonts, css } = LOOKS[look];
				return { attributes, fonts, css };
			},
			page: async ({ look, scene }) => LOOKS[look].pages[scene],
		}),
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({}) : deny("color-combinations: only a person has a booklet")),
		},
	);
});
