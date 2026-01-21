# Hotshot Platform

Direct freight marketplace connecting shippers with dispatchers and drivers—cutting out the broker.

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

## Features

### Phase 1 - MVP
- [ ] User registration/auth with role selection
- [ ] Company profiles (shipper companies, trucking companies)
- [ ] Load posting (shippers)
- [ ] Load search with profitability scoring (dispatchers)
- [ ] Load claiming/assignment
- [ ] Basic messaging between parties
- [ ] Driver load acceptance and status updates

### Phase 2 - Core
- [ ] Real-time tracking
- [ ] In-app notifications
- [ ] Document upload (insurance, MC, BOL)
- [ ] Payment integration
- [ ] Rating/review system

### Phase 3 - Growth
- [ ] Mobile apps (iOS/Android)
- [ ] Route optimization with fuel stops
- [ ] Analytics dashboard
- [ ] API for integrations

## Tech Stack

- **Backend:** Python / FastAPI
- **Database:** PostgreSQL
- **Auth:** JWT tokens
- **Frontend:** React (coming)
- **Mobile:** React Native (future)

## Setup

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate  # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload
```

API docs at: http://localhost:8000/docs

## Project Structure

```
backend/
├── app/
│   ├── api/
│   │   ├── routes/         # API endpoints
│   │   └── dependencies.py # Shared dependencies
│   ├── core/
│   │   ├── config.py       # App configuration
│   │   ├── security.py     # Auth helpers
│   │   └── permissions.py  # Role-based access
│   ├── models/             # Database models
│   ├── schemas/            # Pydantic schemas
│   ├── services/           # Business logic
│   └── main.py             # App entry point
├── tests/
└── requirements.txt
```
