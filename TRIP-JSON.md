# NORD trip definition (schema version 1)

All trip-specific content lives in JSON, not the frontend or Worker source. The
existing Québec itinerary is `public/trip.json`. A fictional three-day example is
`public/trips/summer-example.json`.

## Create a new trip

1. Copy the example and set its `id` to a new unique slug, e.g. `my-trip` (lowercase letters, numbers and hyphens, up to 64 characters). Never reuse Québec's ID for an unrelated journey.
2. Edit the content and theme. Optionally run `node scripts/validate-trip.mjs path/to/my-trip.json`.
3. Open **Trip dashboard**, authenticate, choose **Upload JSON**, and save the validated definition. Select **Set as default** to show it to companions opening the root website URL. Open any other trip from the dashboard or via `/?trip=my-trip`. No redeployment is needed after the Worker and D1 are configured.
4. To try the dashboard before deployment, download and open the standalone HTML, choose **Local only → Trip dashboard**, and create a local preview password. The demo catalog and password stay in that browser. For actual shared sync and administration, configure the Worker and D1 later.

The two bundled JSON definitions seed the initial catalog. After the first dashboard mutation the D1 catalog becomes authoritative. Existing trip IDs are preserved when editing. New trip links are pinned to a specific trip ID, even if the site default changes. No JSON definitions should contain private information.

## Top-level fields

| Key | Meaning |
| --- | --- |
| schemaVersion | Required, currently 1 |
| id | Required, unique trip slug; must match filename for named trips |
| destination | Required, destination name |
| theme | Required: winter, spring, summer, autumn |
| timeZone | Required, IANA timezone e.g. Asia/Tokyo |
| title, brandSubtitle, tripLabel, clockLabel | Optional display overrides |
| locationSuffix | Optional fallback for Google Maps searches |
| hero | Required object: greeting, heading, eyebrow, route, details (array of strings), image (optional URL). Other hero fields have defaults. |
| days | Required ordered list, 1–60 dates. Each has date (YYYY-MM-DD), label, optional shortLabel, title, previewLabel and previewTime |
| previewRange | Optional object with start and end, e.g. 06:00 and 23:00 |
| locations | Map of named keys to exact destination addresses |
| blocks | Required ordered list of scheduling sections |
| checklist | Array of objects with unique id and label |
| bookings | Array of name, detail, status, highlight (boolean), icon, website (URL) |
| bookingNote | Optional text below booking list |
| credits | Array of rows, each an array of {text, url?} segments |
| departureActivity | Optional activity ID for pre-departure status |

The seasonal palettes use the same layout, dark glass, typography, photo
treatment and category stripes, with different color accents. Use the actual
season/feel of the destination rather than inferring it from the date.

## Activities and scheduling

Days are zero-based: `day: 0` = first listed date. Times accept 24-hour
`"HH:MM"` or integer minutes after midnight. Every section has a unique
`id`, a `day`, and an `items` array. Sections must be in chronological order.
There are two kinds:

- **Fixed section**: omit the section's start/limit; each item has
  `fixed: true`, `start` and `end`. These are protected from time edits and
  reordering (e.g. a booked train). Midnight-spanning activities should be split
  into two items, one per day.
- **Flexible section**: supply the section's `start` and `limit`.
  Its items have `fixed: false` (or omit fixed), `dur` (minutes),
  `min`, optional `max`, all multiples of five. Items run in sequence.
  Free time remains available within that section. Matching nonempty `group`
  values allow sensible built-in reordering; custom activities may be moved
  within the flexible section subject to constraints. Set `removable: true`
  to let users remove it. Set min to zero for skippable duration.
  `showSlack` displays remaining time; `limitNote` explains the cutoff.

Each item requires unique `id` and `name`, plus the appropriate time fields.
Optional fields:

- `type`: transport, dining, stay, logistics, leisure, sightseeing, other.
  Icons and category stripes default from type. Optional icon values include
  bus, walk, food, hotel, spark, bag, ticket, pool, skate, sled, ice, camera,
  landmark.
- `moveScope`: optional `locked`, `group`, `section`, `day`, or `trip`. Flexible dining, sightseeing and leisure default to movable; activities with protected times or essential logistics remain more restricted. Fixed bookings never move.
- `moveBlocks`: optional array of allowed flexible block IDs (including original). Use this to keep activities inside a particular ticketed visit or destination.
- `moveAfter` / `moveBefore`: optional original-section activity IDs that bound the allowable placement, e.g. park admission and collection of belongings.
- `mapRole`: optional `move` for a transportation activity whose place is its destination; `stop` for boarding, waiting, and stationary activities. If absent, the engine infers the role from the activity type, name and previous location. Movement activities appear as clickable route segments, not pins.
- `routeMode`: optional `walk`, `drive`, `bike`, or `none` for street routing.
- `place`: a key in locations or a literal Google Maps destination/address.
  Defaults to its name and locationSuffix.
- `desc`, `subtitle`, `image`, `photoNote`: display text and image URL.
- `secondary`, `secondaryLabel`: additional destination and its label.
- `earliest`: earliest start; `deadline`: latest finish;
  `latestArrival`: latest arrival; `arrivalOffset`: minutes from activity start
  to arrival (e.g. walking time).
- `queue`: protected queue allowance in minutes; min must be at least queue.
  `deadlineMessage`: optional explanation.

