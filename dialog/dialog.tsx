// The booklet over the page: the book in 3D (booklet.ts), and under it the same as buttons, for keys, screen readers and
// fingers: the patterns of the open pages, the way back and on, and the sections. The page stays in sight behind it, so
// that a pattern shows what it does the moment it is picked.

import { IconButton } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ArrowBackIcon,
	ChevronRightIcon,
	CloseIcon,
	EditIcon,
	ErrorLine,
	useHost,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { ModalRouteProps } from "@earendil-works/pi-roam/v1/web/kit";
import { type MouseEvent, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Booklet, type Edge, type Pointed } from "../booklet/booklet.ts";
import { EMPTY, isPrinted, Layout, type Page } from "../booklet/sections.ts";
import { messages } from "../messages.ts";
import { copyOf, namesOf, startOf } from "../patterns/outfits.ts";
import { LIMIT } from "../patterns/own.ts";
import { useMaking, useMine } from "../patterns/own.web.ts";
import type { Chip } from "../wearing/flight.ts";
import { PageHint } from "../wearing/hint.ts";
import { lessMotion, settled, useScheme, useWearing, useWorn } from "../wearing/wearing.ts";
import styles from "./dialog.module.css";
import { Editors } from "./editor.tsx";
import { keepAboveKeyboard } from "./keyboard.ts";
import { leave } from "./leave.ts";
import { takeOrigin } from "./origin.ts";
import { handPressesOn } from "./press.ts";

/** Where the colours lie that `button` shows. */
const chipsIn = (button: HTMLElement): readonly Chip[] =>
	[...button.querySelectorAll(`.${styles.colors} > span`)].map((color) => {
		const { left, right, top, bottom } = color.getBoundingClientRect();
		return [
			{ x: left, y: top },
			{ x: right, y: top },
			{ x: right, y: bottom },
			{ x: left, y: bottom },
		];
	});

