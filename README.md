# RedThread Server

RedThread Server is the REST API backend for the RedThread blood donation coordination platform. It manages donor profiles, blood donation request lifecycles, 90-day donation cooldown enforcement, role-based access control, unblock appeals, Stripe funding checkout, Resend email notifications, and Gemini AI assistant tooling.

- **Live API:** [https://red-thread-server.vercel.app](https://red-thread-server.vercel.app/)
- **Frontend Client:** [https://red-thread-gamma.vercel.app](https://red-thread-gamma.vercel.app/) (`red-thread`)
- **Runtime:** Node.js + Express 5 + TypeScript + MongoDB

---

## Purpose

The backend provides a secure, stateless API layer that enforces all domain and authorization rules independently of the client:

- Verifies Better Auth JWT/session tokens via `jose` and resolves live user role/status from MongoDB.
- Enforces active-user checks (`requireActiveUser`) and role-based permissions (`donor`, `volunteer`, `admin`) on every protected endpoint.
- Enforces the 90-day post-donation cooldown window before allowing donors to commit to new requests.
- Persists all blood requests, donor commitments, funding records, community feedback, and unblock appeals in MongoDB.

---

## Tech Stack & NPM Packages

| Category | Packages |
| :--- | :--- |
| **HTTP Server & Middleware** | `express` (`5.3.0`), `cors` (`2.8.6`), `dotenv` (`18.0.10`) |
| **Database** | `mongodb` (`7.10.1`) |
| **Authentication / JWT** | `jose` (`6.3.1`) |
| **Payments** | `stripe` (`23.4.0`) |
| **TypeScript & Tooling** | `typescript` (`7.1.2`), `tsx` (`4.23.16`), `@types/express`, `@types/cors`, `@types/node` |

---

## Architecture & Module Structure

```text
red-thread-server/
├── src/
│   ├── config/
│   │   └── db.ts                   # Cached MongoDB connection (serverless-safe)
│   ├── modules/
│   │   ├── ai/                     # Gemini AI assistant & tool execution
│   │   ├── appeals/                # Blocked user unblock appeal submission & admin review
│   │   ├── contact/                # Resend email dispatch & HTML templates
│   │   ├── dashboard/              # Role-specific dashboard metrics & monthly activity
│   │   ├── donation-requests/      # CRUD, public summary, donor commit & status transitions
│   │   ├── donors/                 # Public donor search & authenticated donor profile details
│   │   ├── feedback/               # Public testimonials, user submissions & admin deletion
│   │   ├── funding/                # Stripe Checkout session creation, verification & ledger
│   │   └── users/                  # Profile management, admin user listing, roles & blocking
│   ├── scripts/
│   │   └── seed.ts                 # Idempotent Bangladeshi sample data seeder
│   ├── shared/
│   │   ├── errors/                 # AppError class
│   │   └── middleware/             # Auth, role guards, errorHandler, notFoundHandler
│   ├── app.ts                      # Express app setup, CORS, DB middleware & route mounting
│   └── server.ts                   # Local HTTP server entry point
├── package.json
└── tsconfig.json
```

---

## Role-Based Access Control

- **Donor (`donor`):** Create, edit, and delete own donation requests; update own `inprogress` requests to `done` or `canceled`; donate to pending requests (subject to 90-day cooldown); manage own profile; contribute via Stripe; submit feedback.
- **Volunteer (`volunteer`):** Shared dashboard statistics overview; view and filter all donation requests; update donation status only (restricted from editing or deleting other users' requests).
- **Admin (`admin`):** Full access to all donation requests, user management (filter, search, promote/demote roles, block/unblock), unblock appeal review (`/api/v1/appeals`), and feedback moderation.
- **Blocked Users (`status: "blocked"`):** Blocked from mutating routes via `requireActiveUser`, while retaining read-only access to their own past request history (`/api/v1/donation-requests/my`) and the ability to submit/view an unblock appeal (`/api/v1/appeals`).

---

## API Endpoints

All routes are mounted under `/api/v1`.

### Users (`/api/v1/users`)
- `GET /me` — Get authenticated user's profile (`requireAuth`, `requireActiveUser`)
- `PATCH /me` — Update own profile (`requireAuth`, `requireActiveUser`)
- `GET /` — List/filter/search all users with pagination (`admin` only)
- `PATCH /:id` — Update user details (`admin` only)
- `PATCH /:id/status` — Block or unblock user (`admin` only)
- `PATCH /:id/role` — Change user role (`admin` only)

### Donors (`/api/v1/donors`)
- `GET /search` — Public donor search filtered by blood group, district, and upazila
- `GET /profile` — Donor profile details, 90-day cooldown status, and donation history (`requireAuth`, `requireActiveUser`)

### Donation Requests (`/api/v1/donation-requests`)
- `GET /public` — Public list of `pending` donation requests
- `GET /summary` — Public regional blood demand summary by blood group (with 3-hour urgency flag)
- `GET /my` — Authenticated user's own donation requests (accessible read-only by blocked users)
- `GET /all` — All donation requests with filtering and pagination (`volunteer`, `admin`)
- `GET /:id` — Single donation request details (`requireAuth`, `requireActiveUser`)
- `POST /` — Create a new donation request (`requireAuth`, `requireActiveUser`)
- `PATCH /:id` — Update donation request (`requireAuth`, `requireActiveUser`)
- `PATCH /:id/status` — Update request status (`pending`, `inprogress`, `done`, `canceled`)
- `POST /:id/donate` — Commit as donor to a pending request (checks 90-day cooldown)
- `DELETE /:id` — Delete donation request (`owner` or `admin`)

### Dashboard (`/api/v1/dashboard`)
- `GET /overview` — Role-aware KPIs, recent requests, and monthly activity series

### Funding (`/api/v1/funding`)
- `GET /` — List verified funding records and total BDT (`requireAuth`, `requireActiveUser`)
- `POST /checkout` — Create Stripe Checkout session (`requireAuth`, `requireActiveUser`)
- `POST /verify` — Verify paid Stripe session and record contribution (`requireAuth`, `requireActiveUser`)

### Feedback (`/api/v1/feedback`)
- `GET /public` — Public testimonials for the landing page
- `GET /my` — Authenticated user's submitted feedback
- `GET /all` — All feedback entries (`admin` only)
- `POST /` — Submit feedback linked to a `done` or `canceled` request (`donor`, `volunteer`)
- `DELETE /:id` — Remove feedback (`admin` only)

### Unblock Appeals (`/api/v1/appeals`)
- `POST /` — Submit unblock appeal (`requireAuth`, allowed for blocked users)
- `GET /me` — Get latest appeal status for current user (`requireAuth`)
- `GET /` — List/filter appeals (`admin` only)
- `PATCH /:id` — Approve (unblocks user) or reject appeal with optional admin note (`admin` only)

### Contact & AI (`/api/v1/contact`, `/api/v1/ai`)
- `POST /api/v1/contact` — Send contact message via Resend
- `POST /api/v1/ai/chat` — Role-aware Gemini AI assistant endpoint

---

## MongoDB Collections

- `user` — User accounts, roles, status (`active` / `blocked`), blood group, district, upazila, phone
- `donation_requests` — Blood requests, unit targets, confirmed donors, status, timestamps
- `funds` — Verified Stripe contributions (`sessionId`, `amount`, `currency`, `status`)
- `feedbacks` — Community testimonials linked to completed/canceled requests
- `unblock_appeals` — Blocked account appeals and admin review audit trail

---

## Environment Variables

Create a `.env` file inside `red-thread-server/` with the following variables:

```env
# Server & CORS
PORT=5000
CLIENT_URL=http://localhost:3000

# MongoDB Connection (use MONGODB_URI or username/password)
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/<db>?retryWrites=true&w=majority
MONGO_DB_USERNAME=your_mongodb_username
MONGO_DB_PASSWORD=your_mongodb_password

# Stripe Payments
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key

# Resend Email Service
RESEND_API_KEY=re_your_resend_api_key
RESEND_EMAIL=your_dispatch_recipient_email

# Gemini AI Assistant
GEMINI_API_KEY=your_google_gemini_api_key
```

---

## Local Development & Seeding

1. **Install dependencies:**
   ```bash
   cd red-thread-server
   npm install
   ```

2. **Start development server:**
   ```bash
   npm run dev
   ```
   The API server runs at `http://localhost:5000`.

3. **Seed sample Bangladeshi data (optional, idempotent):**
   ```bash
   npx tsx src/scripts/seed.ts
   ```

4. **Build & type-check:**
   ```bash
   npm run build
   npx tsc --noEmit
   ```

---

## Deployment Notes (Vercel)

- `src/app.ts` initializes `connectDB()` via Express middleware on `/api` requests so serverless cold starts connect cleanly before executing route handlers.
- Set `CLIENT_URL` to a comma-separated list of allowed frontend origins (for example `https://red-thread-gamma.vercel.app,http://localhost:3000`).
- Configure all required environment variables in Vercel Project Settings before deploying.
