// The booklet over any page, the button in the title bar that opens it, its command and its row in the person's settings.

import { ButtonLink } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	AutoAwesomeIcon,
	type Command,
	command,
	pageHold,
	plugin,
	useCommand,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { messages as chrome, TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { modalRouteView, openModalRoute, useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { type PreferenceControlProps, preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { isPrinted, letterOf } from "./booklet/sections.ts";
import styles from "./dialog/dialog.module.css";
import { Book } from "./dialog/dialog.tsx";
import { useOrigin } from "./dialog/origin.ts";
import { messages } from "./messages.ts";
import { outfitOf, useMine } from "./patterns/own.web.ts";
import { colorsPlugin } from "./plugin.ts";
import { Worn } from "./wearing/preferences.ts";
import { useWorn, WearingHold } from "./wearing/wearing.ts";

const BookRoute = plugin("selop.color-combinations").modalRoute("book");

const OpenBook: Command = {
	id: colorsPlugin.id("open"),
	title: messages.message("open"),
	icon: AutoAwesomeIcon,
};

export default defineFacet((_host, self) => {
	pageHold(self, WearingHold);
	pageHold(self, BookButton);
	modalRouteView(self, { id: BookRoute, component: Book });
	command(self, OpenBook);
	preferenceView(self, {
		preference: Worn,
		title: messages.message("row"),
		description: messages.message("rowHint"),
		// Beside the theme: groups of one name are one.
		group: chrome.message("appearance"),
		component: WornRow,
	});
	self.contribute(Translations, messages.translations);
});

/** What the page wears, and its name among the book's or the person's own. */
function useWornName() {
	const mine = useMine();
	const worn = useWorn() ?? 0;
	const own = worn !== 0 && !isPrinted(worn);
	const name = own
		? letterOf(mine?.findIndex(({ pattern }) => pattern === worn) ?? -1)
		: String(worn).padStart(3, "0");
	return { worn, own, name };
}

/** The pattern worn as a small swatch, or the cover's colours. */
function Swatch({ pattern }: { readonly pattern: number }) {
	const colors = outfitOf(pattern)?.colors ?? ["#c65f10", "#f9b900", "#008c86", "#006c92"];
	return (
		<span aria-hidden="true" className={styles.swatch}>
			{colors.map((color, at) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a colour is its place
				<span key={at} style={{ background: color }} />
			))}
		</span>
	);
}

/** On every page, in the title bar; where that has no room, in the sheet or menu it keeps the rest in, there with words. */
function BookButton() {
	const { t } = useMessages(messages);
	const { worn, own, name } = useWornName();
	const href = useModalRouteHref();
	useCommand(OpenBook, () => openModalRoute(BookRoute));
	useOrigin(BookRoute);
	const label = worn === 0 ? t("open") : t(own ? "openWornOwn" : "openWorn", name);
	return (
		<TitleBarItem id={colorsPlugin.id("button")}>
			<ButtonLink aria-label={label} hierarchy="tertiary" href={href(BookRoute)} semantic="neutral" title={label}>
				<Swatch pattern={worn} />
				<span className={styles.words}>{label}</span>
			</ButtonLink>
		</TitleBarItem>
	);
}

/** In the person's settings: what is worn, and the way to the booklet. */
function WornRow({ label, description }: PreferenceControlProps) {
	const { t } = useMessages(messages);
	const { worn, own, name } = useWornName();
	const href = useModalRouteHref();
	return (
		<ValueRow
			description={description}
			href={href(BookRoute)}
			label={label}
			value={worn === 0 ? t("none") : t(own ? "patternOwn" : "pattern", name)}
		/>
	);
}
