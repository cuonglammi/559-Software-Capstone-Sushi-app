# Sushi Order Application

Web-based in-restaurant ordering system (Software Capstone). Customers browse a
digital menu and order from their table; Servers manage table sessions; Kitchen
Staff work a live order queue.

## Run it

```bash
npm install
npm start
```

Then open http://localhost:3000.

- **Staff login:** `/login.html` — seeded test accounts: `server01` / `Srvr@123` (Server) and `kitchen01` / `Kitch3n@123` (Kitchen Staff).
- **Server dashboard:** open a table session (guest count + AYCE), see active sessions and their orders, close sessions.
- **Customer menu:** table-specific URL `/t/<tableNumber>` (e.g. `/t/12`) — works only while that table has an active session. Search, filter by category, sort, cart with quantities (1-10) and notes, submit to kitchen.
- **Kitchen queue:** `/kitchen.html` — live queue (auto-refresh), Pending → In Progress → Completed, with validated transitions.
- **Menu management (Servers):** `/menu-admin.html` — full CRUD on menu items: add an item, list and search all items, edit any field, mark sold-out items unavailable, and delete. An item that appears in past orders is archived instead of erased, so order history stays intact; either way it leaves the menu.
- **Profile:** `/profile.html` — view role, update full name, change password (policy enforced).

### Roles

Each staff page and API checks the role on the server. Logged-out visitors
are redirected to login before any staff page is sent. Staff pages live in
`views/`, outside the public static folder, so the guarded routes are the only
way to load them, and they are sent with `Cache-Control: no-store`.

| | Server | Kitchen Staff |
|---|---|---|
| Dashboard, table sessions | ✓ | redirected / 403 |
| Menu management (CRUD) | ✓ | redirected / 403 |
| Kitchen queue, order status | redirected / 403 | ✓ |
| Own profile and password | ✓ | ✓ |

## Tests

One-time setup for the browser tests: `npx playwright install chromium`.

| Command | Suite | Tool |
|---|---|---|
| `npm test` | Unit tests | Vitest |
| `npm run test:api` | API tests | Postman collection run by Newman |
| `npm run test:e2e` | Front end, security and accessibility tests | Playwright + axe-core |
| `npm run test:all` | All of the above | |

The API and Playwright suites each start their own server on a fresh,
throwaway database (`data/api-test.db`, `data/e2e-test.db`), so they never
touch development data. Playwright writes an HTML report to
`playwright-report/` (`npx playwright show-report`); Newman writes JUnit
results to `test-results/api-junit.xml`. The Postman collection can also be
imported into the Postman app: start a fresh server and set `baseUrl`.

Where each planned test case from the Milestone 4 testing plan lives:

| Test cases | File |
|---|---|
| UT-01 to UT-05, menu item validation | `tests/unit/validation.test.js` |
| Role access for every staff page and API (incl. encoded-path bypass), full order flow | `tests/integration/access.test.js` (run by `npm test`) |
| API-01 to API-08, SEC-01 (API), NFR-1/NFR-4/NFR-6 header and error checks, role enforcement (ROLE), menu item CRUD | `tests/api/sushi-api.postman_collection.json` |
| FE-01 to FE-05, role enforcement, FE-06 menu management CRUD | `tests/e2e/functional.spec.js` |
| SEC-01 (UI), SEC-02 | `tests/e2e/security.spec.js` |
| ACC-01 to ACC-04 | `tests/e2e/accessibility.spec.js` |

Not yet automated: SEC-03 (OWASP ZAP scan) and SEC-04 (HTTPS redirect and
Secure cookie), which need the deployed HTTPS environment.

## Stack and design

- **Backend:** Node.js + Express, REST APIs under `/api`.
- **Database:** SQLite via Node's built-in `node:sqlite`, prepared statements
  everywhere (NFR-2). Schema follows the Milestone 4 ERD: `UserAccount`,
  `RestaurantTable`, `TableSession`, `CustomerOrder`, `MenuCategory`,
  `MenuItem`, `OrderItem` (junction). The DB file lives in `data/` and is
  seeded on first start.
- **Auth:** bcrypt-hashed passwords with salt (NFR-3), session regeneration on
  login, HttpOnly/SameSite cookies, 15-minute idle timeout enforced server-side
  (FR-A4, NFR-6).
- **Security:** helmet CSP headers; all dynamic text rendered with
  `textContent`, never HTML injection (NFR-4); HTTPS redirect when deployed
  behind a TLS-terminating proxy such as Render (NFR-5).
- **Accessibility/responsive:** rem-based sizing, labeled controls, visible
  focus, AA-contrast palette, layouts from 320px up (NFR-7 to NFR-9).

## Deployment (Render)

Set `NODE_ENV=production` and `SESSION_SECRET` in Render's environment. The
app listens on `PORT`. For the proposed Render Postgres setup, the SQLite data
layer in `src/db.js` is the single integration point to swap for `pg`.
