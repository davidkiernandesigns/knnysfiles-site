# the archive

next.js site for the archive, Kenny Graham's photography (formerly knnysfiles). the name shown on the site is set in `/admin` under site. the repo, worker and database keep the knnysfiles name because renaming them would break deploys and the database binding. motion handles animation, lenis handles smooth scroll. a built-in `/admin` handles the website's content, inquiries, shoots, clients, invoices, money and analytics.

## run

    npm install
    npm run dev

open http://localhost:3000 and http://localhost:3000/admin

`npm run dev` runs the cloudflare bindings locally (a database and photo storage in `.wrangler/state`), so the admin works on your machine. to log in locally, put `ADMIN_PASSWORD=something` in a `.dev.vars` file (see `.dev.vars.example`). that file is gitignored.

## where things live

- `src/content/site.ts`: the starting content and its types. the database is seeded from it the first time the site runs, and the site falls back to it if the database isn't connected. after that, edit content in `/admin`.
- `src/server/`: database, auth, analytics and inquiries code. tables create themselves on first use, so there is no migration step.
- `src/app/admin/` and `src/components/admin/`: the admin screens. api routes are in `src/app/api/admin/`.
- `src/app/media/` and `src/server/media.ts`: store and serve photos uploaded in the admin (database, or r2 if bound), and make smaller copies on request (`?w=`).
- `src/track.ts` and `src/components/Tracker.tsx`: the visitor side of analytics.
- `src/components/SiteImage.tsx`: every image goes through here.
- `src/app/globals.css`: design tokens and styles from figma v3. admin styles are in `src/app/admin/admin.css`.

## the admin

sign in at `/admin` with the password.

- **home**: to-dos with dates, and everything due from the rest of the admin: unanswered inquiries, overdue invoices, late steps, follow-ups, this week's shoots and deliveries.
- **inquiries**: everything from the book a shoot form, with status (new, replied, booked, done, lost), private notes, search and a reply button. each one records where the visitor came from. "book it" turns one into a shoot.
- **shoots**: booked, shot, editing, delivered or canceled, with dates, price, a checklist and the linked invoice.
- **clients**: one page per person with their inquiries, shoots, invoices and payments. inquiries and invoices add people by themselves, matched by email. someone with history can be marked past, not deleted.
- **invoices**: the invoice maker, with the live sheet, print or save as pdf, and "email it".
- **money**: in and out by month, and who still owes. it only keeps track; it never takes payments.
- **website** (was content): the real page sits beside the form and updates while you type. nothing is public until you save, and "undo last save" puts the site back one save. site text, home photo, the instagram link, site colors, about, folders and photos. upload, reorder, rename and delete. photos are shrunk in the browser before upload. changes go live when you hit save.
  - **colors**: four colors (background, text, highlight, buttons) run the whole site. every other shade is mixed from them in `globals.css`, so one change recolors everything. "reset to the original colors" puts back off-black, bone, cobalt and green. the admin itself always keeps the original colors, so a bad pick can't make it unreadable.
- **stats**: visitors, page views, inquiries and conversion, a daily chart, where visitors come from, utm campaigns, folders opened, devices, countries, link clicks. no cookies. a visitor is a daily hash of address and browser, and the address is never stored. your own visits while signed in are left out, and visitors with do not track or global privacy control on are not counted.
- **david kiernan designs**: change requests to david (with photos and urgency), his replies and status, site health, this month's numbers and the care plan. it talks to david's studio os from the server; the browser never sees the key, and only monthly totals leave the site.

tag links for campaigns like `https://knnysfiles.com/?utm_source=instagram&utm_medium=bio&utm_campaign=launch` and they show up in stats and on any inquiry that comes from that visit.

## hosting on cloudflare

this deploys as a cloudflare worker through the opennext adapter. in the cloudflare dashboard, under workers & pages, create a worker from the github repo and use:

- build command: `npx opennextjs-cloudflare build`
- deploy command: `npx opennextjs-cloudflare deploy`
- root directory: `/`
- worker name: `knnysfiles-site`, which has to match `name` in `wrangler.jsonc`

then set up what the admin needs. wrangler creates the database on deploy. if it complains that it doesn't exist, make it once with `npx wrangler d1 create knnysfiles-db` and paste the database_id it prints into wrangler.jsonc.

**photo storage.** uploads work out of the box: photos are resized in the browser (to about 2000px, kept under 1.25 MB each) and saved in the database, then resized again per screen by the `/media` route and cached on cloudflare's network. that is fine for a few hundred photos. for a bigger library, enable r2 on the cloudflare account (free tier, card on file) and add this to `wrangler.jsonc`. the site uses r2 automatically when it's bound:

    "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "knnysfiles-media" }],

and add the admin password as a secret on the worker (dashboard: settings, variables and secrets, or `npx wrangler secret put ADMIN_PASSWORD`). pick a long one. five wrong tries locks an address out for ten minutes.

**david kiernan designs tab.** `STUDIO_URL` is set in `wrangler.jsonc`. add the site key as a secret: `npx wrangler secret put STUDIO_KEY`. the key comes from studio os: websites, this site, "connect studio tab". the site's live address has to be filled in there too, or photos attached to requests are dropped. until the key is set the tab says it isn't connected yet.

**booking emails.** every new inquiry is also emailed to the owner, with reply-to set to the visitor. cloudflare sends it (email routing), free to verified addresses, with no other service or key. to switch it on:

1. the domain is in this cloudflare account, with email routing enabled for it. this replaces any other mail records on the root domain.
2. the owner's address is added as a destination address in email routing, and they click the verification link.
3. in `wrangler.jsonc`, `MAIL_TO` is that address, `MAIL_FROM` is an address on the domain, and the `send_email` line is there.

inquiries are always saved to the database first, so a failed email never loses one. moving the site to another cloudflare account means doing steps 1 and 2 again there.

optional: `INQUIRY_WEBHOOK_URL` as a secret sends a copy of each inquiry to a webhook (slack, zapier, an email service). inquiries are always saved to the database either way.

test the cloudflare runtime locally with `npm run preview`.

## before launch

- open `/admin/website` and replace the bracketed placeholders: email, bio, photo details, folder descriptions. add real photos and covers.
- give every photo a description for screen readers. the editor counts the ones still missing.
- the three accounts (cloudflare, github, domain) should sit under the client, with david added as admin.
