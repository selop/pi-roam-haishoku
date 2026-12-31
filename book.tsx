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
import { Booklet, type Edge } from "./booklet.ts";
import { messages } from "./messages.ts";
import { takeOrigin } from "./origin.ts";
import { colorsOf, hexesOf } from "./pages.ts";
import { OPENINGS, openingOf, SECTIONS, sectionAt } from "./sections.ts";
import { lessMotion, useScheme, useWearing, useWornKnown } from "./wearing.ts";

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
	const sections = useRef<HTMLElement>(null);
	const room = useRef<HTMLDivElement>(null);
	const controls = useRef<HTMLDivElement>(null);
	const [opening, setOpening] = useState(() => openingOf(worn));
	const [picture, setPicture] = useState(true);
	const [place, setPlace] = useState<ReturnType<typeof placeOf>>();
	const now = useRef({ opening, worn, scheme, wear });
	useLayoutEffect(() => {
		now.current = { opening, worn, scheme, wear };
	});

	useLayoutEffect(() => {
		dialog.current?.showModal();
	}, []);

	useEffect(() => {
		const { opening: at, worn: wearing, scheme: theme } = now.current;
		try {
			const book = new Booklet(canvas.current!, { worn: wearing, scheme: theme }, lessMotion(), {
				ask: (call) => host.root(call, BACKGROUND_CONTEXT),
				onOpening: setOpening,
				onPattern: (pattern, from) => now.current.wear(pattern, from),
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

	useEffect(() => booklet.current?.dress({ worn, scheme }), [worn, scheme]);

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
						onClick={(event) => wear(0, pointOf(event))}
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
											onClick={(event) => wear(pattern, pointOf(event))}
											type="button"
										>
											<span>{number}</span>
											<span className={styles.colors}>
												{colors.map(([hex]) => (
													<span key={hex} style={{ background: hex }} />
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
					{SECTIONS.map(({ key, first, tab }, at) => (
						<button
							aria-current={at === section}
							key={key}
							onClick={() => turnTo(openingOf(first))}
							style={{ borderTopColor: tab }}
							type="button"
						>
							{t(key)}
						</button>
					))}
				</nav>
			</div>
		</dialog>
	);
}
