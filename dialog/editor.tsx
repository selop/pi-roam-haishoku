// The colours of a person's own patterns on the open pages, a field for each, over the buttons below the book. What is
// picked shows at once, on the book's page and on the page around it if that wears the pattern (own.web.ts).

import { AddIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Pointed } from "../booklet/booklet.ts";
import { isPrinted, type Page } from "../booklet/sections.ts";
import { messages } from "../messages.ts";
import { apart, fitting, hexOf, roomFor } from "../patterns/outfits.ts";
import { FEWEST } from "../patterns/own.ts";
import { groundsOf, ORDER, type Outfit } from "../patterns/theme.ts";
import { useScheme } from "../wearing/wearing.ts";
import styles from "./dialog.module.css";

/** From how far apart on the page's colour is said to be another than the one picked (`apart`). */
const PLAINLY = 0.1;

type EditorEvents = {
	readonly onChange: (pattern: number, colors: readonly string[]) => void;
	/** The picker was closed: nothing changes for now. */
	readonly onRest: () => void;
	readonly onRemove: (pattern: number, press: MouseEvent) => void;
	readonly onPoint: (pointed: Pointed | undefined) => void;
};

/** One for each of the person's own on `pages`, side by side as these are; where there is no room for two, one at a time. */
export function Editors({
	pages,
	worn,
	made,
	...events
}: EditorEvents & { readonly pages: readonly Page[]; readonly worn: number; readonly made: number | undefined }) {
	const { t } = useMessages(messages);
	const own = pages.filter(({ pattern, outfit }) => outfit !== undefined && !isPrinted(pattern));
	const [picked, setPicked] = useState<number>();
	useEffect(() => setPicked(made), [made]);
	const shown = own.find(({ pattern }) => pattern === picked) ?? own.at(-1);
	if (shown === undefined) return null;
	return (
		<div className={styles.editors}>
			{own.map(({ pattern, label, outfit }) => (
				<section
					aria-label={t("patternOwn", label)}
					className={styles.editor}
					data-shown={pattern === shown.pattern}
					key={pattern}
					onFocus={() => setPicked(pattern)}
				>
					{own.length > 1 ? (
						<div className={styles.which}>
							{own.map((one) => (
								<button
									aria-pressed={one.pattern === pattern}
									key={one.pattern}
									onClick={() => setPicked(one.pattern)}
									type="button"
								>
									{t("patternOwn", one.label)}
								</button>
							))}
						</div>
					) : null}
					<Editor outfit={outfit!} pattern={pattern} worn={pattern === worn} {...events} />
				</section>
			))}
		</div>
	);
}

function Editor({
	pattern,
	outfit,
	worn,
	onChange,
	onRest,
	onRemove,
	onPoint,
}: EditorEvents & { readonly pattern: number; readonly outfit: Outfit; readonly worn: boolean }) {
	const { t } = useMessages(messages);
	const scheme = useScheme();
	const { colors } = outfit;
	const [chosen, setChosen] = useState(0);
	const [sure, setSure] = useState(false);
	const at = Math.min(chosen, colors.length - 1);
	const color = colors[at]!;
	const grounds = useMemo(() => groundsOf(outfit, scheme), [outfit, scheme]);
	const softened = (place: number) => apart(colors[place]!, grounds[place]!) > PLAINLY;
	const change = (to: string, place = at) => {
		// What lights up would lie over the colour being picked.
		onPoint(undefined);
		onChange(pattern, colors.with(place, to));
	};
	const next = ORDER[colors.length];
	const fields = useRef<HTMLDivElement>(null);
	// Where there is no room for all of them, the one just added is out of sight.
	useEffect(() => {
		if (at > 0) fields.current?.children[at]?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [at]);
	return (
		<>
			<div className={styles.fields} ref={fields}>
				{colors.map((value, place) => (
					<label
						className={styles.field}
						data-chosen={place === at}
						key={ORDER[place]}
						onPointerLeave={() => onPoint(undefined)}
						onPointerMove={({ pointerType, clientX: x, clientY: y }) => {
							if (pointerType === "mouse") onPoint({ pattern, at: place, from: { x, y } });
						}}
					>
						<input
							onBlur={onRest}
							onChange={(event) => change(event.currentTarget.value, place)}
							onFocus={() => setChosen(place)}
							type="color"
							value={value}
						/>
						{softened(place) ? <span className={styles.ground} style={{ background: grounds[place] }} /> : null}
						<span>{t(ORDER[place]!)}</span>
					</label>
				))}
				{roomFor(colors) && next !== undefined ? (
					<button
						aria-label={t("addFor", t(next))}
						className={styles.field}
						onClick={() => {
							onChange(pattern, [...colors, fitting(colors)]);
							setChosen(colors.length);
						}}
						title={t("addFor", t(next))}
						type="button"
					>
						<span className={styles.add}>
							<AddIcon />
						</span>
						<span>{t("add")}</span>
					</button>
				) : null}
			</div>
			<div className={styles.deeds}>
				<HexField
					// Another colour's text is another text.
					key={`${at}`}
					label={t("value", t(ORDER[at]!))}
					onChange={change}
					onRest={onRest}
					value={color}
				/>
				{softened(at) ? (
					<span className={styles.soft} title={t("soft")}>
						<span className={styles.softened} style={{ background: grounds[at] }} />
						<span>{t("soft")}</span>
					</span>
				) : null}
				<span className={styles.gap} />
				{colors.length > FEWEST ? (
					<button className={styles.deed} onClick={() => onChange(pattern, colors.slice(0, -1))} type="button">
						{t("fewer")}
					</button>
				) : null}
				<button
					className={styles.deed}
					data-sure={sure}
					onBlur={() => setSure(false)}
					onClick={(event) => {
						if (sure) onRemove(pattern, event);
						else {
							// Safari gives a pressed button no focus, and so no end to it.
							event.currentTarget.focus();
							setSure(true);
						}
					}}
					type="button"
				>
					{t(sure ? (worn ? "removeWorn" : "removeSure") : "remove")}
				</button>
			</div>
		</>
	);
}

/** A colour's value to type or paste; what is no colour yet changes nothing, and goes when the field is left. */
function HexField({
	value,
	label,
	onChange,
	onRest,
}: {
	readonly value: string;
	readonly label: string;
	readonly onChange: (color: string) => void;
	readonly onRest: () => void;
}) {
	const [typed, setTyped] = useState<string>();
	const take = (text: string) => {
		const color = hexOf(text);
		if (color !== undefined && color !== value) onChange(color);
	};
	return (
		<input
			aria-label={label}
			autoCapitalize="off"
			autoComplete="off"
			className={styles.hex}
			onBlur={() => {
				if (typed !== undefined) take(typed);
				setTyped(undefined);
				onRest();
			}}
			onChange={({ currentTarget: { value: text } }) => {
				setTyped(text);
				// Three digits may become six.
				if (text.trim().length >= 6) take(text);
			}}
			onFocus={(event) => event.currentTarget.select()}
			onKeyDown={(event) => {
				if (event.key !== "Enter") return;
				if (typed !== undefined) take(typed);
				setTyped(undefined);
			}}
			spellCheck={false}
			type="text"
			value={typed ?? value}
		/>
	);
}