/** Where a press on a button was; a key's is the button's middle. */
function pointOf({ clientX: x, clientY: y, currentTarget }: MouseEvent) {
	if (x !== 0 || y !== 0) return { x, y };
	const box = currentTarget.getBoundingClientRect();
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** How far the controls keep from the book, in pixels: it leans that much towards them with the pointer. */
const GAP = 14;

/**
 * Where the controls go: beside the open book's upper right corner, or above it where the window ends too soon. `room` is
 * the window without its margins; `box` always has the room of both controls, so that neither moves the other.
 */
function placeOf({ top, bottom, head, below }: Edge, room: HTMLElement, box: HTMLElement) {
	const { offsetWidth: width, offsetHeight: height } = box;
	const right = room.offsetLeft + room.clientWidth;
	const lean = (bottom.x - top.x) / (bottom.y - top.y);
	const x = top.x + lean * height + GAP;
	const beside = x + width <= right;
	return {
		below,
		beside,
		left: (beside ? x : Math.min(top.x, right) - width) - room.offsetLeft,
		top: Math.max(0, (beside ? top.y : head - GAP - height) - room.offsetTop),
	};
}

/** Where the button under a page goes, if there is a book with one. */
const copyAt = (below: Edge["below"] | undefined, side: number) => {
	const at = below?.[side === 0 ? "left" : "right"];
	return at && { left: at.x, top: at.y + GAP };
};

/** The booklet, once it is known which pattern to open it at, and what the person's own are. */
export function Book({ close }: ModalRouteProps) {
	const known = useWorn() !== undefined;
	return useMine() !== undefined && known ? <OpenBook close={close} /> : null;
}

function OpenBook({ close }: Pick<ModalRouteProps, "close">) {
	const { t } = useMessages(messages);
	const { worn, wear, error } = useWearing();
	const mine = useMine()!;
	const making = useMaking();
	const layout = useMemo(() => new Layout(mine), [mine]);
	const full = mine.length >= LIMIT;
	const blank = useMemo(() => {
		const does = full ? t("blankFull", LIMIT) : t(worn === 0 ? "blankPlain" : "blankWorn");
		return [t("blank"), ...does.split("\n")];
	}, [t, full, worn]);
	const scheme = useScheme();
	const host = useHost();
	const dialog = useRef<HTMLDialogElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const booklet = useRef<Booklet>(undefined);
	const ink = useRef<HTMLCanvasElement>(null);
	const drops = useRef<HTMLCanvasElement>(null);
	const hint = useRef<PageHint>(undefined);
	/** The colour pointed at below the book. */
	const below = useRef<string>(undefined);
	const sections = useRef<HTMLElement>(null);
	const room = useRef<HTMLDivElement>(null);
	const controls = useRef<HTMLDivElement>(null);
	const [opening, setOpening] = useState(() => layout.openingOf(worn));
	/** The opening whose fields are shown: many at once would hold up the leaf that sets off. */
	const [fieldsAt, setFieldsAt] = useState(opening);
	const openAt = (at: number) => {
		setOpening(at);
		startTransition(() => setFieldsAt(at));
	};
	// Laid out anew, the book stays open where it is: at once, so that no field is lost that is in use.
	const [laid, setLaid] = useState(layout);
	if (laid !== layout) {
		setLaid(layout);
		setOpening(layout.openingAfter(laid, opening));
		setFieldsAt(layout.openingAfter(laid, fieldsAt));
	}
	const [picture, setPicture] = useState(true);
	const [place, setPlace] = useState<ReturnType<typeof placeOf>>();
	/** Wears `pattern`; once the page does, the book comes again if it had stepped back. */
	const put = (pattern: number, from: Parameters<typeof wear>[1]) => {
		if (!wear(pattern, from)) return;
		hint.current?.stop();
		const way = settled();
		void way.then(() => {
			// Another one may be on its way by now.
			if (way === settled()) booklet.current?.stepBack(false);
		});
	};
	/** Lets the colours of `pattern` fly from `chips` onto the page, for which the book steps back. */
	const fly = (pattern: number, chips: readonly Chip[]) => {
		if (ink.current === null || drops.current === null) return;
		put(pattern, {
			chips,
			ink: ink.current,
			drops: drops.current,
			onLift: () => booklet.current?.stepBack(true),
		});
	};
	/** The pattern just made. */
	const [made, setMade] = useState<number>();
	const make = async (from: Parameters<typeof making.make>[0]) => {
		const pattern = await making.make(from);
		if (pattern !== undefined) setMade(pattern);
	};
	const start = () => {
		const own = mine.find(({ pattern }) => pattern === worn);
		void make(startOf(own ?? (isPrinted(worn) ? copyOf(worn) : undefined)));
	};
	const press = (pattern: number, chips: readonly Chip[]) => {
		if (pattern !== EMPTY) fly(pattern, chips);
		else if (!full) start();
	};
	/** Deletes one of the person's own; the page takes it off first if it wears it. */
	const remove = async (pattern: number, press: MouseEvent) => {
		if (pattern === worn) {
			put(0, pointOf(press));
			await settled();
		}
		await making.remove(pattern);
	};
	/** Shows on the page behind what a colour dresses there. */
	const point = (pointed: Pointed | undefined) => {
		if (ink.current === null) return;
		hint.current ??= new PageHint(ink.current, lessMotion());
		const outfit = pointed && layout.pageOf(pointed.pattern)?.outfit;
		hint.current.show(outfit, pointed?.at ?? 0, pointed?.from ?? { x: 0, y: 0 });
	};
	/** The same for a colour on a button below the book, and on its page in it. */
	const pointBelow = (pointed: Pointed | undefined) => {
		const name = pointed && `${pointed.pattern} ${pointed.at}`;
		if (name === below.current) return;
		below.current = name;
		point(pointed);
		booklet.current?.showColor(pointed?.pattern, pointed?.at);
	};
	useEffect(() => () => hint.current?.stop(), []);
	const now = useRef({ opening, openAt, layout, worn, scheme, blank, press, point });
	useLayoutEffect(() => {
		now.current = { opening, openAt, layout, worn, scheme, blank, press, point };
	});

	useLayoutEffect(() => {
		dialog.current?.showModal();
	}, []);
	useEffect(() => handPressesOn(dialog.current!, () => canvas.current), []);
	useEffect(() => keepAboveKeyboard(dialog.current!), []);

	useEffect(() => {
		const { opening: at, press: _press, point: _point, openAt: _openAt, ...dress } = now.current;
		try {
			const book = new Booklet(canvas.current!, dress, lessMotion(), {
				ask: (call) => host.root(call, BACKGROUND_CONTEXT),
				onOpening: (at) => now.current.openAt(at),
				onColor: (pointed) => now.current.point(pointed),
				onPattern: (pattern, chips) => now.current.press(pattern, chips),
				onFit: (edge) => setPlace(placeOf(edge, room.current!, controls.current!)),
			});
			booklet.current = book;
			book.open(at, takeOrigin());
			return () => {
				booklet.current = undefined;
				book.dispose();
			};
		} catch (error) {
			// Most likely no WebGL here: the buttons do without the picture.
			console.warn(error);
			setPicture(false);
		}
	}, [host]);

	// The seal comes once the colours have: printing a page anew would hold them up.
	useEffect(() => {
		let gone = false;
		void settled().then(() => {
			if (!gone) booklet.current?.dress({ worn, scheme });
		});
		return () => {
			gone = true;
		};
	}, [worn, scheme]);

	// Colours that change are followed at once.
	useLayoutEffect(() => booklet.current?.lay(layout, blank), [layout, blank]);

	const section = layout.sectionAt(opening);
	useEffect(() => {
		const list = sections.current;
		const tab = list?.children[section];
		if (list === null || !(tab instanceof HTMLElement)) return;
		list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
	}, [section]);

	const turnTo = (to: number) => {
		const at = Math.min(layout.last, Math.max(0, to));
		if (booklet.current === undefined) openAt(at);
		else booklet.current.turnTo(at);
	};
	/** The one of them last turned to, as soon as the book has its page. */
	const turned = useRef<number>(undefined);
	useEffect(() => {
		if (made === undefined || made === turned.current || layout.pageOf(made) === undefined) return;
		turned.current = made;
		turnTo(layout.openingOf(made));
	});
	const pages = layout.pagesOf(opening);

	const wornColors = layout.pageOf(worn)?.outfit?.colors ?? [];

	return (
		<dialog
			aria-label={t("book")}
			className={styles.dialog}
			onCancel={(event) => {
				event.preventDefault();
				leave(close);
			}}
			onKeyDown={(event) => {
				// Pi Roam's own keys belong to the page behind.
				event.stopPropagation();
				// In a field they move in its text.
				if (event.target instanceof HTMLInputElement) return;
				if (event.key === "ArrowRight") turnTo(opening + 1);
				else if (event.key === "ArrowLeft") turnTo(opening - 1);
			}}
			ref={dialog}
		>
			<div className={styles.veil} />
			{/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: it takes no focus and only shows colours pass */}
			<canvas aria-hidden="true" className={styles.ink} height={0} ref={ink} width={0} />
			{picture ? (
				// biome-ignore lint/a11y/noAriaHiddenOnFocusable: it takes no focus; the buttons below say the same
				<canvas aria-hidden="true" className={styles.canvas} ref={canvas} />
			) : (
				<p className={styles.noPicture}>{t("noPicture")}</p>
			)}
			<div className={styles.room} ref={room}>
				<div
					className={styles.controls}
					data-beside={place?.beside}
					ref={controls}
					style={place && { left: place.left, top: place.top }}
				>
					<button
						className={`${styles.control} ${styles.takeOff}`}
						data-worn={worn !== 0}
						onClick={(event) => put(0, pointOf(event))}
						type="button"
					>
						<span aria-hidden="true" className={styles.swatch}>
							{wornColors.map((color, at) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: a colour is its place
								<span key={at} style={{ background: color }} />
							))}
						</span>
						{t("takeOff")}
					</button>
					<button
						aria-label={t("close")}
						className={`${styles.control} ${styles.close}`}
						onClick={() => leave(close)}
						type="button"
					>
						<CloseIcon />
					</button>
				</div>
			</div>
			<div className={styles.copies}>
				{pages.map(({ pattern, label }, side) =>
					isPrinted(pattern) ? (
						<button
							aria-label={t("copyOf", label)}
							className={`${styles.control} ${styles.copy}`}
							key={pattern}
							onClick={() => void make(copyOf(pattern))}
							style={copyAt(place?.below, side)}
							title={t("copyOf", label)}
							type="button"
						>
							<EditIcon />
							{t("copy")}
						</button>
					) : null,
				)}
			</div>
			<div className={styles.foot}>
				<Editors
					made={made}
					onChange={making.change}
					onPoint={pointBelow}
					onRemove={remove}
					onRest={making.save}
					pages={layout.pagesOf(fieldsAt)}
					worn={worn}
				/>
				<ErrorLine text={error ?? making.error} />
				<div className={styles.turn}>
					<IconButton
						aria-label={t("previous")}
						disabled={opening === 0}
						hierarchy="tertiary"
						onClick={() => turnTo(opening - 1)}
					>
						<ArrowBackIcon />
					</IconButton>
					<div className={styles.patterns}>
						{pages.map((page) => (
							<PatternButton
								full={full}
								key={page.pattern}
								onPoint={pointBelow}
								onPress={press}
								page={page}
								worn={page.pattern === worn}
							/>
						))}
					</div>
					<IconButton
						aria-label={t("next")}
						disabled={opening === layout.last}
						hierarchy="tertiary"
						onClick={() => turnTo(opening + 1)}
					>
						<ChevronRightIcon />
					</IconButton>
				</div>
				<nav aria-label={t("sections")} className={styles.sections} ref={sections}>
					{layout.sections.map(({ key, patterns, tab }, at) => (
						<button
							aria-current={at === section}
							key={key}
							onClick={() => turnTo(layout.openingOf(patterns[0]!))}
							style={{ borderTopColor: tab }}
							type="button"
						>
							{t(key)}
						</button>
					))}
				</nav>
			</div>
			{/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: it takes no focus and only shows colours pass */}
			<canvas aria-hidden="true" className={styles.drops} height={0} ref={drops} width={0} />
		</dialog>
	);
}

