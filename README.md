# Hotshot Platform

Direct freight marketplace connecting shippers with dispatchers and drivers — cutting out the broker.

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
- A [Supabase](https://supabase.com) project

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

## Deploy to Vercel

1. Push to GitHub
2. Import the project in [Vercel](https://vercel.com)
3. Set environment variables from `.env.local.example`
4. Deploy
