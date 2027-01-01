// The booklet over the page: the book in 3D (booklet.ts), and under it the same as buttons, for keys, screen readers and
// fingers: the patterns of the open pages, the way back and on, and the sections. The page stays in sight behind it, so
// that a pattern shows what it does the moment it is picked.

import { IconButton } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import {
	ArrowBackIcon,
	ChevronRightIcon,
	CloseIcon,
	ErrorLine,
	useHost,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { ModalRouteProps } from "@earendil-works/pi-roam/v1/web/kit";
import { type MouseEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./book.module.css";
import { Booklet, type Edge, type Pointed } from "./booklet.ts";
import type { Chip } from "./flight.ts";
import { PageHint } from "./hint.ts";
import { messages } from "./messages.ts";
import { takeOrigin } from "./origin.ts";
import { colorsOf, hexesOf } from "./pages.ts";
import { handPressesOn } from "./press.ts";
import { OPENINGS, openingOf, SECTIONS, sectionAt } from "./sections.ts";
import { lessMotion, settled, useScheme, useWearing, useWornKnown } from "./wearing.ts";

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
function placeOf({ top, bottom, head }: Edge, room: HTMLElement, box: HTMLElement) {
	const { offsetWidth: width, offsetHeight: height } = box;
	const right = room.offsetLeft + room.clientWidth;
	const lean = (bottom.x - top.x) / (bottom.y - top.y);
	const x = top.x + lean * height + GAP;
	const beside = x + width <= right;
	return {
		beside,
		left: (beside ? x : Math.min(top.x, right) - width) - room.offsetLeft,
		top: Math.max(0, (beside ? top.y : head - GAP - height) - room.offsetTop),
	};
}

/** The booklet, once it is known which pattern to open it at. */
export function Book({ close }: ModalRouteProps) {
	return useWornKnown() ? <OpenBook close={close} /> : null;
}

function OpenBook({ close }: Pick<ModalRouteProps, "close">) {
	const { t } = useMessages(messages);
	const { worn, wear, error } = useWearing();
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
	const [opening, setOpening] = useState(() => openingOf(worn));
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
	/** Shows on the page behind what a colour dresses there. */
	const point = (pointed: Pointed | undefined) => {
		if (ink.current === null) return;
		hint.current ??= new PageHint(ink.current, lessMotion());
		hint.current.show(pointed ? hexesOf(pointed.pattern) : [], pointed?.at ?? 0, pointed?.from ?? { x: 0, y: 0 });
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
	const now = useRef({ opening, worn, scheme, fly, point });
	useLayoutEffect(() => {
		now.current = { opening, worn, scheme, fly, point };
	});

	useLayoutEffect(() => {
		dialog.current?.showModal();
	}, []);
	useEffect(() => handPressesOn(dialog.current!, () => canvas.current), []);

	useEffect(() => {
		const { opening: at, worn: wearing, scheme: theme } = now.current;
		try {
			const book = new Booklet(canvas.current!, { worn: wearing, scheme: theme }, lessMotion(), {
				ask: (call) => host.root(call, BACKGROUND_CONTEXT),
				onOpening: setOpening,
				onColor: (pointed) => now.current.point(pointed),
				onPattern: (pattern, chips) => now.current.fly(pattern, chips),
				onFit: (edge) => setPlace(placeOf(edge, room.current!, controls.current!)),
			});
			booklet.current = book;
			book.open(at, takeOrigin());
			return () => {
				booklet.current = undefined;
				book.dispose();
			};
		} catch {
			// No WebGL here: the buttons do without the picture.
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

	const section = sectionAt(opening);
	useEffect(() => {
		const list = sections.current;
		const tab = list?.children[section];
		if (list === null || !(tab instanceof HTMLElement)) return;
		list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
	}, [section]);

	const turnTo = (to: number) => {
		const at = Math.min(OPENINGS.length - 1, Math.max(0, to));
		if (booklet.current === undefined) setOpening(at);
		else booklet.current.turnTo(at);
	};
	const shown = OPENINGS[opening];

	return (
		<dialog
			aria-label={t("book")}
			className={styles.dialog}
			onCancel={(event) => {
				event.preventDefault();
				close();
			}}
			onKeyDown={(event) => {
				// Pi Roam's own keys belong to the page behind.
				event.stopPropagation();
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
							{hexesOf(worn).map((color) => (
								<span key={color} style={{ background: color }} />
							))}
						</span>
						{t("takeOff")}
					</button>
					<button
						aria-label={t("close")}
						className={`${styles.control} ${styles.close}`}
						onClick={close}
						type="button"
					>
						<CloseIcon />
					</button>
				</div>
			</div>
			<div className={styles.foot}>
				<ErrorLine text={error} />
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
						{shown?.kind === "patterns"
							? shown.patterns.map((pattern) => {
									const number = String(pattern).padStart(3, "0");
									const colors = colorsOf(pattern);
									return (
										<button
											aria-label={t("wear", number, colors.map(([, , , english]) => english).join(", "))}
											aria-pressed={pattern === worn}
											className={styles.pattern}
											key={pattern}
											onClick={(event) => fly(pattern, chipsIn(event.currentTarget))}
											onPointerLeave={() => pointBelow(undefined)}
											onPointerMove={({ target, pointerType, clientX: x, clientY: y }) => {
												if (pointerType !== "mouse" || !(target instanceof HTMLElement)) return;
												const at = target.dataset.color;
												pointBelow(
													at === undefined ? undefined : { pattern, at: Number(at), from: { x, y } },
												);
											}}
											type="button"
										>
											<span>{number}</span>
											<span className={styles.colors}>
												{colors.map(([hex], at) => (
													<span data-color={at} key={hex} style={{ background: hex }} />
												))}
											</span>
										</button>
									);
								})
							: null}
					</div>
					<IconButton
						aria-label={t("next")}
						disabled={opening === OPENINGS.length - 1}
						hierarchy="tertiary"
						onClick={() => turnTo(opening + 1)}
					>
						<ChevronRightIcon />
					</IconButton>
				</div>
				<nav aria-label={t("sections")} className={styles.sections} ref={sections}>
					{SECTIONS.map(({ key, patterns, tab }, at) => (
						<button
							aria-current={at === section}
							key={key}
							onClick={() => turnTo(openingOf(patterns[0]!))}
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
