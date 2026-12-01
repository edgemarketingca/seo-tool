# EDGE Snapshot (Chrome extension)

Save the Google results page you're looking at, with your EDGE clients found and highlighted, so the SEO tool's **"view the search"** shows exactly what you saw, on whatever page the client is on.

You do the searching yourself, by hand. The extension never searches Google on its own: it only reads the page you have open when you press the button. So there's no automated traffic and nothing for Google to flag.

## Install (once per computer)

1. Unzip this folder somewhere it can stay, e.g. `Documents/edge-snapshot`.
2. In Chrome, go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder.
5. Pin it: click the puzzle-piece icon in Chrome's toolbar, then the pin next to **EDGE Snapshot**.

## Use it

1. Keep **seo.edgemarketing.ca** open in a tab, signed in, with **the client you're reporting on open**. Only that client is looked for and highlighted: in the results, the map pack and the AI Overview (name marked, cited sources outlined). Other clients on the page are left alone. With no client open, every client is looked for.
2. Open the search. For the **neutral city view** a client would see, use the keyword's **See on Google** link in the tool: it's pinned to the keyword's location and opens on the page the client was last seen on. (Google's own "Next" link drops that pin and falls back to your own location.)
3. Go to the page your client is on.
4. Click the **EDGE Snapshot** icon → **Save this Google page**, or press **Alt+Shift+S**.

The client's result gets an orange outline and a "★ Client · position 24 (page 3)" label. The screenshot is taken that way, and the popup tells you:

- which client was found and at what position (counted from the page number: page 3 starts at #21)
- which tracked keyword the search matches
- where Google thinks you are ("Calgary, Alberta – Based on your places", "T4L, Alberta – From your IP address", …)

**Straight into the tool:** if the search is one of the open client's tracked keywords, with the same letters (capitals and extra spaces don't count), and the client is on the page, the rank and this page go straight into that keyword in the EDGE tool. It's the same as the tool's own Chrome check, so the row gets the rank, the history point and its "view the search" page. The popup says "✓ Sent to EDGE: … is now #24".

It is **not** sent when:
- the client isn't on the page. It's saved here, and the keyword's rank is left alone, so a rank you typed in is never replaced with "not found"
- the search isn't the same words as a tracked keyword. Use **Link** in the list if it is the same search
- the keyword is tracked in several locations and Google's location line doesn't say which one. Use **Link**

**Preview** opens any saved page in the EDGE tool as the mini Google page from "view the search": the full page, your client highlighted, every link live. **Shot** shows the screenshot taken at save time.

After linking, share the client's report again (unless it updates itself) so their link shows the new pages.

## Where the snapshots are kept

In this Chrome profile, inside the extension (unlimited storage). Each one holds every result with its position, the map pack, AI Overview, ads, "People also ask", related searches, the location line, the screenshot, and the client and keyword it matched.

- **Export backup (.json)** in the popup downloads all of them. Do this now and then, because removing the extension deletes its storage.
- The popup lists every saved page, shows whether it's been **linked**, and lets you view the screenshot or delete it.

## Linking pages that weren't sent automatically

Press **Link** on the page in the popup, or ask Claude. With seo.edgemarketing.ca open, the tool page can read the saved pages through the extension (`snapshots:list` message, see `bridge.js`). Each one is attached to its client, keyword and location with the tool's own `EDGE_chromeRecord`, the same path the Chrome checks use. The row then gets the rank and the "view the search" page with the client highlighted, and the snapshot is marked **linked** (`snapshots:mark`).

Pages where the client isn't present aren't linked over a rank you've entered by hand unless you say so.
