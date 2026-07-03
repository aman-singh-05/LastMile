# LastMile Delivery Tracker

A full-stack last-mile logistics platform with role-based access (customer / delivery agent / admin), auto-calculated pricing, zone-based agent assignment, order lifecycle tracking, and email notifications.

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Project Structure](#project-structure)
3. [Setup Guide](#setup-guide)
4. [Environment Variables](#environment-variables)
5. [API Documentation](#api-documentation)
6. [Database Schema](#database-schema)
7. [Rate Calculation Logic](#rate-calculation-logic)

---

## Tech Stack

| Layer      | Technology                          |
|------------|-------------------------------------|
| Runtime    | Node.js (CommonJS)                  |
| Framework  | Express v5                          |
| Database   | MongoDB + Mongoose                  |
| Auth       | JWT (HTTP-only cookies) + bcrypt    |
| Email      | Nodemailer (Gmail SMTP / App Pass)  |
| Frontend   | Vanilla HTML / CSS / JavaScript     |

---

## Project Structure

```
LastMile/
├── backend/
│   ├── server.js                  # Entry point
│   ├── .env.example               # Environment template
│   ├── package.json
│   └── src/
│       ├── app.js                 # Express app, middleware, routes
│       ├── config/
│       │   └── database.js        # MongoDB connection
│       ├── controllers/
│       │   ├── auth.controller.js
│       │   ├── order.controller.js
│       │   ├── zone.controller.js
│       │   └── rateCard.controller.js
│       ├── middlewares/
│       │   └── auth.middlewares.js  # authUser + restrictTo
│       ├── models/
│       │   ├── user.model.js
│       │   ├── order.model.js
│       │   ├── zone.model.js
│       │   ├── rateCard.model.js
│       │   └── blacklist.model.js
│       ├── routes/
│       │   ├── auth.route.js
│       │   ├── order.route.js
│       │   ├── zone.route.js
│       │   └── rateCard.route.js
│       └── services/
│           └── email.service.js   # Nodemailer wrapper
└── frontend/
    ├── index.html                 # Login / Register
    ├── customer.html              # Customer dashboard
    ├── agent.html                 # Agent dashboard
    ├── admin.html                 # Admin panel
    ├── css/
    │   └── style.css
    └── js/
        └── api.js                 # Fetch wrapper + helpers
```

---

## Setup Guide

### Prerequisites

- Node.js >= 18
- MongoDB running locally or a MongoDB Atlas URI
- (Optional) Gmail account with App Password for email notifications

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/your-username/lastmile.git
cd lastmile/backend

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env with your MONGO_URI, JWT_SECRET, EMAIL_USER, EMAIL_PASS

# 4. Start the server
npm run dev        # development (nodemon)
npm start          # production

# 5. Open browser
# http://localhost:3000
```

### Email Setup (optional but recommended)

1. Enable 2-Step Verification on your Google account.
2. Visit https://myaccount.google.com/apppasswords.
3. Generate an App Password for "Mail".
4. Set `EMAIL_USER` and `EMAIL_PASS` in `.env`.

If credentials are not set, the app logs a skip notice and continues without email — it will not crash.

---

## Environment Variables

| Variable    | Required | Description                                  |
|-------------|----------|----------------------------------------------|
| `PORT`      | No       | Server port (default: 3000)                  |
| `NODE_ENV`  | No       | `development` or `production`                |
| `MONGO_URI` | Yes      | MongoDB connection string                    |
| `JWT_SECRET`| Yes      | Secret key for signing JWTs (min 32 chars)   |
| `EMAIL_USER`| No       | Gmail address for sending notifications      |
| `EMAIL_PASS`| No       | Gmail App Password (16 chars, no spaces)     |

---

## API Documentation

All API routes are prefixed with `/api`. Protected routes require a valid JWT either in an HTTP-only cookie (`token`) or `Authorization: Bearer <token>` header.

### Auth — `/api/auth`

| Method | Endpoint           | Access  | Description                          |
|--------|--------------------|---------|--------------------------------------|
| POST   | `/register`        | Public  | Register a new user                  |
| POST   | `/login`           | Public  | Login, sets JWT cookie               |
| GET    | `/logout`          | Private | Blacklist token, clear cookie        |
| GET    | `/get-me`          | Private | Get current user profile             |
| GET    | `/users?role=`     | Admin   | List all users, filter by role       |
| PATCH  | `/assign-zone`     | Admin   | Assign a zone to a delivery agent    |

**POST /register** body:
```json
{ "username": "john", "email": "john@example.com", "password": "secret", "role": "customer" }
```

**PATCH /assign-zone** body:
```json
{ "agentId": "<userId>", "zoneId": "<zoneId>" }
```

---

### Orders — `/api/orders`

All routes require authentication.

| Method | Endpoint                  | Access         | Description                                  |
|--------|---------------------------|----------------|----------------------------------------------|
| POST   | `/estimate`               | Any auth       | Get price estimate before placing order      |
| POST   | `/create`                 | Any auth       | Place an order (admin can pass `customerId`) |
| GET    | `/my-orders`              | Customer       | List customer's own orders                   |
| GET    | `/agent-orders`           | Agent / Admin  | List orders assigned to current agent        |
| GET    | `/all`                    | Admin          | All orders with filters + pagination         |
| GET    | `/:orderId/timeline`      | Owner/Agent/Admin | Full order detail + tracking history      |
| PATCH  | `/:orderId/status`        | Agent / Admin  | Update delivery status                       |
| POST   | `/:orderId/assign`        | Admin          | Assign or auto-assign agent to order         |
| POST   | `/:orderId/reschedule`    | Customer/Admin | Reschedule a failed delivery                 |

**POST /estimate** body:
```json
{
  "pickupPincode": "110001", "dropPincode": "400001",
  "length": 20, "width": 15, "height": 10,
  "actualWeight": 2.5, "orderType": "B2C", "paymentType": "COD"
}
```

**POST /create** body (all fields from estimate + addresses):
```json
{
  "pickupAddress": "123 Main St, Delhi",  "pickupPincode": "110001",
  "dropAddress":   "456 Park Ave, Mumbai", "dropPincode":   "400001",
  "length": 20, "width": 15, "height": 10,
  "actualWeight": 2.5, "orderType": "B2C", "paymentType": "COD"
}
```

**GET /all** query params: `status`, `zoneId`, `agentId`, `page`, `limit`

**PATCH /:orderId/status** body:
```json
{ "status": "Delivered", "note": "Delivered at gate" }
```

**POST /:orderId/assign** body:
```json
{ "autoAssign": true }
// or
{ "agentId": "<userId>" }
```

**POST /:orderId/reschedule** body:
```json
{ "rescheduledDate": "2026-07-10" }
```

Valid status values: `Placed` → `Assigned` → `Picked Up` → `In Transit` → `Out for Delivery` → `Delivered` / `Failed` → `Rescheduled`

---

### Zones — `/api/zones`

| Method | Endpoint          | Access | Description              |
|--------|-------------------|--------|--------------------------|
| GET    | `/`               | Any    | List all zones           |
| POST   | `/create`         | Admin  | Create a zone            |
| PATCH  | `/:zoneId`        | Admin  | Update zone pincodes     |

**POST /create** body:
```json
{ "zoneName": "North Delhi", "pincodes": ["110001","110002","110003"] }
```

---

### Rate Cards — `/api/ratecards`

| Method | Endpoint            | Access | Description                |
|--------|---------------------|--------|----------------------------|
| GET    | `/`                 | Any    | List all rate cards        |
| POST   | `/create`           | Admin  | Create a rate card         |
| PATCH  | `/:rateCardId`      | Admin  | Update rate card pricing   |

**POST /create** body:
```json
{
  "orderType": "B2C",
  "isIntraZone": true,
  "baseWeightKG": 1,
  "baseRate": 50,
  "perKgSurcharge": 10,
  "codSurcharge": 20
}
```

---

## Database Schema

### User
```
_id, username (unique), email (unique), password (hashed),
role: enum['admin','customer','agent'],
assignedZone: ref Zone, timestamps
```

### Zone
```
_id, zoneName (unique), pincodes: [String], timestamps
```

### RateCard
```
_id, orderType: enum['B2B','B2C'],
isIntraZone: Boolean,
baseWeightKG: Number,
baseRate: Number,
perKgSurcharge: Number,
codSurcharge: Number,
timestamps
```

### Order
```
_id,
customer: ref User, agent: ref User,
pickupAddress, pickupPincode, dropAddress, dropPincode,
dimensions: { length, width, height },
actualWeight, chargeableWeight,
orderType: enum['B2B','B2C'],
paymentType: enum['Prepaid','COD'],
totalCharge,
pickupZoneId: ref Zone, dropZoneId: ref Zone,
status: enum['Placed','Assigned','Picked Up','In Transit',
             'Out for Delivery','Delivered','Failed','Rescheduled'],
rescheduledDate: Date,
trackingHistory: [{ status, actor: ref User, note, timestamp }],
timestamps
```

### Blacklist (JWT token blocklist)
```
_id, token (unique), createdAt (TTL index: expires after 24h)
```

---

## Rate Calculation Logic

The pricing engine runs on every order creation and estimate request. No values are hardcoded — all rates are admin-configured via Rate Cards.

### Step 1 — Volumetric Weight

```
volumetricWeight = (length × width × height) / 5000
```

Standard air-cargo divisor of 5000 converts cubic centimetres to kilograms.

### Step 2 — Chargeable Weight

```
chargeableWeight = max(actualWeight, volumetricWeight)
```

The higher of the two weights is billed (standard courier industry practice).

### Step 3 — Zone Detection

The system queries the `Zone` collection to find which zone contains the pickup pincode and which contains the drop pincode. If either pincode is unserviceable (not in any zone), the order is rejected.

```
isIntraZone = (pickupZone._id === dropZone._id)
```

### Step 4 — Rate Card Lookup

A rate card is fetched by matching both `orderType` (B2B or B2C) and `isIntraZone`. This gives four possible cards:

| orderType | isIntraZone | Use case                          |
|-----------|-------------|-----------------------------------|
| B2C       | true        | Consumer parcel, same city        |
| B2C       | false       | Consumer parcel, different city   |
| B2B       | true        | Business cargo, same city         |
| B2B       | false       | Business cargo, different city    |

### Step 5 — Charge Calculation

```
totalCharge = baseRate

if chargeableWeight > baseWeightKG:
    extraWeight = chargeableWeight - baseWeightKG
    totalCharge += ceil(extraWeight) × perKgSurcharge

if paymentType === 'COD':
    totalCharge += codSurcharge
```

Extra weight is ceiled to the next full kg (standard practice). COD surcharge is a flat fee per order, configurable per rate card.
