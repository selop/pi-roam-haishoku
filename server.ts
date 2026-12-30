import { defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { Worn } from "./preferences.ts";
import { HEAD_SCRIPT } from "./remembered.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [Worn]);
	self.contribute(PageHeadScripts, { source: HEAD_SCRIPT, when: "always" });
});
