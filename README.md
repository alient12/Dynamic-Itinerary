# NORD. — reusable travel companion

A mobile-first, plain HTML/CSS/JavaScript trip companion. The original January 4–5, 2027 Québec trip is the default, now loaded from JSON. No frontend framework or Google Maps API key needed.

## Trip dashboard

Open **Local only / Sync → Trip dashboard** (also linked in the footer). The downloaded HTML offers a browser-only preview: create a local preview password on first use, upload/edit/remove JSON, and choose the default trip. Those test changes stay in that browser. The preview password is not production authentication.

After deployment, the exact same dashboard is protected by a server-side `ADMIN_PASSWORD` Worker secret (a strong, unique password, at least 12 characters). The Worker refuses administrative requests unless the secret is configured and correct; it does not put the password in public files or browser storage. Configure Cloudflare rate limiting for `/api/admin` for an internet-facing deployment. The dashboard stores a revisioned trip catalog in D1, including the active default, so changes go live without redeploying. New visitors to the plain root URL get the selected default; invitation links containing a trip ID keep opening that specific trip. Existing open pages reload to receive updated definitions. Definitions are public itinerary data; do not put private tickets, access codes or personal details in them.

The original Québec trip and fictional summer example are initially available. Upload a new JSON or paste it in the editor; choose **Set as default**. You can edit its JSON or remove a non-default trip. Removing a definition does not delete its existing shared-room edits, but its trip will no longer load unless a definition with that same ID is uploaded again. Keep IDs stable when editing an existing trip. Large structural edits may invalidate old personal schedules, so use a new ID if you are replacing an itinerary extensively.

Use **Download AI skill** in the unlocked dashboard to save `nord-itinerary-json.zip`, the self-contained itinerary-generation skill with schema reference, research instructions, example and executable validator. The ZIP is embedded at build time, so downloading it does not require a server or AI account. To refresh the bundled skill in a later build, replace `src/nord-itinerary-json.zip` with its updated, validated export and rebuild the HTML. The bundle contains generic instructions and a fictional example, not shared-room data or credentials.

The catalog is limited to 30 trips, 500 KB per JSON, and 950 KB in total. The original public files are bundled seed definitions; the saved D1 catalog becomes authoritative after the first dashboard change. For the JSON schema, see **TRIP-JSON.md**. The default page is fetched through `/api/config` and named trips through `/api/config?trip=my-trip`.

## Quick preview
Open `public/index.html` in a modern browser. The entire itinerary, time simulation, edit controls, checklist and map links work without a server. Browser storage normally persists local changes; some browsers restrict local-file storage. Shared sync requires the deployed HTTPS Worker. The hero and scenic cards use Wikimedia photos when online, with self-contained CSS fallbacks. Scenic cards blend a full-card blurred version of the same image into a softly masked sharper image on the right, with a contrast tint behind text. A frosted pinned masthead keeps the time and day controls visible while the timeline scrolls beneath.

## Deploy to Cloudflare (Workers + D1)

Upgrading an existing installation: redeploy the entire updated project (including public/trip.json, model-core.mjs and Worker), keeping the same D1 ID. Run the updated idempotent schema.sql to add the trip_catalog table; previous trip room data is preserved. New invitation links explicitly include the trip ID.
You need a Cloudflare account and Node.js (22+; npm/npx). Run the following in the unzipped project directory:

1. Sign in:
   ```sh
   npx wrangler login
   ```
2. Create the database:
   ```sh
   npx wrangler d1 create quebec-trip
   ```
