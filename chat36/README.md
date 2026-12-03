# Chat36 — Anonymous Public Class Chat

Chat36 is a mobile-friendly anonymous public chat web app built for a cloud computing class using **React + Vite**, **Firebase Anonymous Authentication**, **Cloud Firestore**, **Cloud Storage**, **Cloud Functions**, and **Firebase Hosting**.

## Features

- **Public Groups & Default Room (`36-class`)**: Opens directly into **36 Class** with background anonymous sign-in (no name, email, phone, or profile photo). Visitors can create, browse, join, and switch public groups.
- **Anonymous Real-Time Messaging**: Messages appear in order with timestamps, labeled **You** for the sender (persisted via private `users/{uid}/ownedMessages` records across refreshes) and **Anonymous** for everyone else. Zero account IDs are stored in public message documents.
- **Image Sharing**: Supports JPEG, PNG, and WebP up to 5 MB with client-side Canvas EXIF/metadata stripping, random UUID Storage paths (`images/{uuid}.{ext}`), optional captions, lightbox preview, and retry on failure.
- **WhatsApp-Style Polls**:
  - 2–12 choices (add, remove, reorder), question up to 255 chars, `Allow multiple answers` ON by default, optional closing date/time, `"Voter identities are hidden"` notice.
  - Live counts, percentage bars, **View votes** modal with separate **Total voters** and **Total selections** counts, vote changing, withdrawal, and atomic backend transactions (`castVote` Cloud Function).
  - Creator 15-minute question edit window, automatic **Closed** state & server-side late-vote rejection, **Polls** search filter, **Delete for me**, **Delete for everyone**, and first-other-visitor vote notifications (in-app + optional browser push).

## Local Development Setup

### Prerequisites
- Node.js 18+
- Java 17+ (required by Firebase Local Emulator Suite)
- Firebase CLI (`npm install -g firebase-tools`)

### Install & Run Locally
```bash
npm install
cd functions && npm install && cd ..
cp .env.example .env
```

Start the Firebase Emulator Suite in one terminal:
```bash
npm run emulators
```

Start the Vite dev server in a second terminal:
```bash
npm run dev
```

Open `http://localhost:5173`. All traffic automatically connects to the local Auth (`9099`), Firestore (`8080`), Storage (`9199`), and Functions (`5001`) emulators.

## Automated Tests (One-Command Suite)

Generate `package-lock.json` on first install (`npm install` and `cd functions && npm install`), then install Playwright browsers once:
```bash
npx playwright install chromium
```

Run the entire backend security rules + multi-browser E2E test suite against the Firebase Emulators with a single command:
```bash
npm test
```

You can also run them individually while emulators are running:
- `npm run test:rules` — Vitest + `@firebase/rules-unit-testing` verifying ballot privacy, no account IDs in public docs/paths, vote total protection, and Storage MIME/size rules.
- `npm run test:e2e` — Playwright multi-context browser tests covering all 4 app phases.

## Cloud Setup & Billing

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Anonymous**.
3. Create **Cloud Firestore** (Production mode) and **Cloud Storage**.
4. **Billing Note**: Deploying **Cloud Functions (v2)** requires upgrading the Firebase project from the free Spark plan to the **Blaze (pay-as-you-go)** plan. Local development and all automated tests using the Firebase Emulator Suite are completely free.
5. Configure `.firebaserc` with your Firebase project ID.

## CI/CD & Deployment (GitHub Actions)

The workflow in `.github/workflows/ci-cd.yml` runs `npm ci`, `npm run lint`, `npm test`, and `npm run build` on every pull request and push to `main`. Production credentials are isolated to the `deploy` job (`environment: production`), which runs only on `main` after all checks pass, deploys Hosting + Firestore + Storage + Functions, and runs `npm run smoke` against the live URL.

Configure these **GitHub Repository Variables** (`Settings → Secrets and variables → Actions → Variables`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Configure these **GitHub Environment Secrets** (in the `production` environment):
- `FIREBASE_SERVICE_ACCOUNT` — JSON key for Firebase Hosting & deploy permissions
- `GOOGLE_APPLICATION_CREDENTIALS` — Service account JSON path/credentials for `firebase deploy`
