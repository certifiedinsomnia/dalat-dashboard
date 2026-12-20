// Pure render functions: trip data (from Firestore) -> HTML strings.
// Kept separate from app.js so rendering can be tested without Firebase.
//
// This is a planning dashboard first: most sections start empty and fill in
// as bookings and decisions land, so every tab has a real empty state that
// says what's waiting and which fields are ready for it. Nothing here
// guesses a date, route, venue, or price.
//
// This file ships in the public shell, so fixed labels stay generic: no
// dates, names, places, or family details. Anything specific comes from
// the trip data itself and only shows after sign-in.

export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? "" : "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const mapsUrl = (query) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(String(query || ""));
const safeUrl = (u) => { try { const x = new URL(String(u)); return x.protocol === "https:" && !x.username && !x.password ? x.href : ""; } catch { return ""; } };
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const text = (v) => (typeof v === "string" ? v.trim() : "");

const copyBtn = (value, label = "Copy") =>
  `<button class="btn" type="button" data-copy="${esc(value)}">${esc(label)}</button>`;
const mapsBtn = (query, label = "Open Maps") =>
  query ? `<a class="btn" href="${esc(mapsUrl(query))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : "";
const codeRow = (label, code) => (text(code) ? `
  <p class="note mt6">${esc(label)}</p>
  <div class="code-row"><span class="code">${esc(code)}</span>${copyBtn(code)}</div>` : "");
const noteList = (notes) => (arr(notes).length
  ? `<div class="group mt6">${arr(notes).map((n) => `<p class="note">${esc(n)}</p>`).join("")}</div>` : "");
// Section heads can carry a stable id so Home's jump buttons land on the
// right section of a long tab instead of always dumping you at the top.
// Ids are code-owned (or index-based), never payload text.
const sectionHead = (title, id = "") => `
  <div class="section-head"${id ? ` id="${esc(id)}"` : ""}><h2>${esc(title)}</h2></div>`;
const TAB_LABELS = { flights: "Flights", stay: "Stay", wedding: "Wedding", explore: "Explore", packing: "Packing" };
// Home jump rows are whole-row buttons (Duy's rule, 18/12/2026: a box that
// looks tappable is tappable across its whole area), not a small button
// parked at the right edge of a dead row. The "Open ›" is a visual
// affordance inside the button, never a separate target.
const rowNav = (tab, anchor, inner, cls = "") => TAB_LABELS[tab]
  ? `<button class="row-nav${cls ? ` ${cls}` : ""}" type="button" data-goto="${tab}"${anchor ? ` data-anchor="${esc(anchor)}"` : ""}>${inner}<span class="row-open" aria-hidden="true">Open ›</span></button>` : "";
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const emptyCard = (message) => `<div class="empty"><p>${esc(message)}</p></div>`;
const kv = (rows) => {
  const real = rows.filter(([, v]) => text(v));
  return real.length
    ? `<div class="kv group mt6">${real.map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join("")}</div>` : "";
};
// A slot is a booking that doesn't exist yet: name it, say what it's
// waiting on, and list the fields already prepared for it. That's more
// useful while planning than a blank tab, and it never pretends to be data.
const slotCard = (slot) => {
  const s = obj(slot);
  return `<article class="card">
    <div class="row"><h3>${esc(s.label || "To book")}</h3><span class="badge">${esc(s.status || "Not booked yet")}</span></div>
    ${text(s.note) ? `<p class="note group mt6">${esc(s.note)}</p>` : ""}
    ${arr(s.fields).length ? `<p class="note mt6">Ready for:</p>
    <ul class="field-list">${arr(s.fields).map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
  </article>`;
};