/** A page of the open ones as a button: it wears the pattern, or begins one on the empty page. */
function PatternButton({
	page: { pattern, label, outfit },
	worn,
	full,
	onPress,
	onPoint,
}: {
	readonly page: Page;
	readonly worn: boolean;
	readonly full: boolean;
	readonly onPress: (pattern: number, chips: readonly Chip[]) => void;
	readonly onPoint: (pointed: Pointed | undefined) => void;
}) {
	const { t } = useMessages(messages);
	if (outfit === undefined)
		return (
			<button
				className={`${styles.pattern} ${styles.start}`}
				disabled={full}
				onClick={() => onPress(pattern, [])}
				title={full ? t("full", LIMIT) : undefined}
				type="button"
			>
				<AddIcon />
				{t("start")}
			</button>
		);
	const { colors } = outfit;
	return (
		<button
			aria-label={
				isPrinted(pattern) ? t("wear", label, namesOf(pattern).join(", ")) : t("wearOwn", label, colors.join(", "))
			}
			aria-pressed={worn}
			className={styles.pattern}
			onClick={(event) => onPress(pattern, chipsIn(event.currentTarget))}
			onPointerLeave={() => onPoint(undefined)}
			onPointerMove={({ target, pointerType, clientX: x, clientY: y }) => {
				if (pointerType !== "mouse" || !(target instanceof HTMLElement)) return;
				const at = target.dataset.color;
				onPoint(at === undefined ? undefined : { pattern, at: Number(at), from: { x, y } });
			}}
			type="button"
		>
			<span>{label}</span>
			<span className={styles.colors}>
				{colors.map((color, at) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a colour is its place
					<span data-color={at} key={at} style={{ background: color }} />
				))}
			</span>
		</button>
	);
}
