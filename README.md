# Hotshot Platform

Hotshot Platforms is designed to be a comprehensive freight procurement app that also is supposed to serve as a real-time navigation app, almost mimicking a "Uber Eats" app that meets "Google Maps" for trucking. It is almost like a route-centered "load board", an online marketplace that connects freight brokers and shippers with motor carriers to buy and sell transportation capacity, with the gig-economy efficiency of DoorDash.

## Authors

- Aiden Ha (fgb7vf)
- Jaylen Anderson (bsc4mv)
- Vien Pham (bfb9jf)

## Deployed Link: [hotshot-platform.vercel.app](https://hotshot-platform.vercel.app/)


## The Model

```
Traditional:  Shipper → Broker (15-20% cut) → Dispatcher → Driver
Hotshot:      Shipper → Platform (5-8% fee) → Dispatcher → Driver
```

## User Roles

| Role | Description |
|------|-------------|
| **Shipper** | Posts loads, needs freight moved, pays for delivery |
| **Dispatcher** | Manages drivers, claims loads, negotiates rates |
| **Driver** | Hauls freight, updates delivery status |
| **Admin** | Platform management |

## Tech Stack

- **Frontend:** React / Next.js App Router / Tailwind CSS
- **Backend:** Next.js API Routes (serverless)
- **Database:** PostgreSQL (Supabase)
- **Auth:** JWT tokens (custom implementation)
- **Hosting:** Vercel

## Getting Started

### Prerequisites

- Node.js 18+
- Environmental Variables

### Setup

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```

2. Copy the environment file and fill in your Supabase credentials:
   ```bash
   cp .env.local.example .env.local
   ```

3. Run the database migration in your Supabase SQL editor:
   - Open `supabase/migrations/001_initial_schema.sql`
   - Execute it in your Supabase project's SQL editor

4. Start the development server:
   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000)


## Test Accounts

- Shipper: shipper@test.com / password123
- Dispatcher: dispatcher@test.com / password123
- Driver: driver1@test.com / password123

## Usage Instructions

Use one of the test accounts above to log in and move through the platform as a shipper, dispatcher, or driver. Each role has a different dashboard experience and a different part of the load lifecycle.

### Shipper: Post a Load

1. Open the Hotshot Platform website.
2. Log in with `shipper@test.com` and password `password123`.
3. Go to **Post Load**.
4. Enter the required load information:
   - Origin State: `TX`
   - Destination State: `CA`
   - Pickup Date: any valid future date
   - Weight: `10000`
   - Trailer Type Required: `Any`
   - Rate Offered: `1500.00`
5. Submit the load.
6. Confirm the load is posted and appears in the system with an ID, such as `HS-SEED0003`.
7. Go to the profile section.
8. Upload a custom avatar image.
9. Fill out the bio section and click **Save**.
10. Refresh the page to confirm the profile changes persist.
11. Log out.

After the shipper posts a load, it becomes visible to dispatchers in the available loads list.

### Dispatcher: Claim and Assign a Load

1. Log in with `dispatcher@test.com` and password `password123`.
2. Go to **Available Loads**.
3. Search for the posted load using:
   - Origin State: `TX`
   - Destination State: `CA`
   - Min Rate: `1500`
4. Confirm the posted load appears in the search results.
5. Click **Claim Load** on the top matching result.
6. Go to **Company Loads**.
7. Find the claimed load and click **Assign Driver**.
8. Select **Marcus Johnson** with email `driver1@test.com`.
9. Save the assignment.
10. Log out.

After the dispatcher claims and assigns the load, the selected driver can view it from their assigned loads page.

### Driver: Accept and Complete a Load

1. Log in with `driver1@test.com` and password `password123`.
2. Go to **View Assigned Loads**.
3. Open the assigned load.
4. Click **Accept Load**.
5. Click **Start Pickup**.
6. Click **Mark Picked Up**.
7. Click **Mark In Transit**.
8. Click **Mark Delivered**.
9. Confirm the final status message says: `Load delivered. Nice work!`

The driver workflow moves the load through the full delivery lifecycle from assigned to delivered.

### Messaging

Dispatchers and drivers can also message each other inside the app. Use the messaging feature to communicate about assigned loads, delivery progress, pickup details, or other load-specific updates.


## Project Structure

```
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/                # API Routes (serverless)
│   │   │   ├── auth/           # Registration, login, token refresh
│   │   │   ├── loads/          # Load CRUD, search, claim, assign
│   │   │   ├── users/          # User profiles, drivers, location
│   │   │   └── messages/       # Load messaging
│   │   ├── (auth)/             # Auth pages (login, register)
│   │   └── (dashboard)/        # Protected pages
│   │       ├── dashboard/      # Role-based dashboard
│   │       ├── loads/          # Load management
│   │       └── messages/       # Messaging
│   ├── components/             # React components
│   │   ├── ui/                 # Reusable UI (Button, Input, Card)
│   │   ├── auth/               # Auth context provider
│   │   ├── layout/             # Navbar, layout
│   │   └── loads/              # Load-specific components
│   ├── lib/                    # Shared utilities
│   │   ├── supabase/           # Supabase client setup
│   │   ├── auth.ts             # JWT & password utilities
│   │   ├── api-client.ts       # Frontend API client
│   │   └── constants.ts        # Roles, permissions, status maps
│   └── types/                  # TypeScript types
│       └── database.ts         # Database & API types
├── supabase/
│   └── migrations/             # SQL migrations
├── hotshot-platform/
│   └── backend/                # Legacy Python/FastAPI backend
└── public/                     # Static assets
```

## API Endpoints

### Auth
- `POST /api/auth/register` - Register user with role
- `POST /api/auth/login` - Login, returns JWT tokens
- `POST /api/auth/refresh` - Refresh access token

### Loads
- `POST /api/loads` - Create load (shipper)
- `POST /api/loads/:id/post` - Publish draft load (shipper)
- `GET /api/loads/my-loads` - Shipper's loads
- `GET /api/loads/available` - Available loads (dispatcher)
- `POST /api/loads/claim` - Claim load (dispatcher)
- `POST /api/loads/assign` - Assign driver (dispatcher)
- `GET /api/loads/assigned` - Driver's assigned loads
- `POST /api/loads/:id/accept` - Accept assignment (driver)
- `POST /api/loads/update-status` - Update load status (driver)

### Users
- `GET /api/users/me` - Current user profile
- `GET /api/users/drivers` - Company drivers (dispatcher)
- `POST /api/users/drivers` - Add driver (dispatcher)
- `POST /api/users/location` - Update location (driver)

### Messages
- `POST /api/messages` - Send message on a load
- `GET /api/messages?load_id=x` - Get load messages
- `GET /api/messages/unread` - Unread messages

## Deployments to Vercel

1. Ask owners for access to vercel organization
2. Clone project and Make Changes
3. Commit and Push Changes
4. Auto re-deploy from Pull Requests.