/* ---------- Countdown (date may honestly not exist yet) ---------- */
// trip.weddingDate is null until the real date is known. A countdown to an
// invented day would look precise and be wrong, so null renders "Date TBD"
// and only a real date ever produces a number. Date-only values
// ("YYYY-MM-DD") count whole calendar days in the phone's own timezone.
export function parseTripDate(value) {
  const v = text(value);
  if (!v) return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
// With a timezone in the payload, "today" means today at the destination,
// so the day count flips at the right midnight even from California.
export function countdownText(dateValue, now = new Date(), timeZone = "") {
  const target = parseTripDate(dateValue);
  if (!target) return "";
  const ymd = (d, tz) => {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
      const [y, m, day] = parts.split("-").map(Number);
      return new Date(y, m - 1, day);
    } catch { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  };
  // A date-only target is already a calendar day; only "now" needs the zone.
  const days = Math.round((new Date(target.getFullYear(), target.getMonth(), target.getDate()) - ymd(now, timeZone)) / 86400000);
  if (days > 1) return `${days} days to go`;
  if (days === 1) return "1 day to go";
  if (days === 0) return "Today";
  return "Date has passed";
}
export const fmtTripDate = (value) => {
  const d = parseTripDate(value);
  return d ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "";
};

/* ---------- Overview ---------- */
// Home is a status page, not a second copy of the tabs (Duy, 18/12/2026).
// It keeps what only lives here -- the countdown, the next step, and the
// milestone titles -- while anything a tab already covers shrinks to a
// title row whose button jumps to that exact section. Notes and milestone
// detail sit in collapsed <details> instead of being deleted, because the
// payload may one day carry a note no tab repeats, and app.js remembers
// which blocks are open across its minute-by-minute re-render.
export function renderHome(data, now = new Date()) {
  const d = obj(data);
  const trip = obj(d.trip);
  const countdown = countdownText(trip.weddingDate, now, trip.timeZone);
  const exact = fmtTripDate(trip.weddingDate);
  const missing = arr(d.missing);
  const milestones = arr(d.milestones).map((item, i) => ({ ...obj(item), _i: i }));
  const flights = obj(d.flights), stay = obj(d.stay), wedding = obj(d.wedding);
  const categories = arr(obj(d.explore).categories), groups = arr(obj(d.packing).groups);
  // Where a missing item should land. The payload may name an anchor
  // outright; otherwise the tab's own "still to plan" section is the honest
  // destination, and a tab with no such section just opens at the top.
  const defaultAnchor = {
    flights: arr(flights.slots).length ? "flights-slots" : "",
    stay: arr(stay.slots).length ? "stay-slots" : "",
    wedding: arr(wedding.questions).length ? "wedding-questions" : "wedding-details",
    explore: categories.length ? "explore-0" : "",
    packing: groups.length ? "packing-0" : "",
  };
  const anchorFor = (m) => (/^[a-z0-9-]+$/i.test(text(m.anchor)) ? text(m.anchor) : defaultAnchor[m.tab] || "");
  // One status line per tab, counted from the data itself so the rows stay
  // true as bookings land. Bookings sit at the top of Flights and Stay, so
  // those rows only carry an anchor while the planning slots are the point.
  const bookings = arr(flights.bookings), stays = arr(stay.stays);
  const places = categories.reduce((n, c) => n + arr(obj(c).places).length, 0);
  const packItems = groups.flatMap((g) => arr(obj(g).items));
  const packed = packItems.filter((i) => obj(i).done).length;
  const sections = [
    ["flights", bookings.length
      ? count(bookings.length, "booking", "bookings") + (arr(flights.slots).length ? ` · ${count(arr(flights.slots).length, "leg", "legs")} still to book` : "")
      : arr(flights.slots).length ? `Not booked yet · ${count(arr(flights.slots).length, "leg", "legs")} to plan` : "Not booked yet",
      bookings.length ? "" : defaultAnchor.flights],
    ["stay", stays.length
      ? count(stays.length, "stay", "stays") + (arr(stay.slots).length ? ` · ${arr(stay.slots).length} still to book` : "")
      : arr(stay.slots).length ? `Nothing booked yet · ${arr(stay.slots).length} to plan` : "Nothing booked yet",
      stays.length ? "" : defaultAnchor.stay],
    ["wedding", [arr(wedding.events).length ? count(arr(wedding.events).length, "event", "events") : "",
      arr(wedding.questions).length ? count(arr(wedding.questions).length, "open question", "open questions") : ""]
      .filter(Boolean).join(" · ") || "Date, venue, your role",
      arr(wedding.events).length ? "wedding-events" : "wedding-details"],
    ["explore", places ? `${count(places, "place", "places")} · ${count(categories.length, "category", "categories")}`
      : categories.length ? `No places yet · ${count(categories.length, "category", "categories")} ready` : "Empty for now",
      defaultAnchor.explore],
    ["packing", packItems.length ? `${packed} of ${packItems.length} packed` : "No list yet", defaultAnchor.packing],
  ];
  const statusBadge = (s) => s === "done" ? `<span class="badge up">Done</span>`
    : s === "waiting" ? `<span class="badge">Waiting</span>` : "";
  const milestoneRow = (m) => {
    const head = `<span class="fold-main">${text(m.when) ? `<span class="when">${esc(m.when)}</span>` : ""}<span class="fold-title">${esc(m.title)}</span></span>${statusBadge(m.status)}`;
    return text(m.detail)
      ? `<details class="milestone fold${m.status === "done" ? " is-done" : ""}" data-key="milestone-${m._i}"><summary>${head}</summary><p class="note fold-body">${esc(m.detail)}</p></details>`
      : `<div class="milestone fold${m.status === "done" ? " is-done" : ""}"><div class="fold-static">${head}</div></div>`;
  };
  // The countdown label usually carries the date already, so repeating it
  // in the line above only wraps the hero. A label with no year in it still
  // gets the exact date.
  const target = parseTripDate(trip.weddingDate);
  const labelCarriesDate = !!(target && text(trip.countdownLabel).includes(String(target.getFullYear())));
  // The next few open milestones are the key dates; the rest of the timeline
  // (later ones, plus anything already done) waits behind one fold.
  const upcoming = milestones.filter((m) => m.status !== "done").slice(0, 3);
  const rest = milestones.filter((m) => !upcoming.includes(m));
  return `
    <div class="card trip-hero">
      <p class="note">${esc(trip.datesLabel || "Dates to be confirmed")}${exact && !labelCarriesDate ? ` · ${esc(exact)}` : ""}</p>
      <p class="countdown">${esc(countdown || "Date TBD")}</p>
      <p class="note">${esc(countdown ? (trip.countdownLabel || "") : (trip.dateTbdNote || "No countdown until the exact date is set."))}</p>
      ${text(trip.summary) || text(trip.travelers) ? `<details class="fold hero-fold" data-key="trip-summary">
        <summary><span class="fold-main"><span class="fold-title">About this trip</span></span></summary>
        <div class="fold-body group">
          ${text(trip.summary) ? `<p>${esc(trip.summary)}</p>` : ""}
          ${text(trip.travelers) ? `<p class="note">${esc(trip.travelers)}</p>` : ""}
        </div>
      </details>` : ""}
    </div>
    ${text(trip.nextStep) ? `${sectionHead("Next step")}
    <article class="card next-step">
      <h3>${esc(trip.nextStep)}</h3>
      ${text(trip.nextStepNote) ? `<p class="note group mt6">${esc(trip.nextStepNote)}</p>` : ""}
    </article>` : ""}
    ${sectionHead("Still missing")}
    ${missing.length ? `<article class="card">
      ${missing.map((item, i) => { const m = obj(item); const tab = text(m.tab); return `<div class="missing-item${i === 0 ? " is-first" : ""}">
        ${TAB_LABELS[tab]
          ? rowNav(tab, anchorFor(m), `<span class="fold-title grow">${esc(m.label)}</span>`)
          : `<div class="fold-static"><h3 class="grow">${esc(m.label)}</h3></div>`}
        ${text(m.note)
          ? `<details class="fold note-fold" data-key="missing-${i}"><summary><span class="note">Note</span></summary><p class="note fold-body">${esc(m.note)}</p></details>`
          : ""}
      </div>`; }).join("")}
    </article>` : emptyCard("Nothing flagged as missing. As plans land, tell Muse and this list shrinks.")}
    ${sectionHead("Planning milestones")}
    ${milestones.length ? `<article class="card">
      ${upcoming.length ? upcoming.map(milestoneRow).join("") : `<p class="note">Every milestone is done.</p>`}
      ${rest.length ? `<details class="milestone fold" data-key="milestones-rest">
        <summary><span class="fold-main"><span class="fold-title">${upcoming.length ? "Later and done" : "All milestones"} (${rest.length})</span></span></summary>
        <div class="fold-body fold-list">${rest.map(milestoneRow).join("")}</div>
      </details>` : ""}
      <p class="note fold-foot">Suggestions, not deadlines. Tell Muse when one is done and it gets ticked off.</p>
    </article>` : emptyCard("No milestones yet.")}
    ${sectionHead("Trip sections")}
    <article class="card">
      ${sections.map(([tab, status, anchor], ri) => rowNav(tab, anchor,
        `<span class="group grow"><span class="row-title">${esc(TAB_LABELS[tab])}</span><span class="note">${esc(status)}</span></span>`,
        `missing-row${ri === 0 ? " is-first" : ""}`)).join("")}
    </article>
    ${text(d.updatedLabel) ? `<p class="note mt6-10">${esc(d.updatedLabel)}</p>` : ""}`;
}

/* ---------- Flights ---------- */
function bookingCard(booking) {
  const b = obj(booking);
  const legs = arr(b.legs).map((leg) => { const l = obj(leg); return `
    <div class="leg">
      <div class="row"><h3>${esc(l.label)}</h3>${text(l.totalTime) ? `<span class="badge">${esc(l.totalTime)}</span>` : ""}</div>
      ${arr(l.segments).map((s) => { const g = obj(s); return `
        <div class="seg"><span class="time">${esc(g.depart)}</span><span class="route"><b>${esc(g.from)}</b> ${esc(g.fromCity)} <span class="arrow">→</span> <b>${esc(g.to)}</b> ${esc(g.toCity)}${text(g.arrive) ? ` · arrives <b>${esc(g.arrive)}</b>` : ""}</span>${text(g.flight) ? `<span class="badge">${esc(g.flight)}</span>` : ""}</div>`; }).join("")}
      ${text(l.layover) ? `<p class="note group mt6">${esc(l.layover)}</p>` : ""}
    </div>`; }).join("");
  const price = money(b.totalCost);
  return `<article class="card">
    <div class="row"><h3>${esc(b.label || b.airline || "Flight booking")}</h3>${text(b.fareClass) ? `<span class="badge brand">${esc(b.fareClass)}</span>` : ""}</div>
    ${text(b.airline) && b.label ? `<p class="note group mt6">${esc(b.airline)}</p>` : ""}
    ${codeRow("Confirmation code", b.confirmation)}
    ${legs}
    ${kv([
      ["Passengers", b.passengers],
      ["Flight total", price ? price + (text(b.costNote) ? ` ${b.costNote}` : "") : ""],
      ["Baggage", b.baggage],
      ["Check-in", b.checkinNote],
      ["Fare policy", b.policyNote],
    ])}
    ${noteList(b.notes)}
    ${safeUrl(b.manageUrl) ? `<div class="row-actions"><a class="btn btn-primary" href="${esc(safeUrl(b.manageUrl))}" target="_blank" rel="noopener noreferrer">Manage booking</a></div>` : ""}
  </article>`;
}
export function renderFlights(data) {
  const f = obj(obj(data).flights);
  const bookings = arr(f.bookings);
  const slots = arr(f.slots);
  return `
    ${bookings.length ? bookings.map(bookingCard).join("")
      : emptyCard(f.emptyNote || "No flights booked yet. When a booking exists, send Muse the confirmation and it lands here with times and codes.")}
    ${slots.length ? `${sectionHead(bookings.length ? "Still to book" : "Legs to plan", "flights-slots")}${slots.map(slotCard).join("")}` : ""}
    ${arr(f.notes).length ? `${sectionHead("Notes", "flights-notes")}<article class="card">${noteList(f.notes)}</article>` : ""}`;
}

/* ---------- Stay ---------- */
function stayCard(stay) {
  const h = obj(stay);
  const price = money(h.price);
  return `<article class="card">
    <div class="row"><h3>${esc(h.name || "Lodging")}</h3>${text(h.city) ? `<span class="badge brand">${esc(h.city)}</span>` : ""}</div>
    ${text(h.address) || text(h.phone) ? `<p class="note group mt6">${[text(h.address), text(h.phone)].filter(Boolean).map(esc).join(" · ")}</p>` : ""}
    ${codeRow("Booking confirmation", h.confirmation)}
    ${kv([
      ["Check-in", h.checkin],
      ["Check-out", [text(h.checkout), text(h.nights)].filter(Boolean).join(" · ")],
      ["Room", h.room],
      ["Amenities", arr(h.amenities).join(" · ")],
      ["Price", price ? price + (text(h.payment) ? ` · ${h.payment}` : "") : text(h.payment)],
      ["Cancellation", h.cancellation],
      ["Deposit", h.deposit],
      ["At check-in", h.checkinReq],
    ])}
    ${noteList(h.notes)}
    ${text(h.address) || text(h.phone) ? `<div class="row-actions">${mapsBtn(h.address)}${text(h.address) ? copyBtn(h.address, "Copy address") : ""}${text(h.phone) ? `<a class="btn" href="tel:${esc(String(h.phone).replace(/[^\d+]/g, ""))}">Call</a>` : ""}</div>` : ""}
  </article>`;
}
export function renderStay(data) {
  const s = obj(obj(data).stay);
  const stays = arr(s.stays);
  const slots = arr(s.slots);
  return `
    ${stays.length ? stays.map(stayCard).join("")
      : emptyCard(s.emptyNote || "Nothing booked yet. Send Muse a booking confirmation and the address, dates, and code land here.")}
    ${slots.length ? `${sectionHead(stays.length ? "Still to book" : "Nights to plan", "stay-slots")}${slots.map(slotCard).join("")}` : ""}
    ${arr(s.notes).length ? `${sectionHead("Notes", "stay-notes")}<article class="card">${noteList(s.notes)}</article>` : ""}`;
}

/* ---------- Wedding ---------- */
// Events carry an `approximate` flag because a wedding site often publishes
// a draft schedule first. The badge stays on every such event until the
// payload says the times are final, so nobody plans around a guess.
const safeHex = (v) => (/^#[0-9a-f]{6}$/i.test(text(v)) ? text(v) : "");
export function renderWedding(data) {
  const d = obj(data);
  const w = obj(d.wedding);
  const trip = obj(d.trip);
  const exact = fmtTripDate(trip.weddingDate);
  const questions = arr(w.questions);
  const schedule = arr(w.schedule);
  const events = arr(w.events);
  const palette = arr(w.palette).filter((c) => safeHex(obj(c).hex));
  const site = safeUrl(w.website);
  const map = safeUrl(w.mapUrl);
  return `
    <article class="card trip-hero" id="wedding-details">
      <p class="note">${esc(w.dateLabel || trip.datesLabel || "Date to be confirmed")}</p>
      <p class="countdown">${esc(exact || "Date TBD")}</p>
      <p class="note">${esc(text(w.venue) || "Venue TBD")}${text(w.venueArea) ? ` · ${esc(w.venueArea)}` : ""}</p>
      ${text(w.venueNote) ? `<p class="note group mt6">${esc(w.venueNote)}</p>` : ""}
      ${kv([
        ["Couple", w.couple],
        ["Address", w.venueAddress],
        ["Attire", w.dressCode],
        ["Gift", w.gift],
        ["RSVP", w.rsvp],
      ])}
      ${palette.length ? `<div class="swatches">${palette.map((c) => { const x = obj(c); return `
        <div class="swatch"><span class="swatch-chip" style="background:${safeHex(x.hex)}"></span><span>${esc(x.name)}</span></div>`; }).join("")}</div>
      ${text(w.paletteNote) ? `<p class="note group mt6">${esc(w.paletteNote)}</p>` : ""}` : ""}
      ${site || map || text(w.venueAddress) ? `<div class="row-actions">
        ${site ? `<a class="btn btn-primary" href="${esc(site)}" target="_blank" rel="noopener noreferrer">${esc(w.websiteLabel || "Wedding website")}</a>` : ""}
        ${map ? `<a class="btn" href="${esc(map)}" target="_blank" rel="noopener noreferrer">Open Maps</a>` : mapsBtn(w.venueAddress)}
        ${text(w.venueAddress) ? copyBtn(w.venueAddress, "Copy address") : ""}
      </div>` : ""}
      ${text(w.websiteNote) ? `<p class="note group mt6">${esc(w.websiteNote)}</p>` : ""}
    </article>
    ${sectionHead("Events", "wedding-events")}
    ${events.length ? `${text(w.eventsNote) ? `<p class="note mt6-10">${esc(w.eventsNote)}</p>` : ""}
    <article class="card">
      ${events.map((e) => { const x = obj(e); return `<div class="milestone">
        <div class="row"><p class="when">${esc([text(x.dateLabel), text(x.time)].filter(Boolean).join(" · "))}</p>${x.approximate ? `<span class="badge warn">Approximate</span>` : ""}</div>
        <h3>${esc(x.title)}</h3>
        ${text(x.venue) || text(x.note) ? `<p class="note group mt6">${[text(x.venue), text(x.note)].filter(Boolean).map(esc).join(" · ")}</p>` : ""}
        ${text(x.address) ? `<p class="note">${esc(x.address)}</p>` : ""}
      </div>`; }).join("")}
    </article>` : emptyCard(w.eventsEmptyNote || "No events yet. They go here once the schedule is shared.")}
    ${arr(w.role).length ? `${sectionHead("Your role", "wedding-role")}
    <article class="card"><div class="day-items">${arr(w.role).map((line) => `<p>${esc(line)}</p>`).join("")}</div></article>` : ""}
    ${sectionHead("Open questions", "wedding-questions")}
    ${questions.length ? `<article class="card">
      ${questions.map((q) => { const x = obj(q); return `<div class="milestone${x.status === "done" ? " is-done" : ""}">
        <h3>${esc(typeof q === "string" ? q : x.question)}</h3>
        ${text(x.note) ? `<p class="note group mt6">${esc(x.note)}</p>` : ""}
      </div>`; }).join("")}
    </article>` : emptyCard("No open questions. Nice.")}
    ${schedule.length ? `${sectionHead("Day-of schedule", "wedding-schedule")}
    <article class="card"><div class="day-items">
      ${schedule.map((i) => { const x = obj(i); return `<p>${text(x.time) ? `<span class="t">${esc(x.time)}</span> · ` : ""}${esc(typeof i === "string" ? i : x.text)}</p>`; }).join("")}
    </div></article>` : ""}
    ${arr(w.notes).length ? `${sectionHead("Notes", "wedding-notes")}<article class="card">${noteList(w.notes)}</article>` : ""}`;
}

/* ---------- Explore ---------- */
function placeCard(place) {
  const p = obj(place);
  const url = safeUrl(p.url);
  return `<article class="card">
    <div class="row"><h3>${esc(p.name)}</h3>${text(p.price) ? `<span class="badge">${esc(p.price)}</span>` : ""}</div>
    <div class="group mt6">
      ${text(p.area) ? `<p class="note">${esc(p.area)}${text(p.drive) ? ` · ${esc(p.drive)}` : ""}</p>` : ""}
      ${text(p.order) ? `<p>${esc(p.order)}</p>` : ""}
      ${text(p.note) ? `<p>${esc(p.note)}</p>` : ""}
      ${text(p.hours) ? `<p class="note">Hours: ${esc(p.hours)}</p>` : ""}
      ${text(p.address) ? `<p class="note">${esc(p.address)}</p>` : ""}
    </div>
    ${text(p.address) || url ? `<div class="row-actions">
      ${text(p.address) ? mapsBtn(p.address) + copyBtn(p.address, "Copy address") : ""}
      ${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Website</a>` : ""}
    </div>` : ""}
  </article>`;
}
export function renderExplore(data) {
  const e = obj(obj(data).explore);
  const categories = arr(e.categories);
  if (!categories.length) return emptyCard(e.emptyNote || "Empty for now. Ask Muse to research, or drop in places people recommend.");
  return `
    ${text(e.emptyNote) && !categories.some((c) => arr(obj(c).places).length) ? `<p class="note mt6-10">${esc(e.emptyNote)}</p>` : ""}
    ${categories.map((cat, i) => { const c = obj(cat); const places = arr(c.places); return `
      ${sectionHead(c.title || "Places", `explore-${i}`)}
      ${text(c.note) ? `<p class="note mt6-10">${esc(c.note)}</p>` : ""}
      ${places.length ? places.map(placeCard).join("") : emptyCard(c.emptyNote || "Nothing here yet.")}`; }).join("")}`;
}

/* ---------- Packing ---------- */
// Check-off state lives in the payload (done: true), same as Charlotte:
// the client is read-only in Firestore, so Muse ticks items through the
// backend when Duy says they're packed. No per-device state to drift.
export function renderPacking(data) {
  const p = obj(obj(data).packing);
  const groups = arr(p.groups);
  const item = (i) => {
    if (typeof i === "string") return `<li>${esc(i)}</li>`;
    const x = obj(i);
    return `<li class="${x.done ? "is-done" : ""}"><b>${esc(x.item)}</b>${text(x.qty) ? ` · ${esc(x.qty)}` : ""}${text(x.note) ? ` <span class="note">(${esc(x.note)})</span>` : ""}</li>`;
  };
  return `
    ${text(p.intro) ? `<article class="card"><p>${esc(p.intro)}</p>
      ${text(p.weatherNote) ? `<p class="note group mt6">${esc(p.weatherNote)}</p>` : ""}</article>` : ""}
    ${groups.length ? groups.map((g, i) => { const x = obj(g); return `
      ${sectionHead(x.title || "Packing", `packing-${i}`)}
      ${text(x.note) ? `<p class="note mt6-10">${esc(x.note)}</p>` : ""}
      ${arr(x.items).length ? `<article class="card"><ul class="check-list">${arr(x.items).map(item).join("")}</ul></article>` : emptyCard("Nothing on this list yet.")}`; }).join("")
      : emptyCard("No packing list yet.")}
    ${arr(p.notes).length ? `${sectionHead("Notes", "packing-notes")}<article class="card">${noteList(p.notes)}</article>` : ""}`;
}

export const TITLES = {
  home: ["Overview", "What's set, what's missing"],
  flights: ["Flights", "Bookings, times, baggage"],
  stay: ["Stay", "Lodging by city"],
  wedding: ["Wedding", "Date, venue, your role"],
  explore: ["Explore", "Food + sights"],
  packing: ["Packing", "Gear, outfit, documents"],
};
export function renderAll(data, now = new Date()) {
  const d = obj(data);
  return {
    home: renderHome(d, now),
    flights: renderFlights(d),
    stay: renderStay(d),
    wedding: renderWedding(d),
    explore: renderExplore(d),
    packing: renderPacking(d),
  };
}
