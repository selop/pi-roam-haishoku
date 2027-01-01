/**
 * Closes the booklet by `close`, Pi Roam's own. That goes by the address of the page's history entry, which WebKit, so
 * every browser on an iPhone, no longer tells once the page was loaded anew, as Pi Roam's pages send no referrer: the
 * booklet then counted as closed already and stayed. Written again, the entry has its address.
 */
export function leave(close: () => void): void {
	if (navigation.currentEntry?.url === null) history.replaceState(history.state, "", location.href);
	close();
}
