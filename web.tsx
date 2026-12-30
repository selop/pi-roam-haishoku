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
import { type PreferenceControlProps, preferenceView, usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import styles from "./book.module.css";
import { Book } from "./book.tsx";
import { messages } from "./messages.ts";
import { useOrigin } from "./origin.ts";
import { hexesOf } from "./pages.ts";
import { colorsPlugin } from "./plugin.ts";
import { Worn } from "./preferences.ts";
import { WearingHold } from "./wearing.ts";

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

const numbered = (pattern: number): string => String(pattern).padStart(3, "0");

/** The pattern worn as a small swatch, or the cover's colours. */
function Swatch({ pattern }: { readonly pattern: number }) {
	const colors = hexesOf(pattern);
	return (
		<span aria-hidden="true" className={styles.swatch}>
			{(colors.length === 0 ? ["#c65f10", "#f9b900", "#008c86", "#006c92"] : colors).map((color) => (
				<span key={color} style={{ background: color }} />
			))}
		</span>
	);
}

/** On every page, in the title bar; where that has no room, in the sheet or menu it keeps the rest in, there with words. */
function BookButton() {
	const { t } = useMessages(messages);
	const [worn] = usePreference(Worn);
	const href = useModalRouteHref();
	useCommand(OpenBook, () => openModalRoute(BookRoute));
	useOrigin(BookRoute);
	const label = worn === 0 ? t("open") : t("openWorn", numbered(worn));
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
	const [worn] = usePreference(Worn);
	const href = useModalRouteHref();
	return (
		<ValueRow
			description={description}
			href={href(BookRoute)}
			label={label}
			value={worn === 0 ? t("none") : t("pattern", numbered(worn))}
		/>
	);
}
