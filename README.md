# Solo Limo System

Arabic RTL back office for Solo Limo. It uses the existing Supabase project and the website admin account.

## Run locally

1. Run `npm ci`.
2. Copy `.env.example` to `.env.local` and fill in the shared project's URL and public anon key. If the provided local template is already present, edit it directly.
3. Place the website logo at `public/logo.png`. A square PNG of at least 512 × 512 is suitable for the home-screen icon.
4. Run `npm run dev` and open `http://localhost:3001`.

The admin session and existing RLS govern all reads and writes. The app queries the shared database directly. Supabase Realtime refreshes published tables. Browser focus and a 15-second refresh also pick up changes when a table has no Realtime publication. Website isolation also depends on the public website's queries and the shared database's policies, particularly for system bookings assigned to website customers. Validate this against the public website before using real customer records.

Dates in the dashboard use Africa/Cairo. Monthly booked value and report filters use the start date. Cancelled bookings remain visible, and their amounts are excluded from booked value. Collected revenue and customer spend use actual payments converted at each booking's saved exchange rate.

Supabase writes the booking and its finance row as two requests. If finance fails, retry saving in the same form. The form keeps the same booking ID to complete the existing record. If the form was closed, open the booking for editing and save to complete finance. The supplied schema stores extras totals but no selected extra IDs. On edit, the form can retain the saved amounts or replace them with a new selection.

## Test checklist

- Open the app at 360px and on desktop. Check the mobile menu, sticky form actions, and full-screen details and customer dialogs. Confirm the logo is shown on login and in the header, and that the web manifest is served.
- Visit a protected URL signed out. Sign in with an admin and a customer separately. Confirm the customer is signed out. Simulate a profile read error and confirm the browser stays on login without losing the session.
- Make a website booking. Confirm it appears in the back office with the website badge and no edit or cancel controls. Verify order grouping, filtering and customer-code search.
- Create a system customer, then edit their contact information. Confirm an unused customer can be deleted and a customer with bookings cannot.
- Create a system car booking against a website customer and against a system customer. Confirm neither appears publicly and website vehicle availability stays unchanged. Verify airport routing, companion fields, extra and zone pricing, USD exchange rate, manual total and finance.
- Book an apartment and try overlapping dates. Check the Arabic conflict message. Verify third-party finance against the database trigger results and test a back-to-back booking.
- Create an airport service and a hotel request. Verify the end-exclusive dates and allowed statuses. Edit and cancel system bookings and verify no system record is ever saved as pending.
- Check dashboard totals, source splits and the date-filtered CSV against known EGP and USD bookings.
