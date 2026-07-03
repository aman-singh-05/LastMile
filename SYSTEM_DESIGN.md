# LastMile — System Design Write-up

## Overview

LastMile is a last-mile delivery management platform built on a Node.js/Express backend with MongoDB, serving a vanilla JS frontend. The system handles three user roles (customer, delivery agent, admin) and orchestrates the full delivery lifecycle: order creation with automatic pricing, intelligent agent assignment, real-time status tracking, and customer notifications.

---

## Rate Calculation Engine

The pricing engine is fully data-driven — no rates are hardcoded. All values are stored in the `RateCard` collection and configured by admins at runtime.

**Flow:**

1. **Volumetric weight** is computed as `(L × W × H) / 5000`. This is the standard air-cargo divisor that converts cubic centimetres to an equivalent weight in kilograms.
2. **Chargeable weight** is `max(actualWeight, volumetricWeight)`. Carriers always bill whichever is higher.
3. A **Rate Card** is looked up by two keys: `orderType` (B2B or B2C) and `isIntraZone` (boolean). This produces four independent pricing matrices — intra-B2C, inter-B2C, intra-B2B, inter-B2B — each configurable with its own base rate, per-kg surcharge, and COD surcharge.
4. Charge is computed as `baseRate + ceil(extraKg) × perKgSurcharge + codSurcharge` (COD only). Extra weight is ceiled to the next whole kg, matching industry standards.

A `/orders/estimate` endpoint exposes this engine before order confirmation, letting customers see the full pricing breakdown (volumetric weight, zone type, surcharges) before committing.

---

## Zone Detection Approach

Zones are the core routing primitive. Each `Zone` document holds a `zoneName` and an array of `pincodes`. Detection is a simple pincode lookup:

```js
pickupZone = Zone.findOne({ pincodes: pickupPincode })
dropZone   = Zone.findOne({ pincodes: dropPincode })
isIntraZone = (pickupZone._id === dropZone._id)
```

If either pincode is not found in any zone, the order is rejected as unserviceable. Zone documents are indexed by pincode array membership, keeping lookups fast. Admins can update zone pincodes at any time via `PATCH /api/zones/:zoneId`, and the next order lookup immediately uses the new configuration.

The `pickupZoneId` and `dropZoneId` are persisted on the Order document at creation time. This means the zone snapshot at order creation is preserved in history even if an admin later edits zone boundaries — important for audit integrity.

---

## Auto-Assignment Logic

Auto-assignment resolves a delivery agent without admin intervention. When `autoAssign: true` is sent to `POST /api/orders/:orderId/assign`, the system:

1. Reads the order's `pickupZoneId` (already resolved at order creation).
2. Queries `User` for `role: 'agent'` with `assignedZone === pickupZoneId`.
3. Assigns the first matching agent and sets order status to `Assigned`.

This zone-based model is reliable and free of external dependencies. Admins assign agents to zones via `PATCH /api/auth/assign-zone`. In the current model each agent covers one zone; extending to multi-zone coverage only requires changing `assignedZone` from a single ObjectId to an array.

Manual assignment is also supported: admins can pass an explicit `agentId` to the same endpoint. The controller validates that the target user has `role: 'agent'` before assigning, preventing accidental assignment to customers or admins.

---

## Order Status Lifecycle and Immutable Tracking

Every status change appends an entry to `trackingHistory` — a sub-document array on the Order. Each entry captures:

- `status` — the new state
- `actor` — the user who made the change (agent, admin, or customer)
- `note` — optional free-text reason
- `timestamp` — set automatically by MongoDB

Entries are **never deleted or updated**. The array is append-only in the controller. This gives a full, tamper-evident audit trail of every state the order has passed through and who was responsible.

The status enum enforces a well-defined lifecycle: `Placed → Assigned → Picked Up → In Transit → Out for Delivery → Delivered / Failed → Rescheduled`. Agents can only update orders assigned to them (enforced at controller level); admins can override any order's status.

---

## Failed Delivery Handling

When an agent sets status to `Failed`:

1. The order's `agent` field is set to `null` — the agent is unassigned.
2. A tracking history entry is logged with the failure note.
3. An email notification is dispatched to the customer via the Nodemailer service.

The customer then calls `POST /api/orders/:orderId/reschedule` with a future `rescheduledDate`. The controller validates:
- Only `Failed` orders can be rescheduled.
- The date must be in the future.

On reschedule, status moves to `Rescheduled`, `rescheduledDate` is persisted, and the agent field remains null. The admin then re-assigns an agent (manually or via auto-assign), restarting the delivery attempt. A confirmation email is sent to the customer at each step.

---

## Email Notification Service

Notifications are handled by a thin wrapper around Nodemailer (`src/services/email.service.js`) using Gmail SMTP with an App Password. The service is intentionally non-blocking — if email credentials are absent or sending fails, the error is logged and the HTTP response proceeds normally. This prevents email failures from degrading the core delivery API. Notifications fire on every status transition, including order placement, agent assignment, all delivery updates, failure, and reschedule confirmation.