Example flexible section:
```json
{
  "id": "old-town",
  "day": 0,
  "start": "10:00",
  "limit": "13:30",
  "showSlack": true,
  "items": [
    {
      "id": "museum",
      "name": "Museum",
      "type": "sightseeing",
      "place": "museum",
      "dur": 90,
      "min": 45,
      "group": "old-town",
      "removable": true
    },
    {
      "id": "lunch",
      "name": "Lunch",
      "type": "dining",
      "dur": 60,
      "min": 30,
      "group": "old-town",
      "removable": true
    }
  ]
}
```

Use licensed, direct HTTPS image URLs (or hosted root-relative assets). A
missing image uses the category palette. Bookings accept clock, bag, ticket,
pin or time icons. Do not insert private booking codes or personal information
in public JSON.

The app validates timetable constraints before loading. Keep stable IDs if
updating a trip already in use, and make sure existing saved edits remain valid;
if restructuring a trip extensively, use a new trip ID and room. The JSON
defines the baseline. D1 stores the shared catalog separately from each room's edits. The schema includes both tables.

## Map configuration

The Map tab uses OpenFreeMap vector tiles (OpenStreetMap data) through Leaflet and MapLibre GL, and FOSSGIS's OSM-based OSRM
street-routing service. The basemap recolors the provider’s vector style using the trip theme (winter, spring, summer or autumn) without changing the data source, geometry, labels or route overlays. Only the style JSON is held in memory for the current session; no offline tile caching or tile prefetching is added. Provide coordinate pairs in **latitude, longitude** order
to locate trip destinations without automatic bulk geocoding. For example:

```json
{
  "mapCoordinates": {
    "hotel": [46.8100, -71.2159],
    "kiosk": [46.812943, -71.205553]
  },
  "mapCenter": {
    "coordinates": [46.8119, -71.2101],
    "zoom": 15
  },
  "mapNote": "Some activities share a site coordinate."
}
```

Map coordinate keys refer to `locations` keys or the same key in an item's
`place`. Optionally set `coordinates: [latitude, longitude]` on an individual
activity to override a shared site. `routeMode` on an activity determines the
incoming street leg: `walk`, `drive`, `bike`, or `none` (e.g. a train or flight
with no applicable street route). Walking is the default except for bus-icon
transportation, which defaults to road travel. A road estimate is NOT a transit
timetable or a guarantee of the bus operator's exact route.

The map starts at the configured mapCenter (Destination); use Fit all to view the full trip. Single-activity pins open a card preview, and tapping the preview opens the itinerary card.

A missing coordinate appears in the activity list with a Locate button, not a
made-up pin. Hosted users can explicitly search for a location through Nominatim
or enter a coordinate manually. Downloaded file previews support manual
coordinates. Coordinates entered for a custom activity sync with its room;
manual location fixes for built-in activities are local until the admin updates
the JSON definition. Same-site stops share a numbered marker; opening that
marker lists every associated activity.

OSM map data attribution and links appear in the app. Public map, geocoding and
routing services are best-effort, require internet access and may be rate limited.
Street responses are cached locally; the app does not store or prefetch tiles itself. The browser handles ordinary HTTP caching. Vector rendering requires WebGL. The app does not draw straight lines as
substitutes for failed street directions. For a widely distributed deployment,
choose suitable infrastructure in accordance with provider usage policies.
The default Québec coordinates are representative venue/street pin locations:
Gare d'autocars and Gare du Palais (Wikipedia), Hilton (GeoNames), Parliament
(Wikipedia), Château Frontenac (Accor), Au 1884 and Hôtel de Glace (SloNomad,
Données Québec), Rue du Petit-Champlain (LatLong.net), Place Royale (Québec
heritage register), Porte Saint-Jean (Commission de toponymie), Place d'Youville
(Wikipedia), Centre Infotouriste (Wikimedia Commons), and Valcartier (Mapcarta/OSM).
Restaurant and shared-resort points are approximate, not exact entrances.

## Automatic missing-transfer review

The engine compares consecutive non-skipped activities when any trip JSON is loaded and when its itinerary is edited. A location change without a movement card produces an **Auto suggested** item before the destination. No suggestions are stored in the trip definition. An estimate is shown when a street route has been obtained. Pending suggestions do not change the schedule; Keep opens a time-budget review and saves a normal movement activity only if its exact placement validates. Remove dismisses the suggestion, not the underlying map connection. Dismissals and accepted transfers synchronize with room state. Unknown coordinates or unavailable street routes are reported instead of inventing a straight-line route.

## Time editing and path verification

Each flexible activity opens a zoomed, horizontally scrollable timeline. Drag its left or right edge in five-minute increments: trimming leaves a dotted Nothing interval without shifting the other activities, while extension stops at adjacent free time and protected limits. Select other clips to focus them; drag a Nothing interval onto a compatible activity within the same flexible section, or tap it to create a new activity in the gap. The optional room-state gaps map stores explicit free intervals before activities. Fixed reservations remain protected, edits are saved atomically, and no D1 migration is needed.

On activity edits the engine recomputes the connection graph and debounces street verification through the shared routing queue. The Verify button explicitly checks the whole trip without loading map tiles. It reports missing coordinates, unavailable routes, unscheduled transfers, and movement durations shorter than verified street estimates. It does not establish a live GPS position or guarantee driving, queue, traffic or weather time.