3. Copy the returned database ID into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`. Keep the binding name `DB` and database name `quebec-trip`. If you already have a D1 database with that name, use its existing ID rather than creating a duplicate.
4. Run the schema remotely (safe to rerun because it uses CREATE TABLE IF NOT EXISTS):
   ```sh
   npx wrangler d1 execute quebec-trip --remote --file=./schema.sql
   ```
5. Set a strong, unique admin password as a Worker secret (never put it in wrangler.toml or GitHub):
   ```sh
   npx wrangler secret put ADMIN_PASSWORD
   ```
   Deploy:
   ```sh
   npx wrangler deploy
   ```
   Open the HTTPS workers.dev URL printed by Wrangler. The Worker serves the frontend, /api/config, /api/admin and /api/trip on the same origin.
6. Tap **Local only** (top right), then **Create shared trip**. Tap **Share invitation** or **Copy link**. Open that exact private invitation on the second device; it automatically joins the trip. Alternatively, paste it into the Join field on the deployed site. A secret 256-bit key is generated in the browser, stored locally, and shared as a URL fragment. It is not in the server URL; the API uses an Authorization header and D1 stores its SHA-256 digest, not the raw key.
7. Tick a checklist item on phone A. With phone B open and online it should appear within about 10 seconds. Change a duration to test synchronized scheduling. Do not share the private link publicly: it grants full edit access to whoever has it. There is no separate account login. If concurrent changes conflict, each device keeps its local edits until you explicitly choose which version wins.

For iPhone, Safari → Share → Add to Home Screen. Android Chrome → menu → Add to Home screen where supported. A service worker caches the app shell on the HTTPS deployment; after first online load, the itinerary works offline, with pending data in local storage. Google Maps, external photo, and sharing require connectivity. Reconnect before travel to ensure shared edits have synchronized.

## How to use
- **Map**: seasonal OpenFreeMap vector map (using OpenStreetMap data) with grouped venue pins, live/passed states, day filters, street transfer paths and travel estimates. The map opens at the destination by default; Fit all reveals the full route. Tap a pin to preview its activity, then tap the preview to jump to the itinerary; tap a route for distance and estimated travel time. Routes are supplied by FOSSGIS OSRM and cached locally. OpenFreeMap vector tiles, Leaflet/MapLibre libraries and routing need internet. The basemap needs WebGL. No direct OSM Foundation raster tile requests or bulk tile downloads are made. Browser HTTP caching is left intact; only calculated route data is saved in local storage. Missing coordinates can be entered manually; the hosted website also supports explicit address search. See TRIP-JSON.md.
- **Continuous itinerary** shows all days in order. Scroll into the next day and its day selector activates automatically. Tap a day button to jump smoothly to its section.
- **Right now** follows the configured destination timezone, regardless of phone timezone. Opening the itinerary brings the current (or next, during a gap) activity below the sticky masthead; changing the preview time does the same. Tap the live strip to smoothly glide to the relevant activity without rebuilding the same-day timeline. The explicit jump uses a short animation in reduced-motion mode; automatic navigation respects reduced motion. The live clock does not move the scroll position while browsing. **Preview time** simulates a date and time without changing the plan.
- **Drag to reorder:** pull the six-dot grip on a historic stop, tubing card or custom activity directly into its new position. The insertion line indicates the target, and the list automatically scrolls when the drag approaches the screen edges. Tap the grip to access the keyboard-friendly position menu. Built-in activities remain restricted to compatible groups. Custom activities can be independently placed before or after any activity in their flexible scheduling section, including another custom activity, subject to deadline validation. The Overview ⋯ menu also offers Move activity for custom items.
- **Time** opens a whole-section duration editor; change several activities before saving. The app shifts the downstream timeline automatically. It blocks changes that violate a section deadline, the Au 1884 closing/ticket-sales limits, fixed bus times and boarding buffers. Château Frontenac and Au 1884 are separate activities. Default: Château 35 min (minimum 20), Au 1884 75 min (minimum 75: 60 min queue plus 15 min boarding/ride). The combined default stays 110 min. Old saved plans upgrade automatically, preserving the former combined duration, order and completion overrides. The D1 table does not change; redeploy the whole project and refresh both devices.
- Optional pool, skating and other optional items can be set to zero. Zero-duration activities remain visible as compact skipped cards; tap Time to restore them. Fixed departures cannot be edited.
- Text-only cards use a shared deep-indigo base with subdued Japanese-pigment-inspired category bands and diagonal accents. Select a custom activity type when adding it, or edit its type later from Details. Existing custom items without a type default to Sightseeing. Photo cards retain their scenic styling.
- **Overview** supports horizontal swipes (mouse or touch) in either direction to reveal Remove for optional activities; tap the action and confirm. The ⋯ menu provides an alternative, and Manage restores removed activities. Legacy hidden items are visible again rather than deleted. Tap + to add an activity with a duration, optional map location, and insertion point. If there is insufficient time, the editor shows the remaining shortfall and upcoming, unstarted activities within the same flexible section, their times and available reductions. Use −/+ to reclaim or restore five-minute increments, then commit the new activity and all reductions together. Fixed bookings, boarding buffers and minimum durations stay protected. A different insertion point may be necessary if local timing constraints cannot be met. Completion is still automatic unless overridden by a checkmark.
- **Checklist**: tap + to create a custom item, swipe left or right to reveal Remove (or use the ⋯ menu), and Manage to restore removed items (including their checkmarks). All changes synchronize via D1.
- **Bookings** contains reservation summaries and official website links, not ticket QR codes; keep originals on both phones.
- Google Maps buttons use a destination search (no API key) and open the Google Maps app if the browser/device routes the link there, otherwise the website. Valcartier individual slides share the resort map pin.
- If your bus or shuttle timing changes, update the trip JSON, not just a flexible duration. The actual shuttle pickup address on your voucher takes precedence.
- All durations are planning estimates. Reordering historic activities may change walking distance; maps show destinations, not optimized routes. If weather, queues or transport delays exceed the allowances, skip optional stops or adjust the plan.

## Testing
```sh
node --test test/*.test.mjs
```
Tests exercise schedule validity, queue protection, reordering, browser UI rendering logic in a mocked DOM, and the Worker API using an in-memory SQLite adapter for D1. The included test/local-server.mjs provides a local mock at http://127.0.0.1:8787 (in-memory data is lost on restart). A full browser visual test and a production D1 deployment were not performed in the creation environment.

For an authenticated local mock, set ADMIN_PASSWORD in the environment before launching test/local-server.mjs. This is a disposable in-memory test only.

For real Cloudflare local development:
```sh
npx wrangler d1 execute quebec-trip --local --file=./schema.sql
npx wrangler dev
```

## Files
- public/index.html — standalone mobile website (model embedded to work directly from a file).
- public/trip.json — default Québec trip definition.
- public/trips/summer-example.json — fictional three-day example.
- model-core.mjs — reusable schedule and validation shared with the Worker.
- model.mjs — default model wrapper.
- src/ — HTML template and frontend logic.
- scripts/build.mjs — regenerates standalone HTML with the default JSON embedded.
- scripts/validate-trip.mjs — checks JSON and default schedule.
- TRIP-JSON.md — trip configuration reference.
- worker.mjs — Worker API and revision-based conflict protection.
- catalog.mjs — revisioned trip definitions, default selection and shared catalog validation.
- schema.sql — D1 trip rooms and trip catalog tables.
- wrangler.toml — Worker assets and D1 binding.
- public/sw.js — offline app-shell cache.
- test/ — model, UI-logic and database adapter tests.

If you modify the frontend, model-core.mjs or the default JSON, run `node scripts/build.mjs` to regenerate public/index.html. Prefer the dashboard to adding trip files manually. The two seed definitions are embedded into standalone HTML at build time. Use a fresh invitation or reset invalid local plans when changing schedule schema. For public high-traffic deployments, consider Cloudflare rate limits for /api/trip; rooms remain in D1 until you delete them. The tool stores only schedule state and checklists, not names or payment/ticket information.

Photo credits are accessible within the website. The hero is Wilfredo Rodríguez, Château Frontenac at blue hour in winter (CC0). The scenic previews include Dufferin ice slide (Wilfredo Rodríguez, CC BY-SA 4.0), Petit-Champlain and Parliament (Matias Garabedian, CC BY-SA 2.0), Ice Hotel (Simon Desmarais, CC BY-SA 2.0), and representative snow tubing (NativeForeigner, CC BY-SA 3.0; not a specific Valcartier ride). The Château winter exterior is Bernard Gagnon (CC BY-SA 3.0); Hilton reception, pool, evening skating and Valcartier skating trail use externally linked photographs from Meet Québec City, Indigenous Tourism Québec, Québec City tourism (Yves Tessier) and Valcartier respectively. See in-app credits. Photos are styled with crops/tints. External images may be unavailable offline or if source URLs change.

Docs: https://developers.cloudflare.com/d1/get-started/ and https://developers.cloudflare.com/workers/static-assets/binding/
