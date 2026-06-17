# TradeAssist

TradeAssist is an AI-assisted receptionist app for small trade businesses — plumbers, electricians, landscapers, builders, and more. This MVP is a local prototype for tradies to manage enquiries, review AI-suggested responses, and track bookings from a mobile app, with a simple customer web enquiry form.

**Note:** This prototype uses mock data only. There is no backend, authentication, or real email/SMS/calendar integration yet.

## Prerequisites

- Node.js 18+
- npm
- [Expo Go](https://expo.dev/go) on your phone (optional)
- iOS Simulator or Android Emulator (optional)

## Setup

```bash
cd /Users/jericho/Projects/TradeAssist
npm install
```

## Run the app

```bash
npm run web
```

## Run AI live playground

1. Copy `.env.example` to `.env` and set `OPENAI_API_KEY`.
2. Run:

```bash
npm run dev:ai
```

3. Open [http://localhost:8091/dev/conversation-playground](http://localhost:8091/dev/conversation-playground)
4. Select `ai_live` mode in the playground.

Or start the dev server and choose a platform:

```bash
npx expo start
```

Then press **`i`** (iOS Simulator), **`a`** (Android), **`w`** (web), or scan the QR code with **Expo Go**.

## First launch

1. Complete the **onboarding** screen with your business profile.
2. Explore the **Home** dashboard for new enquiries, urgent jobs, today's bookings, and pending confirmations.
3. Tap into **Enquiries** or **Bookings** for full lists and detail screens.
4. On an enquiry, review the AI-suggested response and tap **Send Email** or **Send SMS** (mock — shows an alert only).

## Customer web enquiry form

Start with `npm run web`, then open:

| Trade | URL |
|-------|-----|
| Plumber | http://localhost:8081/enquire/plumber |
| Electrician | http://localhost:8081/enquire/electrician |
| Landscaper | http://localhost:8081/enquire/landscaper |
| Builder | http://localhost:8081/enquire/builder |
| Other | http://localhost:8081/enquire/other |

Port may differ — check the terminal output from `expo start`.

Submitted web enquiries are added to the in-app enquiry inbox (in-memory only; resets on reload).

## Project structure

```
app/           Expo Router screens (mobile + web routes)
components/    Reusable UI components
data/          Mock enquiries, customers, bookings, AI responses
store/         Zustand app state
types/         TypeScript types
theme/         React Native Paper theme
utils/         Date formatting helpers
```

## Tech stack

- Expo SDK 54 + React Native + TypeScript
- Expo Router
- React Native Paper
- Zustand
- Mock data (no backend)
- Local AI dev server (`express`, `openai`, `zod`)

## Out of scope (MVP)

- Real email/SMS sending
- Calendar sync
- Authentication
- Supabase / backend
- Persistent storage
- Push notifications
