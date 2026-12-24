# Aretē — Project TODO

A living checklist for everything left to build, fix, and ship.
Check off items as you complete them.

---

## 🔧 1. Finish In-Progress Features
> These are half-done — the database columns or models exist but aren't wired up yet.

- [x] **Wire `exercise_template_id` into workout logging**
  - [x] Update `POST /api/workouts` to accept and save `exercise_template_id` per exercise
  - [x] Update `PUT/PATCH /api/workouts/<id>` to save `exercise_template_id` on edit
  - [x] Update WorkoutLog frontend component to send `exercise_template_id` when an exercise from the library is selected

- [x] **Wire `order` into exercises and sets when saving**
  - [x] Update `POST /api/workouts` to save `order` on each exercise and set
  - [x] Update `PUT/PATCH /api/workouts/<id>` to persist order on edit
  - [x] Update WorkoutLog frontend to send `order` index for each exercise and set

- [x] **Bodyweight Log — backend**
  - [x] Add `GET /api/bodyweight` — return all entries for current user (newest first)
  - [x] Add `POST /api/bodyweight` — log a new weight entry
  - [x] Add `DELETE /api/bodyweight/<id>` — remove an entry

- [x] **Bodyweight Log — frontend**
  - [x] Add bodyweight logging form to Profile screen (navigates to BodyweightScreen)
  - [x] Add bodyweight progress chart (react-native-gifted-charts LineChart)
  - [x] Auto-update `User.bodyweight` snapshot whenever a new entry is logged

- [x] **Personal Records — backend**
  - [x] On `POST /api/workouts`, after saving sets, compute and upsert PRs (`max_weight`, `estimated_1rm`, `max_reps`) for each exercise
  - [x] Add `GET /api/personal-records` — return all PRs for the current user
  - [x] Add `GET /api/personal-records/<exercise_template_id>` — PRs for one exercise

- [x] **Personal Records — frontend**
  - [x] Show "New PR! 🏆" alert after saving a workout when records are broken
  - [x] Display PRs on the Exercise Detail stats tab (future: swap computed stats for cached PersonalRecord table)

---

## 📊 2. Analytics & Progress Tracking
> Charts and stats to make the app genuinely useful for tracking progress.

- [x] **Dashboard charts**
  - [x] Weekly volume chart (total lbs lifted per week, line or bar)
  - [x] Workout frequency heatmap or bar chart (workouts per week)
  - [x] "Last 7 days" summary card (workouts completed, total volume, total sets)

- [x] **Exercise progress charts** (Exercise Detail screen — Stats tab)
  - [x] Estimated 1RM over time (line chart)
  - [x] Max weight over time (line chart)

- [x] **Bodyweight chart**
  - [x] Weight over time line chart on the bodyweight screen

- [x] **Apply lbs / kg unit preference throughout**
  - [x] `weight_unit` is stored on `User` and read from AuthContext
  - [x] Apply unit label in WorkoutLog column header
  - [x] Apply unit label in WorkoutDetails set display
  - [x] Apply conversion in ExerciseDetail stats, history, and charts
  - [x] Apply conversion in DashboardScreen volume pills and Progress tab

---

## 💪 3. In-Workout Experience
> Features that improve the actual workout logging flow.

- [x] **Workout timer**
  - [x] Auto-start elapsed timer when WorkoutLog opens
  - [x] Display formatted duration (e.g. "42 min") during logging
  - [x] Save duration automatically on submit

- [x] **Rest timer between sets**
  - [x] Tap a set row to start a countdown rest timer
  - [x] Configurable rest duration (default 90s)
  - [x] Vibrate / alert when rest is complete

- [x] **Set type support**
  - [x] Add set type selector per set: Normal / Warmup / Drop Set / To Failure
  - [x] Send `set_type` to backend (column added in future migration)
  - [x] Display set type labels in WorkoutDetails and ExerciseDetail history

- [x] **Drag-to-reorder exercises in workout log**
  - [x] Long-press an exercise name to enter drag mode and reorder exercises
  - [x] Update the `order` field on each exercise when the list is reordered
  - [x] Use `react-native-draggable-flatlist` (already compatible with the gesture handler setup)

- [x] **Drag-to-reorder exercises when creating a template or routine**
  - [x] Long-press an exercise row in `CreateRoutineScreen` to drag and reorder it
  - [x] Long-press an exercise row in `TemplateDetailScreen` to drag and reorder it
  - [x] Persist the updated order when saving the template / routine day

- [x] **Create workout template button missing**
  - [x] Add a "New Template" button to the Exercises screen so users can create a standalone template without going through a routine
  - [x] Navigates to a blank `TemplateDetailScreen` (or a dedicated create flow) with an empty exercise list


- [x] **Workout details visual polish**
  - [x] Add a summary bar showing total exercises, total sets, and total volume for the workout
  - [x] Render each exercise as a card (matching the workout log form style) instead of a plain text block
  - [x] Style each set row inside the card consistently with the log form (set number badge, reps, weight columns)

- [x] **Workout settings panel in log form**
  - [x] Add a settings/gear section at the top of the WorkoutLog form for session-level preferences
  - [x] Toggle: auto-start rest timer when a set is checked off
  - [x] Toggle: vibrate on rest timer complete (vs. silent)

- [x] **Cardio workout support**
  - [x] Add a "Cardio" exercise type to the workout log (alongside strength sets)
  - [x] Cardio entries track: activity (Run / Bike / Row / etc.), duration (minutes), distance, and optional intensity (pace or watts)
  - [x] Add `exercise_type` column (`strength` / `cardio`) to the Exercise model
  - [x] Update `POST /api/workouts` and `PUT/PATCH /api/workouts/<id>` to accept cardio entries
  - [x] Show cardio rows in WorkoutDetails and ExerciseDetail history (distance + duration instead of reps/weight)
  - [x] Add cardio stats to Exercise Detail screen (total distance, avg pace over time)

- [x] **GPS cardio tracking — complete setup**
  > `GPSCardioScreen.tsx` exists and the "Track Activity" button is wired on DashboardScreen, but the screen requires a custom dev build (`npx expo run:ios` / `npx expo run:android`). It does **not** work in Expo Go because `react-native-maps` and `expo-location` in background mode are unavailable there.
  - [x] Run `npx expo run:ios` / `npx expo run:android` to get GPS + maps working in development
  - [x] Verify live location tracking, pace display, and route polyline rendering on a real device
  - [x] Confirm the saved workout appears correctly in WorkoutDetails with distance, duration, and route map

---

## 👤 4. Profile & Settings
> Completing the profile and settings areas.

- [x] **Settings screen**
  - [x] Unit toggle: lbs ↔ kg
  - [x] Default rest timer duration
  - [x] Account section: change password link, logout button
  - [x] App version display

- [x] **Profile picture upload**
  - [x] Use `expo-image-picker` to select a photo
  - [x] Upload to backend (add `POST /api/me/avatar` endpoint or store base64)
  - [x] Display profile picture on ProfileScreen and DashboardScreen

- [x] **Profile stats summary**
  - [x] Total workouts, total volume lifted, longest streak on ProfileScreen

- [x] **Personal records tab on Profile**
  - [x] Add a "Records" section to ProfileScreen listing all-time bests per exercise
  - [x] Wire `GET /api/personal-records` (already exists) into the Profile screen UI

- [ ] **Social login — complete Google setup** (Facebook dropped 2026-11-02: removed from the app, and the backend already refuses it)
  > Apple Sign-In works end-to-end. Google and Facebook buttons exist in `SocialAuthButtons.tsx` and the backend endpoint (`POST /api/auth/social`) is built, but Google/Facebook buttons currently show a "Coming Soon" alert because `EXPO_PUBLIC_GOOGLE_CLIENT_ID` and `EXPO_PUBLIC_FACEBOOK_APP_ID` are not configured.
  - [x] Set up a Google OAuth client ID (Google Cloud Console) and add `EXPO_PUBLIC_GOOGLE_CLIENT_ID` to `.env`
  - [x] Wire `@react-native-google-signin/google-signin` in the frontend to get the ID token and pass it to `/api/auth/social`
  - [ ] Test full sign-in flow for each provider on a real iOS and Android device

- [ ] **Save preferences to the account, not only the phone** (found 2026-10-28, after launch)
  > Weekly goal, accent color and the profile frame live only in AsyncStorage (`${WEEKLY_GOAL_KEY}_${userId}`, `${KEY_ACCENT}_${userId}`, `${PROFILE_FRAME_RANK_KEY}_${userId}`). Signing out and back in keeps them, but deleting the app or moving to a new phone resets them to defaults. Losing a frame earned on Greek Rank feels like losing progress. Weight unit already lives on the server and survives.
  - [ ] Decide which keys move: at least the weekly workout and distance goals, accent, profile frame; probably home streak type, RPE toggle, GPS distance unit. Device-only on purpose (leave local): reminders, notification toggles, GPS keep-screen-on, widget snapshot, tokens
  - [ ] One `User.preferences` JSON column (plus migration) rather than a column per setting, validated in `schemas.py` against an allowed-keys list
  - [ ] `GET`/`PATCH /api/me/preferences` (`@jwt_required()`), or fold them into the existing `/api/me` payload
  - [ ] App: write to the server whenever a setting changes (keep AsyncStorage as the fast local copy), and at sign-in load the server copy before `loadAccentForUser` runs; a missing server value keeps whatever is on the phone, so existing users don't lose settings on the first sync
  - [ ] Tests: backend route + guardrail; app sync on change and restore after a fresh install (empty AsyncStorage)

---

## ⭐ Pre-Launch Features
> Features identified as important pre-launch gaps compared to top fitness apps (Strong, Hevy, Fitbod). Prioritised by impact.

### 1. Plate Calculator
> Pure-frontend utility — no backend changes needed.

- [x] **Utility function** (`utils/plateCalc.ts`)
  - [x] `plateCalc(targetWeight, barWeight, availablePlates[])` — returns array of `{ plate, count }` pairs sorted heaviest to lightest per side
  - [x] Default plate set: 45, 35, 25, 10, 5, 2.5 lb (or 20, 15, 10, 5, 2.5, 1.25 kg)
  - [x] Handle edge cases: weight below bar weight (show "just the bar"), remainder that can't be loaded exactly (show nearest loadable + note)
  - [x] Respect user's `weight_unit` preference throughout

- [x] **Trigger — weight input icon** (`components/workout/SetRow.tsx`)
  - [x] Show a small barbell icon button adjacent to the weight `TextInput` when the field has a non-empty value
  - [x] Icon only appears on strength sets (not cardio rows)
  - [x] Tapping the icon opens the plate calculator modal pre-filled with the current weight value
  - [x] Accept `onOpenPlateCalc(weight: string) => void` prop; pass current `set.weight`

- [x] **PlateCalculatorModal** (`components/PlateCalculatorModal.tsx`) — bottom sheet modal
  - [x] **Bar diagram** — visual representation of a loaded barbell:
    - Horizontal bar rod drawn across the full width
    - Plate rectangles rendered on each side, largest plates tallest and closest to center, decreasing outward
    - Each plate rectangle labelled with its weight
    - Use standard plate colours: 45=red, 35=yellow, 25=green, 10=white/grey, 5=blue, 2.5=black
  - [x] **Bar selector** — segmented toggle at the top: Standard (45 lb) · Short (35 lb) · EZ Bar (20 lb) · No Bar (0 lb)
    - Selecting a bar updates the diagram instantly
    - Persist last-used bar selection to AsyncStorage (`plate_calc_bar`)
  - [x] **Available plates toggle** — grid of plate chips below the diagram
    - Each chip shows the plate weight; tap to toggle on/off (greyed out = not available)
    - Calculator only uses toggled-on plates
    - Persist per-user plate availability to AsyncStorage (`plate_calc_plates`)
  - [x] **Text summary** — below the diagram: "2 × 45 · 1 × 25 · 1 × 5 per side" (or "Just the bar" / "Cannot be loaded exactly — nearest: X lb")
  - [x] Close button or tap-outside to dismiss

---

### 2. Apple Health / Google Fit Integration
> Writes workout sessions to the system health app after each save.

- [x] **iOS — HealthKit** (`utils/healthKit.ts`)
  - [x] Install `react-native-health` (compatible with EAS build)
  - [x] Request `HKWorkoutTypeIdentifier` write permission on first use
  - [x] On workout save: write a workout session (type: strength training or cardio, start/end time, estimated calories)
  - [x] Handle permission denied gracefully (no crash, no repeat prompt)

- [x] **Android — Health Connect** (`utils/healthConnect.ts`)
  - [x] Install `react-native-health-connect`
  - [x] Request exercise session write permission
  - [x] On workout save: write `ExerciseSession` record with start/end time and exercise type
  - [x] Handle permission denied gracefully

- [x] **Settings toggle** (`screens/ProfileTab/SettingsScreen.tsx`)
  - [x] Add "Sync to Apple Health" (iOS) / "Sync to Health Connect" (Android) toggle
  - [x] Persist preference to AsyncStorage (`health_sync_enabled`)
  - [x] Only write to health app when toggle is on

---

### 3. Per-Exercise Notes
> Users need to record cues, pain notes, or reminders per exercise — not just per workout.
> **Frontend is already built** — `ExerciseEntry.notes` exists in types, `ExerciseBlock` renders the inline `TextInput`, and `onUpdateNotes` is wired in WorkoutLog. Only the backend persistence is missing.

- [x] **Backend**
  - [x] Add `notes` (Text, nullable) column to `Exercise` model (`models.py`)
  - [x] Generate and apply migration
  - [x] Update `POST /api/workouts` to read and save `notes` from each exercise entry in the payload
  - [x] Update `PATCH /api/workouts/<id>` to persist exercise notes on edit
  - [x] Include `notes` in `GET /api/workouts/<id>` response per exercise (`Exercise.to_dict()`)

- [x] **Frontend — logging** (`components/workout/ExerciseBlock.tsx`)
  - [x] Notes icon in exercise 3-dot menu ("Add Notes") expands an inline `TextInput`
  - [x] `notes` field on `ExerciseEntry` type; `onUpdateNotes` wired through WorkoutLog → ExerciseBlock

- [x] **Frontend — display**
  - [x] Send `notes` per exercise in the workout submit payload (`WorkoutLog` submit handler)
  - [x] Show exercise note in WorkoutDetails if present (italic, below exercise name)
  - [x] Show exercise note in ExerciseDetail session history if present

---

### 4. Onboarding Flow
> First-run experience to capture goals, walk through key features, and optionally generate a starter routine via AI. Critical for 7-day retention.

- [x] **OnboardingScreen** (`screens/Auth/OnboardingScreen.tsx`)
  - [x] Step 1 — Goal: chip selector (chat UI)
  - [x] Step 2 — Experience: Beginner / Intermediate / Advanced
  - [x] Step 3 — Weekly frequency: days per week picker
  - [x] Step 4 — Optional AI routine: calls `POST /api/ai/generate`; "Skip" bypasses

- [x] **Feature tutorial** (`screens/Auth/OnboardingTutorialScreen.tsx`)
  - [x] 6 slides with icon, title, body text
  - [x] Dot pagination indicator at the bottom; Next to advance
  - [x] "Skip" visible on every slide; "Get Started" replaces "Next" on the last slide
  - [x] Skip and Get Started set `onboarding_complete = 'true'` and navigate to AppTabs

- [x] **Persistence**
  - [x] Store `onboarding_complete`, `user_goal`, `user_experience`, `user_days_per_week` in AsyncStorage
  - [x] Pre-populate AI generation defaults via `coach_settings` key (already used in TrainingScreen)

- [x] **Navigation gate** (`navigation/RootNav.tsx`)
  - [x] On first login, if `onboarding_complete` is not set, show OnboardingScreen before AppTabs
  - [x] After goal steps complete, show OnboardingTutorialScreen
  - [x] On complete or skip, set `onboarding_complete = 'true'` and navigate to AppTabs

---

### 5. Workout Share Image
> Branded card users can post to Instagram / X after a workout. High viral potential, low effort.

- [x] **Install** `react-native-view-shot` + `expo-sharing`

- [x] **WorkoutShareCard component** (`components/WorkoutShareCard.tsx`)
  - [x] Styled card: Aretē branding, workout name, date, volume, top 3 exercises, PR badge if any PRs set
  - [x] Always dark card with theme accent color for stats and accent bar

- [x] **Share button on WorkoutSummaryScreen**
  - [x] Add "Share Workout" button below "View Full Details"
  - [x] Tap: capture `WorkoutShareCard` with `react-native-view-shot` → open native share sheet via `expo-sharing`
  - [x] Brief loading state while capturing

---

### 6. Data Export (CSV)
> Lets users download their full workout history — builds trust and removes "data lock-in" concern.

- [x] **Backend** (`routes/workout_routes.py`)
  - [x] Add `GET /api/workouts/export` — `@jwt_required()`
  - [x] Returns CSV: `date, workout_name, duration_min, exercise_name, set_number, set_type, reps, weight, volume` — one row per set
  - [x] Response headers: `Content-Type: text/csv`, `Content-Disposition: attachment; filename="workouts.csv"`

- [x] **Frontend** (`screens/ProfileTab/SettingsScreen.tsx`)
  - [x] Add "Export Data" row in the account section of Settings
  - [x] Tap: fetch `/api/workouts/export`, write to file via `expo-file-system`, open share sheet via `expo-sharing`
  - [x] Show activity indicator while downloading; toast on error

---

### 7. Apple Watch Connectivity
> Native watchOS companion app for logging and tracking workouts from the wrist, synced live with the iPhone app. Requires a separate watchOS target and EAS build — not available in Expo Go.

**Phase 1 — heart rate via HealthKit (done, needs device verification).** No watchOS target, no Swift, no `WCSession`: the Watch records via its own Workout app and writes to Apple Health, and Aretē reads avg/max bpm back at save time. Any wearable that writes to Health works, not just an Apple Watch.

- [x] Replace `react-native-health` with `@kingstinct/react-native-healthkit` — the old library is an old-arch bridge module, dead under RN 0.83's bridgeless-only runtime, which is why `HEALTH_SYNC_ENABLED` was false
- [x] `Workout.avg_heart_rate` / `max_heart_rate` columns + migration `o3p4q5r6s7t8`, schema validation, POST/PATCH wiring
- [x] `utils/heartRate.ts` pure aggregation + `utils/heartRateSync.ts` post-save PATCH
- [x] Heart rate row on the workout detail summary card
- [ ] **Verify on device** — EAS build → TestFlight → confirm the Settings Health toggle grants permission and a watch-recorded workout shows bpm. Nothing below this line is worth starting until this passes
- [ ] Android heart rate: Health Connect exposes it too; mirror `heartRateSync.ts` in `healthConnect.ts`
- [ ] Show HR on the workout summary + share card, and consider an HR zone breakdown

**Phase 2 — native watch app (not started).** Everything below needs a Mac (Xcode + watchOS simulator) or a very slow blind EAS loop, plus a real Watch for `HKWorkoutSession` behaviour the simulator can't reproduce.

- [ ] **Watch app scaffolding**
  - [ ] Add a watchOS target (evaluate RN watch-connectivity libraries vs. a native SwiftUI watch app) via EAS build config
  - [ ] Minimal watch UI: current exercise name, current set (weight/reps), rest timer, Complete Set button
- [ ] **iPhone ↔ Watch sync**
  - [ ] Bridge `WorkoutSessionContext` (active exercise, sets, rest timer state) to the watch over `WCSession`
  - [ ] Sets completed on the watch push back into the phone's live session and save through the existing `POST /api/workouts` flow — no separate backend endpoint needed
  - [ ] Rest timer start/pause/remaining stays in sync in both directions
- [ ] **Standalone watch actions**
  - [ ] Complete Set / Skip Set / Start Rest Timer directly from the watch
  - [ ] Haptic tap on rest timer completion
- [ ] **Heart rate (stretch)**
  - [ ] Read live heart rate from the watch during a workout; store avg/max HR on the saved workout (new column + migration)

---

## 🔒 5. Security & Production Readiness
> Required before real users are on the app.

- [x] **CORS lockdown**
  > Right now the Flask backend accepts requests from *any* website or app. Once deployed, a bad actor could build a site that calls your API using a logged-in user's credentials from their browser. Locking CORS to your app's production domain means only your Expo app (and your own domains) can talk to the backend.
  - [x] Replace `CORS(app)` (allows all origins) with a whitelist of your production domain(s) via `CORS_ORIGINS` env var

- [x] **Rate limiting**
  > Without rate limiting, an attacker can try thousands of username/password combinations per second against `/api/login` until they get in (a "brute force" attack). `flask-limiter` adds a simple rule like "max 10 login attempts per minute per IP", making brute force attacks impractical.
  - [x] Add `flask-limiter` to `POST /api/login` and `POST /api/signup` to prevent brute force

- [x] **JWT token expiry + refresh flow**
  > Currently, a JWT token lives forever — if someone steals a token (from a compromised device or a network intercept), they have permanent access to that user's account. Short-lived access tokens (e.g. 15 min) limit the damage window. The refresh token silently gets a new access token in the background so the user never has to log in again during normal use.
  - [x] Set `JWT_ACCESS_TOKEN_EXPIRES` in Flask config (e.g. 15 min)
  - [x] Add `POST /api/refresh` endpoint using a refresh token
  - [x] On the frontend, detect 401 responses and silently refresh the token before retrying

- [x] **Centralised error handling**
  > Without this, Flask crashes return raw Python tracebacks (leaking internal file paths and library versions to anyone who can see the response), and inconsistent error shapes make the frontend harder to handle. A single `@app.errorhandler` ensures every error returns clean `{ "message": "..." }` JSON. Structured logging lets you search and alert on errors in production (e.g. via Sentry) instead of tailing raw logs.
  - [x] Add `@app.errorhandler` for 400, 401, 404, 500 in Flask returning consistent JSON
  - [x] Replace all bare `except Exception` blocks with specific exception types
  - [x] Add structured logging (Python `logging` module or Sentry)

- [x] **Frontend error handling**
  > If an API call fails silently, the user just sees a blank screen or stale data with no explanation. A React error boundary catches JavaScript crashes and shows a friendly recovery screen instead of a white crash. Network error toasts tell the user "something went wrong, try again" so they don't think the app is broken. Token expiry handling automatically boots the user to the login screen if their session can't be renewed.
  - [x] Add a top-level React error boundary component
  - [x] Add network error toasts (show a banner when API calls fail)
  - [x] Handle token expiry on the frontend — redirect to login if refresh fails

- [x] **Pagination**
  > Without pagination, `GET /api/workouts` fetches every workout a user has ever logged in one request. After a year of daily use that could be 300+ workouts with all their exercises and sets — slow to load, heavy on the server, and a bad experience on slow connections. Pagination loads a small page at a time and fetches more as the user scrolls.
  - [x] Add `?page=` and `?per_page=` params to `GET /api/workouts`
  - [x] Update ProfileScreen and DashboardScreen to paginate workout history

- [x] **Server-side premium enforcement (post-launch)** (built 2026-10-13, off until `PREMIUM_ENFORCED`; see §21 Phase 4)
  > Premium is currently enforced only on the client: `is_pro = True` is hardcoded in `stats_routes.py` `strength_score`, so the API serves premium fields (greek score breakdown, big6, muscle groups) to any authenticated request. Decision (2026-06-12): launch iOS-only with client gating (PurchaseContext fails closed — no key / Android → not premium), do real enforcement after launch.
  - [x] Add `is_premium` (Boolean, default False) to `User` + migration
  - [x] `POST /api/webhooks/revenuecat` — verify the `Authorization` header against a `REVENUECAT_WEBHOOK_SECRET` env var; set `user.is_premium` from `INITIAL_PURCHASE` / `RENEWAL` / `EXPIRATION` / `CANCELLATION` events (`app_user_id` = our user id, set via `Purchases.logIn`)
  - [x] Configure the webhook URL + secret in the RevenueCat dashboard (2026-10-14: test event answered 200; both secrets set on Railway)
  - [x] Replace `is_pro = True` in `strength_score` with `user.is_premium`
  - [x] Reverted 2026-10-19: `strength_score` is ungated again, so enforcement covers only the AI routes. The gate would have emptied StrengthScoreScreen's locked per-lift preview and PersonalRecordsScreen's rank badges for free accounts, both of which read `big6`/`supplemental`. `TestScoresStayOpenWhenEnforced` in `tests/test_premium.py` pins this.
  - [ ] *(Open question, owner may revisit)* Gate the score breakdown on the server after all? Today a modified client can read its own lift breakdown without paying, as with the other ungated stats routes. Re-gating means first making both screens show placeholders when the fields are missing (the free preview would then show sample numbers, not the user's own), then restoring the `has_premium` check and flipping that test.

- [x] **Per-set payload validation on workout routes** (done 2026-11-09)
  > `WorkoutSchema` types `exercises` as a bare `fields.List(fields.Dict())`, so **nothing inside an exercise or a set is validated** — arbitrary JSON goes straight into typed columns. This directly caused the 2026-09-10 production incident: a decimal `reps` value (Integer column) stayed a float in memory because SQLAlchemy doesn't coerce on assignment, `int()`-truncated in the max_reps PR lookup, matched no set, and a bare `next()` raised `StopIteration` — a 500 that rolled the whole workout back and silently lost the user's session (18 crashes over the visible 7-day log window, likely months in reality). Fixed in `6d70fc8` by coercing `reps` at all four assignment sites, but that hardens **one field**; the same class of bug is still open for every other set field.
  - [x] Every field inside an exercise and a set is checked in `schemas.py` (`_validate_exercises`): ids are whole numbers (a list there was an unhashable-type 500), `exercise_type` is strength, cardio or duration (lowercased), the name fits `Exercise.name` (250), notes and the polyline are text, `set_type` is N/W/D/F (empty reads as N), RPE 1 to 10, reps 0 to 10,000, and `intensity` joins the finite-and-bounded number checks
  - [x] Not nested Marshmallow schemas as first planned: `_Base` excludes unknown keys, so a nested schema would have silently dropped every field it didn't model (`best_efforts`, `route_segments`, `negative_split` and whatever comes next). The validator checks in place and writes the normalised value back, as `_set_number` already did
  - [x] Failure mode: junk is a 400 naming the field ("exercise 1 set 2 rpe must be between 1 and 10"); a safe value is converted, never refused (a decimal reps or RPE is rounded, a numeric string read, an empty string is unset), so payloads queued offline by older builds still save. A queued workout the server does refuse is kept on Home, never deleted (`offlineQueue.ts`, §22)
  - [x] `_coerce_reps` is gone: the schema hands the routes an int or None
  - [x] Routines: `days` are checked the same way (`_validate_days`): label text up to `RoutineDay.label`'s 100 (the day label input now caps at 100 too), `workout_template_id` a whole number, `exercise_template_ids` a list of ids, `programming` a list of objects. Template `programming` is capped at 200 rows
  - [x] Tests: `tests/test_payload_validation.py`, written failing first (33 of 38 failed before, several as 500s)

- [ ] **Railway static volume shadows git-tracked static files**
  > Found 2026-07-29 while fixing the Privacy Policy/Terms 404 bug. Railway has a persistent volume mounted at `/app/static` (for `static/avatars/` and `static/progress_photos/`, so uploads survive redeploys), but mounting it at the whole `static/` directory instead of just those two subfolders means it shadows every other git-tracked static asset that isn't already present on the volume — a new file committed under `src/static/` will silently 404 in production even though it's correctly in the deployed image. `legal_routes.py`'s `/privacy`/`/terms` dodge this entirely by rendering in-memory strings instead of reading from disk, but any *future* static file (or a fix that reverts to `send_from_directory`) will hit this again.
  - [ ] Reconfigure the Railway volume to mount only at `/app/static/avatars` and `/app/static/progress_photos` instead of the whole `static/` directory, so git-tracked static files stop being shadowed
  - [ ] Confirm existing uploaded avatars/progress photos on the current volume still resolve correctly after remounting (path contents should carry over since the subpaths are unchanged)

---

## 📱 6. App Store / Play Store Submission
> Everything needed to actually submit to Apple and Google.

- [x] **App assets**
  - [x] Design and export app icon (1024×1024 for iOS, 512×512 for Android)
  - [x] Design splash screen
  - [x] Add all required icon sizes via Expo config

- [x] **app.json / app.config.js**
  - [x] Set proper `bundleIdentifier` (iOS) and `package` (Android)
  - [x] Set `version` and `buildNumber` / `versionCode`
  - [x] Declare required permissions (only what's actually needed)
  - [x] Set `scheme` for deep linking

- [x] **EAS Build setup**
  - [x] Install and configure EAS CLI (`npm install -g eas-cli`)
  - [x] Run `eas build:configure`
  - [x] Set up build profiles for preview and production
  - [x] Test a production build on a real device

- [x] **Legal requirements (both stores require these)**
  - [x] Write and host a Privacy Policy (what data is collected and why)
  - [x] Write Terms of Service
  - [x] Link to both in the Settings screen and in store listing

- [ ] **Store listings**
  - [ ] Write App Store description (short + long)
  - [ ] Write Play Store description
  - [ ] Prepare screenshots (iPhone 6.9", iPhone 6.5", Android tablet)
  - [ ] Choose category (Health & Fitness) and age rating

- [x] **Backend hosting**
  - [x] Deploy Flask backend to a cloud host (Railway, Render, Fly.io, etc.)
  - [x] Set up PostgreSQL in production (not SQLite)
  - [x] Set `DATABASE_URL`, `JWT_SECRET_KEY` as environment secrets
  - [x] Point `EXPO_PUBLIC_API_URL` to the live backend URL

---

## 🤖 7. AI Coach
> AI-powered workout generation based on user preferences.

- [x] **Coach Settings UI** (Training tab in Exercises screen)
  - [x] Days per week selector (1–7)
  - [x] Training goal chips (Hypertrophy / Strength / Endurance / General)
  - [x] Experience level chips (Beginner / Intermediate / Advanced)
  - [x] Settings persist to AsyncStorage

- [x] **AI generation backend** (`POST /api/ai/generate`)
  - [x] Calls Claude Haiku to generate structured routine or template JSON
  - [x] Matches exercise names to ExerciseTemplate IDs
  - [x] Creates routine (with days + templates) or standalone template

- [x] **Improve AI generation**
  - [x] Let user preview the generated routine before saving
  - [x] Allow regeneration / manual edits before confirm
  - [x] Add ANTHROPIC_API_KEY setup instructions to README

---

## 💪 8. Strength Score
> Percentile-based strength ranking that tells users where they rank among all lifters. Pro feature.

- [x] **Add gender to User model**
  - [x] Add `gender` column (`'male'` | `'female'` | `null`) to `User` in `models.py`
  - [x] Generate and apply migration
  - [x] Add gender field to `SettingsScreen` (Male / Female / Prefer not to say) — required to see strength score
  - [x] `PATCH /api/me` to save gender

- [x] **Strength standards data** (`src/utils/strength_standards.py`)
  - [x] Percentile lookup tables for all major exercises (male + female), based on bodyweight ratio
  - [x] Big 6: Squat, Bench Press, Deadlift, Overhead Press, Barbell Row, Pull-up
  - [x] All other tracked lifts: Front Squat, Sumo Deadlift, Romanian Deadlift, Incline Bench, Close Grip Bench, Power Clean, Hip Thrust, Dumbbell Bench, Dumbbell Row, Dips, etc.
  - [x] Epley 1RM estimation formula: `weight × (1 + reps / 30)`
  - [x] Percentile interpolation function given a bodyweight ratio + gender + exercise

- [x] **`StrengthScoreSnapshot` model** (`models.py`)
  - [x] Fields: `id`, `user_id` (FK), `score` (float — overall percentile 0–100), `created_at`
  - [x] Write a snapshot whenever the score endpoint is called (max once per 24h per user)
  - [x] Migration for new table

- [x] **Backend endpoint** (`src/routes/stats_routes.py`)
  - [x] `GET /api/stats/strength-score` — requires gender + bodyweight set; returns per-exercise percentiles + overall
  - [x] Overall = three-tier weighted average (equal weight within each tier, skip exercises with no data): Big 6 = 70%, compound-secondary = 20%, isolation = 10%; missing tiers are dropped and the remaining weights renormalize automatically
  - [x] `GET /api/stats/strength-score/history` — returns `[{ date, score }]` from `StrengthScoreSnapshot`

- [x] **`StrengthScoreScreen`** (`screens/TrainingTab/StrengthScoreScreen.tsx`)
  - [x] Overall percentile hero at top: "Top X% of lifters"
  - [x] Gender gate: if gender not set, show prompt to add gender in Settings
  - [x] Big 6 section: each exercise shows name, estimated 1RM, percentile rank, progress bar — "No data" grayed out if not logged
  - [x] Supplemental exercises section below (collapsed "More lifts")
  - [x] Score-over-time line chart at bottom
  - [x] Add to `TrainingStack` + `navigation/types.ts`

- [x] **Entry point in Training tab**
  - [x] Add a Strength Score card in the Training tab progress section that navigates to `StrengthScoreScreen`

---

## ✨ 9. Future Features
> Not needed for launch, but good to keep in mind.

- [x] **Dark mode — auto-detect system setting**
  - [x] On app start, read `Appearance.getColorScheme()` as the default if no AsyncStorage preference is saved
  - [x] Subscribe to `Appearance.addChangeListener` so the theme switches instantly when the device setting changes
- [x] Push notifications (rest timer alerts, workout reminders)
- [x] Workout notes
- [x] Muscle group body diagram on Exercise Detail — highlight primary/secondary muscles
- [ ] **Supersets**: planned in §29
- [x] **Workout streaks and achievement badges**
  - [x] Weekly workout streak (consecutive weeks meeting weekly goal)
  - [x] Current weekly streak displayed on dashboard (🔥 badge)
  - [x] Longest weekly streak on Profile screen
  - [x] Daily workout streak (consecutive days with a workout) — backend + dashboard
  - [x] Longest daily streak tracked in backend and shown in streak modal
  - [x] Monthly workout streak (consecutive months meeting monthly goal, goal = weekly goal × 4)
  - [x] Streak type selector modal on dashboard (weekly / monthly / daily)
  - [x] Achievement badges (e.g. "First workout", "10-week streak", "100 workouts"): planned in §27
  - [x] Badge showcase on Profile screen: §27 Phase 4
- [ ] **Home screen quick actions** (added 2026-11-11): long-press the app icon for Start Workout and Track Activity
  > One step from the home screen into a session, for people who don't use the widgets. Needs a native build (the fingerprint changes), so it can't go out over the air.
  - [ ] Install `expo-quick-actions` with `npx expo install` and add its config plugin in `app.config.js` with the two static actions (title, SF Symbol / Android icon). Confirm it is a New Architecture module before adding it (RN is bridgeless-only)
  - [ ] Route a tapped action through the same path the widgets use (`navigation/useWidgetLinks.ts` and `widgetRouteFor`), for both a cold launch and a warm one, so there is one place that turns an outside tap into a screen
  - [ ] Respect the one-session rule: with a workout or run already open or minimized, the action opens that session instead of starting another (`utils/sessionConflict.ts`)
  - [ ] Signed out or mid-onboarding: the action is ignored until the app reaches the tabs
  - [ ] Optional third action "Up Next" when there is an active routine, set at runtime from the same data as the Up Next widget
  - [ ] Tests: routing for each action, the session-conflict case, signed out; add the native import to the lazy-import guardrail if it needs one
  - [ ] Device check on iOS and Android; CHANGELOG entry

---

## 💎 10. Premium Analytics
> Advanced stats gated behind Aretē Premium. Free users see locked placeholders. All features require the muscle-volume endpoint (`GET /api/stats/muscle-volume`) already built.

### Muscle Volume & Recovery

- [x] **Weekly muscle volume card** (free tier)
  - [x] Sets per muscle group this week, sorted by most sets
  - [x] Simple proportional bars, last-trained date per muscle
  - [x] "Not trained this week" divider with untrained muscles below
  - [x] ⓘ info tooltip explaining working sets

- [x] **MEV / MAV / MRV zone bars** (premium)
  - [x] Segmented zone bar per muscle showing where user sits relative to Minimum Effective Volume → Maximum Adaptive Volume → Maximum Recoverable Volume
  - [x] Color-coded: gray = below MEV, accent = on track, orange = high, red = overreaching
  - [x] Zone label (Below target / On track / High / Overreaching) per muscle
  - [x] Free teaser row → Paywall

- [x] **Muscle training frequency** (premium) (built 2026-10-08, see §21 Phase 3)
  > 2×/week per muscle group is optimal for hypertrophy — 1× produces roughly half the gains.
  - [x] Add `session_count` per muscle group to `GET /api/stats/muscle-volume` (`db.func.count(db.distinct(Workout.id))`)
  - [x] Show sessions column alongside set count in muscle volume card
  - [x] Highlight orange if frequency = 1 session this week, green if ≥ 2

- [x] **4-week muscle volume trend** (premium) (built 2026-10-08)
  > Consistent volume progression over weeks is the primary hypertrophy driver.
  - [x] Extend `GET /api/stats/muscle-volume` with `?history=4w` param — return 4-element array of weekly set counts per muscle
  - [x] Show trend arrow next to each muscle row: ↑ trending up / → stable / ↓ trending down
  - [x] Arrow color: green for up, textSecondary for stable, orange for down

- [x] **Weekly volume vs last week — fatigue monitor** (premium) (built 2026-10-08)
  > Volume spikes >15–20% week-over-week are a leading cause of overuse injury.
  - [x] `GET /api/stats/muscle-volume` already returns `last_week_total` — use it
  - [x] Show a banner below the muscle card: green "On track ↑8%", yellow "High jump ↑24% — consider recovery", red "⚠️ Potential detraining — 40% of last week"
  - [x] Thresholds: >20% increase = yellow, >35% increase = red, <40% of last week = red

---

### Training Split & Balance

- [x] **Push / Pull / Legs split balance** (premium) (built 2026-10-08)
  > Pull:Push ratio should be ≥ 1:1, ideally 1.5:1 to prevent shoulder imbalances.
  - [x] Pure frontend calculation — group `muscle_sets` from existing endpoint into:
    - Push: Chest + Shoulders + Triceps
    - Pull: Back + Biceps + Forearms
    - Legs: Quads + Hamstrings + Glutes + Calves
    - Core: Core
  - [x] Horizontal stacked bar showing set distribution across groups
  - [x] Pull:Push ratio badge — color green if ≥ 1:1, yellow if 0.7–1:1, red if < 0.7:1

---

### Strength Progression

- [x] **PR velocity — strength gain rate** (premium) (built 2026-10-08)
  > Beginners gain 5–10%/month, intermediate 2–5%, advanced <2%. A plateau (<1% over 8 weeks) signals need for program change or deload.
  - [x] Backend: add `GET /api/stats/pr-velocity` — for each exercise with ≥ 2 PR snapshots over 12 weeks, compute slope of estimated_1rm over time (lbs/month) using linear regression on `PersonalRecord` or existing `exercise_stats` history
  - [x] Frontend: show "Progress Rate" stat on `ExerciseDetailScreen` stats tab (+X lbs/month)
  - [x] Color: green if gaining, yellow if plateau (<1%/month for 8 weeks), gray if insufficient data

- [x] **Workout density — volume per minute** (premium) (built 2026-10-08)
  > Increasing density (same volume, shorter time) is a form of progressive overload and a proxy for training efficiency.
  - [x] Backend: extend `GET /api/stats/progress` buckets to include `density` field (total volume ÷ total duration in minutes; skip workouts with no duration)
  - [x] Frontend: add "Density" as a chart 
  - [x] Y-axis label: "lbs/min" or "kg/min" per user preference

---

## 👥 11. Social & Followers (plan rewritten 2026-11-11, not started)
> Follow people, compare on several leaderboards, see a feed of highlights that writes itself (PRs, badges, rank-ups) with reactions that match each one, and train in small groups. Nothing is built: no models, routes or screens exist. Phases are in build order and each one ships on its own. Phase 0 is not optional: it is what lets the rest pass App Review and keeps the privacy policy true.

### What the first plan got wrong (fixed below)
- "Followers Only" visibility with one-tap following protected nothing: anyone could follow and then see everything. Replaced by public or private profiles with follow requests, private by default (Decision 1)
- Every existing account would have become searchable overnight, while `privacy.html` says data stays on our servers and is never shared. Every account still becomes findable (Decision 1, owner 2026-11-12), so the policy changes first, everyone starts private, and Phase 0's username check blocks release
- No report, block or moderation. Apple's guideline 1.2 requires all three for user content (usernames, bios, avatars, group names), plus acting on reports
- A shared workout was sent as the full workout. `Workout.to_dict()` carries notes, heart rate and a GPS run's `route_polyline`, which shows where someone lives. v1 now shares no workouts at all, only highlights built from a whitelist (Phase 4)
- One leaderboard on raw volume is won by the biggest lifter every week. There are now a dozen boards, several of them effort-based (Phase 3)
- Streak on other people's rows: the profile streak uses a weekly goal that lives only on the phone (`/api/stats/profile?weekly_goal=`), so the server can't compute it for someone else. Social uses "weeks in a row with a workout" (`_compute_streak_weeks` in `utils/strength_standards.py`), the same rule as the streak badges
- Tab order "Dashboard · Training · Social · Exercises · Profile" is from an old layout. Tabs today are Home · Progress · Coach · Profile
- Follow and unfollow returned 400/404 on a repeat, which breaks optimistic buttons on a retry. They are idempotent now
- `PATCH /api/me` does not accept `profile_visibility` (the old plan said it did)

### Decisions needed first (owner)
Each has a recommendation, and the plan below is written to it. Changing one changes only the items that name it.
- [x] **1. Who is visible** (owner, 2026-11-11: follow requests, with public or private profiles; 2026-11-12: Social is part of every account, like Hevy, with no on/off switch and no joining or leaving). Every account has a social profile. The privacy control is Private vs Public, and everyone starts **private**, existing accounts included:
  - **New accounts:** an onboarding step says the profile starts private (no Private / Public question, owner 2026-11-25: Hevy and Strava don't ask either; going public is in Social settings)
  - **Accounts from before Social:** a one-time notice on Home ("Aretē has Social now. Your profile is private.") with what others see and a link to Social settings. It informs; it doesn't ask
  - The only ways out of being findable are blocking someone or deleting the account. Going private and not accepting requests is the way to keep social to a minimum
  - **Public:** anyone can follow with one tap, and can see the full profile and highlights without following
  - **Private:** a follow starts as a request the owner accepts or declines. Until accepted, others see only the photo, username, name, bio, follower counts and "This account is private". Badges, Greek Rank, workouts, streak and highlights are for accepted followers (and, inside a group, for its members: Phase 6)
  - Feed and leaderboard only ever use accepted follows, for both kinds
  - Private → public accepts every pending request at once (the confirm says so). Public → private keeps existing followers; they can be removed one by one
  - A declined request is deleted silently (no push, the button goes back to Follow) and can be sent again; the rate limit and Block cover abuse
- [x] **2. Where it lives** (owner, 2026-11-11: build the tab first, then put content in it). A fifth tab, Social, between Coach and Profile, is the first app work (Phase 2) and every social screen lives in `screens/SocialTab/` from the start, so nothing is built under Profile and moved later. It fills up phase by phase: People in Phase 2, Leaderboards in Phase 3, Feed in Phase 4, Groups in Phase 6. The tab is hidden until `social_available` is on, so users never see it empty: it is released when Phase 2's content is in it. Check five labels fit the custom tab bar on an iPhone SE width first
- [x] **3. Free or Premium** (owner, 2026-11-11): free for everyone, like achievements. No `has_premium()` check on any social route and no lock on any social screen
- [x] **4. What the feed is** (owner, 2026-11-11: highlights the server creates from real events, no route maps; 2026-11-12: plus workouts you choose to share). Two kinds of card: a shared workout, which you pick yourself (the toggle on the summary starts off), and automatic highlights for a PR, a badge or a rank-up. A shared workout carries its own PRs, so it never also makes a separate PR card. Never shown: notes, RPE, heart rate, bodyweight, a route map or location. A shared workout can carry a caption (owner, 2026-11-12), and takes reactions like every card. Automatic highlights have one switch per type and all start **off** (owner, 2026-11-12), with Undo on the summary and nothing from before Social ships
- [x] **5. Reactions** (owner, 2026-11-11: one reaction per person per highlight, no comments; 2026-11-12: plus basic reactions). A tap gives the themed reaction matched to what happened (a laurel for a PR, an olive sprig for a badge, a torch for a rank-up); a long-press opens 🔥 💪 👏 🎉 as well. Only positive ones, since with no comments a mocking reaction would be the only way to be unkind. Picking another swaps yours. Details in Phase 5
- [x] **6. Leaderboards** (owner, 2026-11-11: several different boards; 2026-11-12: drop Momentum). Workouts, Volume, Hours, Run distance, Ride distance, PRs set, Streak, Effort (Greek Rank score), Strength Score, Endurance Score and Badges, plus per-exercise lift boards (2026-11-12, like Hevy's: heaviest weight on a fixed list of big lifts). Table and sources in Phase 3
- [x] **7. What other people see** (owner, 2026-11-11: no PR pins, and the profile other users see is its own screen, not the Profile tab). The public profile is `UserProfileScreen`, a separate, smaller design fed only by `GET /api/users/<id>/profile`. It never reuses `ProfileScreen` or the routes behind it (`/api/me`, `/api/stats/profile`, `/api/personal-records/pins`), so nothing added to the Profile tab can leak onto it. To everyone it shows the photo, username, name, bio and follower counts; to followers (or everyone, on a public profile) also Greek Rank, pinned badges, total workouts, streak and highlights (a PR highlight shows the lift and the weight). Never on it: PR pins, records, workout history, bodyweight, measurements, progress photos, scores. `WhatOthersSee` (Phase 2) lists exactly this, and a "View my public profile" row opens your own `UserProfileScreen` so you can see what others get
- [x] **8. Leaving Social** (owner, 2026-11-12: dropped). Social is always on (Decision 1), so there is nothing to leave. Account deletion removes every social trace
- [x] **9. Groups** (owner, 2026-11-11: yes, without a shared streak; 2026-11-12: invite-only and unlisted, up to 25 members and 10 groups per person, any member can invite, a group photo like a profile picture, called "Groups"). Leaderboards are scoped to the people you follow and your groups, never app-wide (owner, 2026-11-12). Members see each other's rows and highlights inside the group without following, private profile or not; the invite says so before Accept (owner, 2026-11-12). Details in Phase 6

### Rules that apply to every phase
- Every social read goes through two checks in `utils/social.py`. `can_see(viewer, other)` / `visible_user_ids`: the other user is not suspended, has a confirmed username (Phase 0), and neither has blocked the other (decides whether they exist for you at all). `can_see_content(viewer, other)`: that, plus the profile is public, or the viewer is an accepted follower, or it is their own (decides stats, badges and highlights). A route that queries `User`, `Follow`, `FeedEvent` or `GroupMember` directly for someone else's data is a bug
- A follow counts only when `status = 'accepted'`: follower counts, lists, the feed, the leaderboards and pushes all ignore pending rows
- A user who can't be seen answers 404, the same as one who doesn't exist, so ids can't be probed
- Other people's activity leaves the server only through `feed_card` (Phase 4) and the leaderboard rows (Phase 3), both whitelists built from named fields. No route ever returns another user's `Workout.to_dict()`, so a field added to `Workout` later stays private
- `Workout.volume` is lbs: totals shown to a viewer go through `volume_in_user_unit` with the viewer's unit. A PR's weight stays in its owner's unit and is labelled with it
- "This week" is Monday-start from `user_today()` for the viewer, never `date.today()`
- App: `apiFetch` only, theme tokens, `StyleSheet.create`, an `accessibilityLabel` on every icon-only button (the guardrail test fails otherwise), no em dashes in copy, cross-tab navigates pass `initial: false`
- A flag gates all of it: env `SOCIAL_ENABLED` (unset = every social route 404s) and `social_available` in `GET /api/me`, so the app hides every entry point until the server is ready

### Design first: what every screen looks like (owner, 2026-11-12; before any code)
Mockups of every social screen and card, signed off by the owner before Phase 1 starts, so the build follows a picture instead of a list. Built on the app's own theme (colors, `spacing`, `typography`, the Greek rank and badge art), each one in light and dark, with real-looking data plus its empty, loading and error states and a worst-case pass (long names, no photo, a 40-character group name, a caption at 280, an exercise with 12 sets).
Mockups: https://claude.ai/artifact/7BDVMKYk4ngifrg3chwb34 (private design canvas; every board has Dark and Accent tweaks). Started 2026-11-25; the owner edits boards on the page too.
- [x] **Tab bar** with five tabs at iPhone SE width. Only the selected tab shows its label, so five fit easily
- [x] **Social tab home**: Feed · Leaderboards (changed, see below), plus the following-nobody empty state of each
- [x] **Feed cards**: a posted lifting workout collapsed and opened to every set (warm-ups folded, drop and failure sets tagged, PR sets in gold), a posted run (no map), a post with a photo, PR, badge, hidden badge and rank-up posts, a suggested post, the Discover row, the empty feed, loading and error. The "and 2 more" fold for grouped highlights is gone with automatic highlights; "and N more exercises" stays
- [x] **Reactions**: button states, the long-press picker, the summary, the who-reacted sheet with filter chips, and the three marks at 16 to 64 px in both themes
- [x] **Leaderboards**: board chips, ranges, the top-three podium, your row pinned, a lift board and the Lifts list, the Following / group picker, a score board (percentiles as 78th), following nobody
- [x] **People**: Search (results, private lock, no results), Follow requests, the Following and Followers lists, the three `FollowButton` states, plus the new Notifications screen
- [x] **Public profile** (`UserProfileScreen`): public, private to a stranger, request pending, they asked to follow you, your own, and the 404. Centered layout with the rank-color ring, so it reads differently from the Profile tab
- [x] **Groups**: the Groups list with invites on top, a group (Leaderboard with podium, Feed), the members sheet, Create Group (name with a 40 limit, photo, colour), Invite (Invite / Invited / Member, and a full group), no groups yet
- [x] **Posting a workout**: Post to Feed beside Share on the summary, the composer (Edit, photo, caption, Post), the posted state with Undo and Edit, a run, and Post to Feed / Remove from Feed in a saved workout's menu
- [x] **Onboarding questions, Home notice, What others can see**, the username screen, **Social settings**, Blocked people, the **Report sheet** and Block confirm
- [x] Worst-case, loading and error pass: a 30-character username with no photo, a 280-character caption, an exercise with 12 sets, a 40-character group name, seven-figure and tiny values, non-Latin names, the feed loading and failing
- [ ] Owner review: in progress since 2026-11-25. What it has changed so far is the next section

### Changes from the design review (owner, 2026-11-25)
These override the decisions, rules and phase items they name. Rewrite those items to match before Phase 1 starts.
- **Nothing reaches the feed unless the person posts it.** No automatic highlights. Replaces Decision 4's automatic PR, badge and rank-up highlights and their per-type switches, Phase 4's "What makes a highlight", `User.highest_rank_shared` and `share_prs`
- **What can be posted:** a workout, a PR, a badge, the Greek Rank, a weekly recap, the Strength Score. From the **+** in the Feed header (a New post sheet: choose, pick, preview, Post), and from where it happened: the workout summary, a saved workout's menu, a badge's detail card in the Trophy Hall. Posting the Strength Score is the person's choice, which changes Decision 7 for posts only (profiles still never show scores)
- **Posting a workout:** "Post to Feed" sits beside **Share** (the image card, renamed from "Share Workout"). It opens a composer with an **Edit** row (time, volume, PRs, each exercise on its own, weights and reps; "Use these for future posts" saves the default, also in Social settings > Posts > Workouts), Add photo, a 280-character caption and Post. After posting: Undo and Edit. Replaces Phase 4's summary toggle: nothing posts until Post is tapped. A run's post never offers the map
- **Photos on posts** (new): the server strips EXIF and location before storing; photos are covered by Report and the admin Hide; the privacy policy and App Store answers must mention them (Phase 0); progress photos are never offered in the picker
- **Feed filters:** tapping the "Social" title switches between **For you** (people you follow, plus posts and a Discover row of public profiles you don't follow) and **Following**. Changes the rule "Feed and leaderboard only ever use accepted follows" for the feed; leaderboards stay follows-and-groups only (Decision 6). Suggested posts need Report and probably "Not interested". New switch "Suggest my profile to others": public profiles only, starts **off**. Still open: who gets suggested
- **Social tab layout:** two tabs, Feed and Leaderboards. The People and Groups segments are gone: Groups is a header button, and the header is **+**, Groups, Notifications, Search. No settings icon on the tab (Social settings opens from Settings only) and no follower counts on the tab. Changes Decision 2's segments and Phase 2's People segment. Still open: what the tab shows before the feed ships, since the feed is Phase 4
- **Notifications screen** (new, from the bell): follow requests and group invites on top, then activity (reactions, new followers with Follow back, accepted requests, group joins). Needs a stored notifications table and a route; the plan only had pushes (Phase 5)
- **Profiles:** pinned badges and the person's posts. No "This is what others see" banner on your own. Your own follower and following counts open the lists; other people's stay plain counts (the 2026-11-12 decision stands)
- **Leaderboards** (main and group): the top three on a podium in the badge metals (not PR gold or the Aretē rank gold), ties share a rank, your row highlighted, or pinned at the bottom when you're further down
- **Reactions:** the laurel, olive and torch are redrawn as detailed marks (wreath, branch with fruit, two-tone flame). Still open: which mark a posted workout gets
- **Onboarding:** the Social step is one coach-chat message: you can follow friends, your profile starts private, then "Your username is @x. Keep it?" with Keep it / Change it. No Private / Public question: Hevy and Strava don't ask at signup (both default to public), and Aretē is already stricter by starting private; the switch lives in Social settings
- **Copy:** labels without explanatory subtext by default, one short line only where a screen would be wrong or unsafe without it (owner, 2026-11-25: Hevy and Strong use it sparingly)
- **Release order: Groups moves forward** (owner, 2026-11-25). Social reaches users in two store releases, each behind `social_available`:
  - **Release A:** Phases 0 to 3 plus Phase 6. Following, profiles, Search, requests, Social settings, report and block, Leaderboards, and Groups with their leaderboard. The tab shows Leaderboards alone (no Feed / Leaderboards switch, no **+**), profiles show no Posts section, and a group page shows its leaderboard without the Feed tab
  - **Release B:** Phases 4 and 5. The Feed with posting, photos and Discover, reactions, the Notifications screen, Posts on profiles, and the group Feed tab
  - Rough timing at the 2026-11 pace (a release every one to two weeks): Release A about 3 to 4 weeks of work after 1.2.4, so late December to early January; Release B about 2 to 3 weeks after that, late January. Add App Review time, more for the first social build
  - Phase 6 is built after Phase 3 (group boards reuse the engine with `scope=group:<id>`); its feed half waits for Phase 4
  - Groups get **invite links** so they can bring in friends who aren't on Aretē yet (changes Decision 9; details in Phase 6)

### Phase 0: Policy and safety groundwork (ships with Phase 1, not after)
- [ ] `privacy.html`: a "Social features" part saying that every account has a social profile, what other users see on a private and on a public one, that profiles start private, that blocking and account deletion are the ways out, and that reports are reviewed. It must be live before the release that turns Social on, since existing accounts become findable then. Reword the "never shared" sentence near line 70 so it stays true. Show the wording to the owner before changing it
- [ ] `terms.html` §4 Acceptable Use and §9 User Content: no harassment, impersonation or objectionable names, photos, group names or captions; we may hide content or suspend social access; how to report
- [ ] App Store Connect privacy answers: user content now visible to other users, plus the follow graph. Do this before the build is submitted (CLAUDE.md: tracking anything new needs the policy and the answers changed first)
- [ ] App Review notes for the build: where Report and Block are, that reports reach support@aretefitnessapp.com and are handled within 24 hours, and a second seeded account the demo account (prod user 3) follows, with highlights and a shared group, so the reviewer sees a feed
- [ ] Check what social sign-in usernames look like: `_unique_username(base)` in `auth_routes.py` builds them, and if `base` is the email's local part, Social would expose it for every such account at once. Blocks release. If so: `User.username_confirmed` (Boolean; the migration sets it true for password accounts, whose users picked their username, and false for email-derived ones), unconfirmed accounts are left out of search and 404 to others (`can_see`), and the Home notice and onboarding step ask them to confirm or change it (needs a username field on `PATCH /api/me`, unique, 2 to 30 chars, letters, digits, `_` and `.`)
- [ ] Usernames are unique ignoring case (owner, 2026-11-12): `Griffin` and `griffin` can't both exist. Signup, social sign-in's `_unique_username` and rename all compare on `lower(username)`. Before the migration, count existing case-only duplicates in prod (ops agent); if any, the later-created account gets a digit appended and is sent through the username confirm (Phase 0's flag) so its owner sees the change

### Phase 1: Backend for following (no feed yet)
**Schema** (one migration; current head is `d9e2f6a3b8c5`, check again before generating)
- [ ] `User.profile_private` (Boolean, default true, `server_default=db.true()`) and `User.social_suspended` (Boolean, default false, `server_default=db.false()`)
- [ ] `User.notify_follows`, `notify_reactions`, `notify_highlights`, `notify_groups` (Boolean, default true). If §4's `User.preferences` JSON column exists by then, put them there instead
- [ ] **Unique** index on `lower(username)` (`ix_user_username_lower`), serving both the case-insensitive uniqueness and prefix search. It fails to build if a duplicate is left, so the Phase 0 cleanup runs first
- [ ] `follows`: `id`, `follower_id` and `following_id` (FK → `user.id`, `ondelete='CASCADE'`), `status` (String(10): `'pending'` | `'accepted'`), `created_at`, `accepted_at` (nullable). Unique on (`follower_id`, `following_id`), index on (`following_id`, `status`), check constraint `follower_id != following_id`. A declined or cancelled request is a deleted row, not a third status
- [ ] `user_blocks`: `id`, `blocker_id`, `blocked_id` (both CASCADE), `created_at`; unique on the pair, index on `blocked_id`
- [ ] `content_reports`: `id`, `reporter_id` (SET NULL), `target_type` (`'user'` now; `'highlight'` and `'group'` join in Phases 4 and 6), `target_id`, `target_user_id`, `reason` (`spam` | `harassment` | `inappropriate` | `impersonation` | `other`), `note` (String(500)), `status` (`open` | `actioned` | `dismissed`), `created_at`, `resolved_at`; unique on (`reporter_id`, `target_type`, `target_id`)
- [ ] None of these store a weight, so `_convert_stored_weights` and `tests/test_unit_conversion_registry.py` need nothing. Confirm the registry test still passes (it name-scans every model)

**`utils/social.py`**
- [ ] `social_on()` (the env flag), `require_social(user)` (403 when suspended), `blocked_ids(user_id)` (both directions), `can_see(viewer_id, other)`, `visible_user_ids(viewer_id, ids)`, `can_see_content(viewer_id, other)`, `follow_status(viewer_id, other_id)` (`'none'` | `'pending'` | `'accepted'`)
- [ ] `social_streak_weeks(user_ids)`: one query of (`user_id`, `date`) for all of them, then `_compute_streak_weeks` per user. Never one query per row
- [ ] `public_user_dict(user, viewer_id, follow_map)`: `id`, `username`, `name`, `avatar_url` (`profile_pic_url`), `is_private`, `follow_status` (the viewer's follow of them), `follows_you` (accepted only). Never email, bodyweight, height, gender, birth date. `follow_map` is fetched once per response, never per row

**Routes** (`routes/social_routes.py`, blueprint `social_bp`, registered in `app.py`; every route `@jwt_required()`, validated by schemas in `schemas.py`, limited per user with `limiter.limit(..., key_func=lambda: f"social_x:{get_jwt_identity()}")` like the AI routes)
- [ ] `GET /api/me` gains `social_available`, `profile_private`, `follower_count`, `following_count`, `follow_request_count`
- [ ] `PATCH /api/me` accepts `profile_private` (add it to `UpdateProfileSchema`). Turning it off accepts every pending request to that user in the same transaction and stamps `accepted_at`; no pushes for that bulk accept
- [ ] `GET /api/users/search?q=&limit=` (60 per minute): case-insensitive prefix on username, then on name; under 2 characters returns an empty list; `%` and `_` in `q` are escaped; excludes self and anyone `can_see` rejects; at most 20 rows of `public_user_dict`
- [ ] `GET /api/users/<int:user_id>/profile`: always `public_user_dict` plus `bio`, `follower_count`, `following_count` and `content_visible`. When `can_see_content` passes, also `greek_rank` (from `_greek_rank_data`, the function behind `/api/stats/greek-rank`, never from strength-score), pinned badges (the `pinned` list `GET /api/achievements` builds), `total_workouts`, `streak_weeks`, and from Phase 4 `recent_highlights`. When it fails those keys are absent, not null or zero, so a client can't mistake hidden for empty. If `_greek_rank_data` is slow for this, cache per user for an hour
- [ ] `PUT /api/users/<int:user_id>/follow` (120 per hour): creates an `accepted` row for a public profile and a `pending` one for a private profile; a repeat changes nothing. `DELETE` unfollows or cancels a request. Both idempotent, both return `{ follow_status, follower_count }`. 400 on self, 404 when `can_see` fails, 400 past 1,000 following plus pending
- [ ] `GET /api/social/requests` (`?before=&limit=30`): pending requests to you, newest first, each `public_user_dict` plus `requested_at`. `PUT /api/social/requests/<int:follower_id>` accepts (sets `accepted`, `accepted_at`), `DELETE` declines (deletes the row). Both idempotent; 404 when there is no such request. A request from someone who has since deleted their account, been suspended or been blocked is filtered out of the list
- [ ] `DELETE /api/social/followers/<int:user_id>`: remove someone who follows you
- [ ] `GET /api/social/following` and `GET /api/social/followers`: your own lists only: other people's lists show counts, never names (owner, 2026-11-12), `?before=<follow id>&limit=30`, each row `public_user_dict` plus `streak_weeks` from the batched helper
- [ ] `PUT /api/users/<int:user_id>/block` and `DELETE`, `GET /api/social/blocks`. Blocking deletes follows and pending requests in both directions in the same transaction
- [ ] `POST /api/reports` (10 per day): `{ target_type, target_id, reason, note? }`; a repeat report of the same target answers 200 without a second row; emails support@ through the helper the reset email uses, in a try/except so a mail failure never fails the report
- [ ] Account deletion: `_delete_all_user_data` in `user_routes.py` deletes `Follow` and `UserBlock` rows in both columns and the user's reports as reporter. It uses bulk deletes, so don't rely on the FK cascade alone (SQLite in tests doesn't enforce it)
- [ ] `GET /api/me/export` gains a `social` block: who you follow, who follows you, blocks, and later highlights, reactions and groups

**Admin** (`routes/admin_routes.py`, HTTP Basic Auth like the rest)
- [ ] `/admin/reports`: open reports, newest first, each showing the reported username, bio, photo, highlight, or group name and photo; actions Dismiss, Hide (highlights and groups, Phases 4 and 6), Suspend from Social (sets `social_suspended`, which hides the user everywhere and 403s their social writes). Every action writes `AdminAuditLog`
- [ ] Dashboard attention list: "N open reports" with a link; `/admin/users/<id>` shows private or public, suspended, follower counts, and a Restore button

**Tests** (`tests/test_social.py`, two-user fixtures)
- [ ] Existing users after the migration are private; unconfirmed usernames (if Phase 0 adds the flag) are invisible in search and profile (404). Flag off: every route 404
- [ ] Follow and unfollow are idempotent; self-follow 400; counts right; remove follower works
- [ ] Private profiles: a follow is `pending`, counts don't move, the profile response has no rank, badges, workouts or streak keys (assert the exact key set for a stranger, a pending requester and an accepted follower); accept, decline, cancel, and re-request after a decline; someone else can't accept a request that isn't to them
- [ ] Switching: private → public accepts all pending; public → private keeps followers and makes the next follow pending; a public profile's content is visible to a non-follower
- [ ] Block: hides each from the other in search, profile and lists; removes both follows; a blocked user gets the same 404 as for a missing one
- [ ] Search: prefix, case, wildcard characters, short query, never returns email or body data (assert the exact key set)
- [ ] Suspended user disappears everywhere; report dedupe; account deletion leaves no follow, block or report rows; export carries the block
- [ ] `tests/test_route_guardrails.py` picks the routes up by itself: confirm auth, 404-not-500 on unknown ids, malformed bodies and junk query params all pass, and no route went into `PUBLIC`

### Phase 2: The Social tab and following
The tab comes first (Decision 2). Build it empty behind the flag, then fill it.
- [ ] `navigation/SocialStack.tsx` and a fifth entry in `TAB_CONFIG` in `AppTabs.tsx` (`SocialTab`, icon `people`, label "Social", between Coach and Profile), rendered only when `social_available`; `SocialStackParamsList` in `navigation/types.ts`. The mini workout and run bars, the tab bar's hide rules and the widget and notification deep links must behave as on the other tabs, and the tab bar must still fit on an iPhone SE width
- [ ] `screens/SocialTab/SocialScreen.tsx`, the tab's home, built like `ProgressScreen` with segments that mount on first visit. Phase 2 has one segment, People; Leaderboards, Feed and Groups are added by their phases (a single segment shows no segment bar)
- [ ] People segment: a search bar that opens `FindPeople`, a Follow requests row with its count, your follower and following counts opening `FollowList`, then the people you follow with their streaks. Following nobody: an empty state with a Find people button
- [ ] The Profile tab gets no social screens. `ProfileScreen` shows the two counts under the name when `social_available` (a tap goes to the Social tab with `navigation.navigate('SocialTab', { screen: 'FollowList', params, initial: false })`); Settings gets a Social row
- [ ] `utils/social.ts`: types (`PublicUser`, `UserProfile`) and the calls; `hooks/useFollow.ts`: optimistic follow and unfollow that puts the button back and shows a toast on failure. No new context
- [ ] `components/social/WhatOthersSee.tsx`, the one place this list lives: what others see on a private and on a public profile (Decision 7's list), what they never see (workouts you didn't share, any weight that isn't in a shared workout or a PR highlight, notes, body data, progress photos, location). Used by the onboarding step, the Home notice and Social settings
- [ ] Onboarding Social step in `screens/Auth/OnboardingScreen.tsx`, shown only when `social_available`: one coach message saying friends can be followed and the profile starts private, then the username confirm (Keep it / Change it). No Private / Public choice (owner, 2026-11-25); the profile stays private until changed in Social settings
- [ ] Home notice for accounts from before Social: shown once when `social_available`, "Aretē has Social now. Your profile is private." with `WhatOthersSee` behind a "What others see" link, a Social settings button, and the username confirm if Phase 0 needs it (an unconfirmed user stays hidden until they confirm, so the notice keeps coming back until then). Seen is stored under a key constant in `constants/`; accounts that went through the onboarding step never get it
- [ ] `components/social/FollowButton.tsx`, used everywhere a person is listed: Follow, Requested (tap to cancel, after a confirm) or Following (tap to unfollow, after a confirm), driven by `follow_status`. Following a private profile goes to Requested, never straight to Following
- [ ] Tab badge: a dot on the Social tab icon while `follow_request_count` is above zero (the tab bar already takes a `pendingCount` for another tab; follow that pattern)
- [ ] `screens/SocialTab/FollowRequestsScreen.tsx`: paged list from `GET /api/social/requests`, each row with photo, username, name, Accept and Decline (optimistic, put back with a toast on failure); tapping the row opens their profile; empty state "No requests"
- [ ] `screens/SocialTab/FindPeopleScreen.tsx`: search field debounced 300 ms, results with photo, username, name, a lock beside private profiles (labelled for VoiceOver) and the `FollowButton`; empty and no-results states; a "Share your profile" row that opens the share sheet with the username (deep links are Phase 6)
- [ ] `screens/SocialTab/FollowListScreen.tsx` (param `mode: 'followers' | 'following'`): paged `FlatList`, streak beside each row, Unfollow or Remove behind a confirm, Find People in the header
- [ ] `screens/SocialTab/UserProfileScreen.tsx` (param `userId`), the public profile. Its own layout and its own components (Decision 7): it imports nothing from `ProfileScreen`, and a guardrail test asserts it only calls `/api/users/<id>/profile` and the follow, block and report routes. Opened with your own id from "View my public profile", it shows a banner "This is what others see" and no Follow button. Contents: photo in its rank frame when known (the frame choice lives only in AsyncStorage until §4's preferences ship, so show the plain rank frame for other people), name, username, bio, Greek Rank, pinned badges (`AchievementBadge`), workouts, streak, counts, the `FollowButton`, and a "..." menu with Report and Block. When `content_visible` is false it shows only photo, name, username, bio and counts, then a lock and "This account is private. Follow to see their highlights." (or "Request sent" while pending). If that person has a pending request to the viewer, an Accept / Decline bar sits at the top. A 404 shows "This profile isn't available"
- [ ] `components/social/ReportSheet.tsx`: reason list plus an optional note, then "Thanks. We review reports within 24 hours."; Block asks first and says what it does
- [ ] `screens/SocialTab/SocialSettingsScreen.tsx`, opened from the Social tab's header and from a Social row in Settings (cross-tab, `initial: false`): View my public profile, a Private profile switch (turning it off confirms "Your 3 pending requests will be accepted and anyone can follow you"), the sharing switches (PRs, badges, rank-ups, scores on leaderboards, lifts on leaderboards) and the notification switches (`ThemedSwitch`, saved with `PATCH /api/me`), Blocked users (list with Unblock), and "What others see" (`WhatOthersSee`). No leave option (Decision 8)
- [ ] Register `FindPeople`, `FollowList`, `FollowRequests`, `UserProfile`, `SocialSettings`, `BlockedUsers` in `navigation/SocialStack.tsx` and `SocialStackParamsList`. Nothing is added to `ProfileStack`
- [ ] Tests: one `__tests__` file per screen (search debounce, optimistic follow and its rollback, the three `FollowButton` states, a private profile for a stranger and for a requester, accept and decline, the go-public confirm, 404 profile, report flow, the onboarding step saving Public and staying private on a failure, the Home notice shown once (and again while the username is unconfirmed) and never after onboarding, every entry point hidden when `social_available` is false), and `codeGuardrails.test.ts` still green
- [ ] Device pass in light and dark, with VoiceOver on the follow buttons and the menu

### Phase 3: Leaderboards (several boards, one engine)
Boards are entries in a registry, so adding one later is one entry plus one test, with no new route or screen.

**Boards** (confirmed in Decision 6, 2026-11-12)
| Key | Ranks by | Ranges | Source |
|---|---|---|---|
| `workouts` | Workouts logged | week, month, all | `count(*)` on `workouts` |
| `volume` | Volume lifted, in the viewer's unit | week, month, all | `sum(Workout.volume)` through `volume_in_user_unit` |
| `time` | Hours trained | week, month, all | the achievements rule: per workout the larger of the timer and logged cardio minutes, timer capped at `TIMER_CAP_MIN` |
| `run_distance` | Run and walk distance, in the viewer's distance unit | week, month, all | cardio sets on on-foot exercises (`_ON_FOOT` in `utils/achievements.py`) |
| `ride_distance` | Ride distance | week, month, all | cardio sets on cycling exercises (`is_cycling`) |
| `prs` | PRs set | week, month, all | `PREvent` rows minus `estimated_1rm` |
| `streak` | Weeks in a row with a workout | current only | `social_streak_weeks` |
| `effort` | Greek Rank score | current only | `_greek_rank_data` (effort only, so a beginner can lead it) |
| `strength` | Strength Score percentile | current only | latest `strength_score_snapshots` row with `score_type='strength'` |
| `endurance` | Endurance Score percentile | current only | latest snapshot with `score_type='endurance'` |
| `badges` | Badges earned | all | `count(*)` on `user_achievements` |
| `lift:<exercise>` | Heaviest weight on one lift, in the viewer's unit | current only | `PersonalRecord` `max_weight` for that global exercise template |

- [ ] Per-exercise lift boards (owner, 2026-11-12): one board per lift on a fixed list in `utils/leaderboards.py` (`LIFT_BOARDS`: global library templates only, `user_id` NULL, so custom exercises never appear). Start with the barbell and dumbbell staples: Bench Press, Squat, Deadlift, Overhead Press, Barbell Row, Incline Bench Press, Romanian Deadlift, Front Squat, Dumbbell Bench Press, Dumbbell Shoulder Press; add more as one entry each. Bodyweight and machine lifts are left out (a weight on a machine isn't comparable between gyms). Ranks by `max_weight` only, never `estimated_1rm` (CLAUDE.md: never surface it). Each row shows the weight and the reps it was lifted for (reps from the PR's `set_id`, joined in the same query; omitted when the set is gone), and tapping it opens nothing in v1 (workouts are never shared). PR values are stored in each owner's current `weight_unit`, so convert each to the viewer's unit before sorting. Their own switch (owner, 2026-11-12): `User.share_lifts` (Boolean, default true, `server_default=db.true()`), "Show my lifts on leaderboards" in Social settings; off removes the user from every lift board for everyone else. Separate from `share_prs`, which starts off and only governs feed highlights. In the app the picker shows a "Lifts" chip that opens a list of the lifts, rather than ten more chips
- [ ] `utils/leaderboards.py`: a `BOARDS` registry, each entry with `key`, `label`, `ranges`, `unit` (`count` | `weight` | `distance` | `hours` | `weeks` | `score` | `percent`) and a function `(user_ids, start, end, viewer) -> {user_id: value}` that makes a fixed number of queries whatever the list size. Never one query per person
- [ ] `GET /api/social/leaderboards` lists the boards (key, label, ranges, unit) so the app renders the picker from the server and a new board needs no app release
- [ ] `GET /api/social/leaderboard?board=&range=&scope=`: `scope` is `following` (the viewer plus accepted follows, first 200 by follow date) or `group:<id>` (Phase 6). No app-wide scope (owner, 2026-11-12: logged numbers aren't verified and everyone starts private). Members go through `visible_user_ids`. Sorted by value then username; top 50 plus the viewer's own row when outside it; each row `{ rank, user, value }`, plus `unit`, `range_start` and `board`. A zero or missing value doesn't place (the viewer still gets their own row, unranked). 60 per minute
- [ ] `effort` for up to 200 people: `_greek_rank_data` is per user and may be too slow in a loop. Measure it; if it is, store the score on a `User.greek_score_cached` + `greek_score_cached_at` pair refreshed on workout save and read that. `strength` and `endurance` already read stored snapshots (every read filters on `score_type`)
- [ ] Score boards reveal a percentile: `User.share_scores` (Boolean, default true) and a "Show my scores on leaderboards" switch in Social settings. Off removes the user from `effort`, `strength` and `endurance` for everyone else
- [ ] Index check: the grouped queries need `workouts (user_id, date)` and `pr_events (user_id, achieved_at)`; add what is missing in this phase's migration
- [ ] Tests (`tests/test_leaderboards.py`): every board in the registry returns the right order for a seeded trio (a loop over `BOARDS`, so a new board is covered or fails); ties; a pending follow, a blocked, suspended or unconfirmed user never appears; week boundary honours `X-Local-Date`; kg and km viewers; a lift board mixing a kg and a lbs owner sorts by the converted weight; `share_scores` off and `share_lifts` off (with `share_prs` off not affecting lift boards); unknown board, range or scope answers 400 or falls back, never 500
- [ ] App: `components/social/LeaderboardList.tsx` and `BoardPicker.tsx` (a horizontally scrolling chip row from `GET /api/social/leaderboards`, remembered per user in AsyncStorage under a key constant in `constants/`), range segments shown only for boards that have ranges, value formatted by `unit`. Rows: rank, photo, username, value; the viewer's row highlighted and pinned at the bottom when off screen. Following nobody: "Follow people to see how you stack up" with a Find People button
- [ ] Add the Leaderboards segment to `SocialScreen`

### Phase 4: The feed: shared workouts and highlights
Two kinds of card (Decision 4). A **shared workout** is one you choose to post, from the summary or later from the workout itself. A **highlight** is created by the server when something real happens in a saved workout (a PR, a badge, a rank-up). A shared workout may carry a caption (owner, 2026-11-12), the only free text in the feed besides workout and custom exercise names, so it gets the same report, hide and length rules as bios.

**What makes a highlight**
- `pr`: a workout that set at least one user-facing PR. One highlight per workout, listing up to 3 PRs (lift, value, PR type; never `estimated_1rm`)
- `badge`: a badge earned (`new_achievements`). Several from one save become one highlight led by the finest, the order the unlock sheet uses. A hidden badge shows as "found a hidden badge" with the unfound shard art and no name, so the feed never spoils one
- `rank_up`: a new highest Greek Rank. The app detects rank-ups on the phone today (`previousRank` in `WorkoutSummaryScreen`), so the server needs its own memory: `User.highest_rank_shared`, compared after each save. A rank regained after dropping doesn't post twice
- `workout`: a workout you shared (below). Its PRs are marked inside it, so a shared workout never also produces a `pr` highlight; sharing one that already has a `pr` highlight replaces it, and unsharing brings the `pr` highlight back if `share_prs` is on
- Not highlights: an unshared ordinary workout, streak counts and workout counts on their own (their badges already cover the milestones)

**Shared workouts** (owner, 2026-11-12: you choose which)
- [ ] `WorkoutSummaryScreen`: a "Share to feed" toggle, off every time (no remembered default), saved with the workout's share call after the save succeeds. A failed share leaves the workout saved and shows a toast with Retry
- [ ] `WorkoutDetailScreen` (or wherever a saved workout opens): Share to feed / Remove from feed in its menu, for any workout dated on or after the release that turned Social on. Imports can't be shared
- [ ] What the card shows, built only by `shared_workout_dict(workout, viewer)` in `utils/social.py`, a whitelist like `feed_card`: name, date, duration, total volume (through `volume_in_user_unit`, viewer's unit), and per exercise its name and working sets as reps × weight (warm-ups folded into a count, drop and failure sets marked), weights labelled with the author's unit, PRs marked; a cardio exercise shows distance, time and pace only. Never notes, RPE, heart rate, bodyweight, `route_polyline`, elevation or any GPS field, and never `Workout.to_dict()`. A test asserts the exact key set, including a GPS run and a workout with notes and heart rate
- [ ] The card reads the workout at request time, so an edit shows up and a deleted workout's card disappears with it
- [ ] Caption: optional, up to 280 characters, entered under the summary's share toggle (shown only when it is on) and editable or removable later from your own card's menu. Stored on the share (`feed_events.caption`), not the workout, so unsharing drops it. Trimmed; empty means none; line breaks capped at 3. Checked against a small word blocklist in `utils/moderation.py` (reused for usernames, bios and group names), which rejects with a 400 rather than editing the text

**Highlight consent, since highlights post themselves**
- [ ] `User.share_prs`, `share_badges`, `share_rank_ups` (Boolean, default **false**, `server_default=db.false()` (owner, 2026-11-12: nothing posts on its own until you turn it on); or keys in §4's preferences). `WhatOthersSee` and the onboarding step list them with what each shows, PRs marked "shows the lift and the weight", and Social settings has the same three switches
- [ ] The workout summary shows a quiet line when a save produced a highlight ("Shared with your followers: Bench Press PR") with Undo, which deletes it. Every highlight of your own has Remove in its menu
- [ ] No backfill: highlights start with the first save after the release that turns Social on. Nothing from before it is ever published

**Schema**
- [ ] `feed_events`: `id`, `user_id` (CASCADE), `type` (`workout` | `pr` | `badge` | `rank_up`), `workout_id` (FK → `workouts.id`, CASCADE, nullable), `payload` (JSON: ids and keys only, such as PR event ids, badge keys, the rank; never display text or weights), `caption` (String(280), nullable; `workout` only), `hidden_at` (moderation), `created_at`. Unique on (`user_id`, `type`, `workout_id`); index on (`user_id`, `id`). No weight is stored, so nothing joins `_convert_stored_weights`
- [ ] `delete_workout` and `_delete_all_user_data` delete events explicitly (bulk deletes skip ORM cascades)

**Server**
- [ ] `utils/feed_events.py` `emit_feed_events(user, workout, new_prs, new_achievements)`: called after the workout commits, beside `_award_achievements` in the POST and PUT/PATCH paths of `workout_routes.py`, inside a try/except so a failure loses the highlight and never the workout. Does nothing unless the user isn't suspended and has that type's switch on
- [ ] Skips: imports (`import_routes.py` replays PRs once and must stay silent), a workout dated more than 7 days back (a backfilled log isn't news), and an edit to a workout that already has that highlight (the unique key makes the second insert a no-op)
- [ ] Rendering reads the truth at request time: a `pr` highlight is built from the `PREvent` rows its payload names, in the viewer's units where a conversion applies and labelled with the author's unit otherwise. If `_recompute_prs_for_templates` removed those rows (an edit or delete made the PR untrue), the highlight is deleted there, not shown stale
- [ ] `feed_card(event, viewer)` in `utils/social.py` is the only way a card leaves the server: `id`, `type`, `user` (`public_user_dict`), `created_at`, and a typed `detail` (`workout: shared_workout_dict(...)`, or `prs: [{ exercise_name, pr_type, value, unit }]`, or `badges: [{ key, hidden }]`, or `rank`). A test asserts the exact key set per type
- [ ] `GET /api/social/feed?scope=&before=<event id>&limit=20`: `scope` is `following` (accepted follows plus your own) or `group:<id>` (Phase 6). Not hidden, authors through `can_see_content`, newest first by id, `next_before`. At most 3 highlights per author per day are returned; the rest fold into "and 2 more" on the last card. Built without N+1: one query for the page, one for the PR rows, one for the shared workouts with their exercises and sets, one for reaction counts (Phase 5)
- [ ] `PUT /api/workouts/<int:workout_id>/share` (`{ caption? }`) and `DELETE` (owner only, idempotent, 60 per hour): create or remove the `workout` event, a repeat PUT updating the caption, and swap the `pr` highlight as above. 400 for an import or a workout from before Social. `Workout.to_dict()` gains `shared` for the owner's own screens
- [ ] `DELETE /api/social/feed/<int:event_id>`: owner only, 404 otherwise. `GET /api/users/<id>/profile` gains `recent_highlights` (5 cards) when `can_see_content` passes
- [ ] Reports: `content_reports.target_type` gains `'highlight'` (covers shared workouts and their captions); admin can hide one (sets `hidden_at`) or clear just its caption. The report sheet shows the caption, workout name and custom exercise names so the admin sees what was reported
- [ ] Tests (`tests/test_feed_events.py`): share and unshare are idempotent and owner-only; caption length, line-break cap, blocklist 400 and edit; unsharing drops the caption; sharing replaces the `pr` highlight and unsharing restores it; a shared GPS run and a workout with notes and heart rate leak none of it (exact key set); an edit shows on the card; an import or pre-Social workout can't be shared; each highlight type is emitted once and only with its switch on; nothing for an import, an old-dated workout or a suspended user; an edit that removes the PR removes the highlight; deleting the workout removes it; hidden badges never leak a name or key; a pending requester and a stranger see nothing from a private author; the per-author cap; paging; kg and lbs viewers; the save still succeeds when emission throws

**App**
- [ ] Add the Feed segment to `SocialScreen` and make it the one the tab opens on; People and Leaderboards follow it
- [ ] `components/social/WorkoutCard.tsx`: header (photo, username, relative time), workout name, a stats row (duration, volume, PR count), the caption under the header when there is one, then the exercises collapsed to their best set with "Show all" expanding the sets; PR sets marked with `colors.prGold`. Cardio shows distance, time and pace, no map. Same menu as highlight cards
- [ ] `components/social/HighlightCard.tsx`, one layout per type, reusing what exists instead of redrawing it: `pr` with the lifts and values and the PR laurel (`LaurelBranch`, `colors.prGold` on a themed surface); `badge` with `AchievementBadge` at a large size, its name and what it took; `rank_up` with the new rank's frame (`ProfileAvatarFrame`) and name. Header: photo, username, relative time ("2 h ago", a small helper in `utils/date.ts`). Menu: Remove on your own; Report and Block on others'. Tapping the header opens the profile; a card doesn't open a workout
- [ ] Feed: `FlatList` with `onEndReached` paging, pull to refresh, a skeleton on first load, and three empty states (following nobody → Find People; following people but nothing yet, "Workouts appear here when someone you follow shares one, sets a PR, earns a badge or ranks up"; network error with Retry). Any header goes in as a built element, never a bare function
- [ ] `WorkoutSummaryScreen`: the "Shared with your followers" line with Undo, shown after the PR, rank-up and unlock moments it already sequences, never on top of them
- [ ] Tests: each card type (including a shared workout, a hidden badge and "and 2 more"), the summary's share toggle starting off, the caption field appearing only with it on, and a failed share keeping the workout, share and remove from a saved workout, paging, each empty state, Undo on the summary, Remove, the Feed segment opening first

### Phase 5: Reactions that match the highlight, and notifications
One reaction per person per highlight (owner, 2026-11-11). A tap gives the themed reaction for the highlight's type; a long-press opens a picker with the themed one first, then 🔥 💪 👏 🎉 (owner, 2026-11-12). Choosing a different one replaces yours. The server stores `kind`: `themed` (drawn from the highlight's type, so it can't mismatch) or one of `fire`, `strong`, `clap`, `party`; anything else is a 400.
| Highlight | Reaction | Drawn with |
|---|---|---|
| `pr` | Laurel | the PR laurel in PR gold, the mark PRs already own |
| `badge` | Olive sprig | the sage olive leaves from the top badges' crown, never the pointed laurel |
| `rank_up` | Torch | a torch in the new rank's colour from `GREEK_RANK_COLORS` |
| `workout` | Laurel | the same PR laurel, in the theme's accent colour rather than gold when the workout set no PR |

- [ ] `feed_reactions`: `id`, `event_id` (FK → `feed_events.id`, CASCADE), `user_id` (CASCADE), `kind` (String(10)), `created_at`; unique on (`event_id`, `user_id`). `PUT /api/social/feed/<int:event_id>/reaction` (`{ kind }`, default `themed`; 240 per hour) creates or swaps; `DELETE` removes. Both idempotent (a toggle endpoint double-fires on a double tap); 404 unless the viewer can see the highlight. `GET /api/social/feed/<id>/reactions` lists who and with what, through `visible_user_ids`. Feed cards gain `reaction_count`, `top_kinds` (up to 3, most used first) and `viewer_reaction` (the kind, or null)
- [ ] `components/social/ReactionButton.tsx`: tap gives the themed reaction (or removes yours, whichever kind it is); long-press opens `ReactionPicker` (themed mark first, then the four emoji, a light haptic on open). Optimistic, put back with a toast on failure. Shows your reaction filled when given, and beside it `top_kinds` with the total ("🔥 💪 5"); tapping the total opens the list grouped by kind. Any motion follows Reduce Motion (`utils/motion.ts`). VoiceOver: the button is "Give a laurel" / "Laurel given, 5 reactions", and an accessibility action "More reactions" opens the picker, since long-press isn't discoverable with VoiceOver
- [ ] The three reaction marks are new art at a small size: draw them once in `components/social/reactionArt.tsx` from the existing laurel and olive geometry (`utils/frameArt.ts`, `constants/badgeArt.ts`) so they stay in step with the originals. Gold for PRs comes from `colors.prGold`, never a hex
- [ ] `utils/social_push.py`, called after the commit and wrapped so a push failure never fails the request. `DeviceToken` holds one token per user. Types and copy: new follower of a public profile ("alex started following you"), a follow request to a private one ("alex wants to follow you"), a request accepted ("alex accepted your follow request"; a decline never pushes), the first reaction on a highlight ("alex gave you a laurel for your Bench Press PR", or "alex reacted 🔥 to your Bench Press PR"; more within an hour don't push), a group invite (Phase 6), and a followed user's rank-up ("alex reached Demigod"). PRs and badges from people you follow don't push: they would be daily noise
- [ ] Switches: `User.notify_follows`, `notify_reactions`, `notify_highlights`, `notify_groups` (added in Phase 1). Each push honours the recipient's switch and the visibility filter
- [ ] Throttle: at most 5 social pushes per recipient per day (`DeviceToken.social_push_day` and `social_push_count`). Check `send_push` chunks large token lists; Expo takes 100 per request
- [ ] `App.tsx`: the notification response handler today only knows `live_workout`. Add `social_follow` and `social_accepted` (→ `UserProfile`), `social_request` (→ `FollowRequests`), `social_reaction` and `social_highlight` (→ the Social tab's feed), `social_group_invite` (→ `Groups`), for both the warm listener and the cold-launch path, navigating cross-tab with `initial: false`
- [ ] Tests: reacting twice is one row; a second kind swaps it; an unknown kind is 400; `top_kinds` order; un-reacting; can't react to what you can't see; each push type's recipients, switches and throttle; a blocked or suspended user never notified; routing for each `data.type`

### Phase 6: Groups
Ships in Release A, right after Phase 3; the group Feed tab waits for Phase 4 (owner, 2026-11-25). Small invite-only groups with their own leaderboards and feed (owner, 2026-11-11: groups yes, a shared streak no). Nothing in a group depends on every member training: no group streak, no shared goal that one person can break.

**Decisions inside this phase** (confirmed in Decision 9, 2026-11-12)
- Invite-only and unlisted: a group can't be searched. ~~or joined by link in v1~~ Changed (owner, 2026-11-25): a group has an **invite link** so friends who aren't on Aretē yet can join; it is still unlisted, so moderation stays on the name and photo
- Up to 25 members, up to 10 groups per person (owner, 2026-11-12)
- Any active member can invite; only the owner edits the name and photo or removes someone (owner, 2026-11-12)
- Being in a group is consent to be seen by its members: they see your leaderboard rows and highlights in that group even without following you, private profile or not. The invite says so before Accept. It does not make them followers and opens nothing outside the group
- A group photo, uploaded like a profile picture (owner, 2026-11-12). It is user content, so it is reportable and the admin Hide action covers it. With no photo, the group shows its initials on an accent colour
- Called "Groups" in the app (owner, 2026-11-12)

**Schema**
- [ ] `groups`: `id`, `name` (String(40)), `photo_url` (String, nullable), `color` (String(20), the fallback behind the initials), `owner_id` (FK → `user.id`), `created_at`, `hidden_at` (moderation)
- [ ] `group_members`: `id`, `group_id` (CASCADE), `user_id` (CASCADE), `status` (`invited` | `active`), `invited_by` (SET NULL), `created_at`, `joined_at`; unique on (`group_id`, `user_id`), index on (`user_id`, `status`)
- [ ] `_delete_all_user_data`: remove the user's memberships; a group they own passes to its longest-standing active member, or is deleted when none is left

**Server** (`routes/group_routes.py`, blueprint `group_bp`, same auth, schemas, limits and `require_social` as the rest)
- [ ] `utils/social.py` gains `shares_group(viewer_id, other_id)` and `group_member_ids(group_id, viewer_id)` (active members minus anyone blocked either way). `can_see_content` is not widened: group visibility applies only to `scope=group:<id>` reads
- [ ] `POST /api/groups` (`{ name, color }`, 10 per day): the creator becomes owner and an active member. `GET /api/groups`: your active groups (with member count and your rank on the default board this week) and your pending invites
- [ ] `GET /api/groups/<int:group_id>`: name, `photo_url`, colour, owner, members (`public_user_dict` each, invited ones marked for the owner). 404 unless you are an active or invited member
- [ ] `PATCH /api/groups/<id>` (owner: name, colour) and `DELETE` (owner). `POST /api/groups/<id>/photo` (owner) and `DELETE` to remove it: the same checks as `POST /api/me/avatar` (jpg, png or webp, 5 MB, an unguessable filename in the `static/avatars` pattern, the old file removed). Group deletion and admin Hide remove the file too
- [ ] `POST /api/groups/<id>/invites` (`{ user_id }`, 60 per day): any active member can invite someone they can see; 400 when full or the invitee is at 10 groups; a repeat is a no-op. `PUT /api/groups/<id>/membership` accepts your invite; `DELETE` declines it or leaves; `DELETE /api/groups/<id>/members/<int:user_id>` is the owner removing someone
- [ ] An owner who leaves hands the group to the longest-standing active member; the last member leaving deletes it
- [ ] **Invite links** (owner, 2026-11-25; mocked on the canvas, "Group invite links" row):
  - `groups.invite_code` (String(8), unique, random from an unambiguous alphabet, no 0/O/1/I) and `invite_code_reset_at`. One live code per group; any active member can see and share it; the owner can reset it, which kills the old one
  - Link: `https://aretefitnessapp.com/g/<code>`. Universal link when the app is installed (needs `associatedDomains` in `app.json` and an `apple-app-site-association` file served by Flask: a native change, so it changes the fingerprint and needs a store build; the social release is a store build anyway). Custom scheme fallback `aretefitness://g/<code>`
  - Without the app: a public web page at `/g/<code>` (a Jinja template like the legal pages, so it goes in the route guardrail test's `PUBLIC` set) showing the group's name, photo or initials and member count only, never member names, plus an App Store button, "I have the app", and the code in large type. A hidden or deleted group, or a reset code, shows "This invite has expired"
  - No deferred deep linking (iOS gives no reliable way to carry a link through an install without a third-party SDK). Instead, after signing up the friend taps the link again, or types the code: "Join with a code" on the Groups screen, and the onboarding Social step could offer it
  - `GET /api/groups/join/<code>` (any signed-in user, 30 per hour): name, photo, colour, member count, who shared it if known; 404 for a bad or reset code. `POST /api/groups/join/<code>`: joins as active. The same checks as an invite (25 members, 10 groups, blocks with any member mean a silent 404), plus the join screen states what members see before the button
  - Tests: a reset code stops working; full and 10-group caps; a blocked user can't join through the link; the public page leaks no usernames; the code alphabet and uniqueness; rate limit
- [ ] Blocks: you can't invite someone you've blocked or who blocked you, and two members with a block between them don't see each other's rows or highlights in the group. The group itself stays visible to both
- [ ] Leaderboards and feed: `scope=group:<id>` on the Phase 3 and Phase 4 routes swaps the member list for `group_member_ids` and nothing else, so every board works for a group the day it exists. 404 unless the caller is an active member
- [ ] Group totals for the header, display only: workouts, hours and volume this week summed over members, and how many of them trained ("7 of 9 trained this week"). No target, no streak, no penalty
- [ ] Reports: `target_type` gains `'group'`; admin can hide a group (name replaced by "Group" and the photo removed for members, creation of new invites stopped), remove just its photo, or delete it. Group names go through the same length and character checks as usernames
- [ ] Tests (`tests/test_groups.py`): create, invite, accept, decline, leave, remove; caps; a non-member gets 404 on the group, its board and its feed; an invited-but-not-accepted member sees the name and members only; a member's rows and highlights are visible in the group to a member who doesn't follow them and nowhere else; blocks inside a group; owner handover and last-member delete; account deletion; the boards loop from Phase 3 run again with a group scope

**App**
- [ ] `screens/SocialTab/GroupsScreen.tsx` (the Groups segment): your groups as cards (photo, name, members, your rank this week), invites at the top with Accept and Decline, a Create button, and an empty state that explains groups in one line
- [ ] `screens/SocialTab/GroupScreen.tsx`: header with photo, name and the week's totals, then Leaderboards (the same `BoardPicker` and `LeaderboardList`) and Feed (the same `HighlightCard` list) segments, and a members sheet. Menu: Invite, Edit (owner), Leave, Report
- [ ] `components/social/CreateGroupSheet.tsx` (name with a 40 counter, an optional photo through the same picker as the profile photo, and a colour picker for the initials fallback) and `InviteToGroupSheet.tsx` (search among people you follow and who follow you first, then anyone; already-invited and full states)
- [ ] The invite Accept screen states what members will see before the button
- [ ] Add the Groups segment to `SocialScreen`; register `Groups` and `Group` in `SocialStack` and `types.ts`
- [ ] Tests: the groups list and invites, create validation, invite flow, leave and owner-leave confirms, a group you were removed from (404 → back to the list with a toast), the scope switch on boards and feed

### Later, not planned in detail
- Profile links: `aretefitness://user/<username>` plus a public `aretefitnessapp.com/u/<username>` page (a new entry in the guardrail test's `PUBLIC` set), and group invite links
- Comments, behind the same report and block tools, with a profanity filter
- A badge track for reactions received (laurels, sprigs, torches). Keys name the rung, and it adds no Greek Rank points: the rank stays effort-only
- More highlight types: a Strength or Endurance Score milestone, a comeback (Nostos), a routine finished
- The chosen rank frame on public profiles (needs §4's server-side preferences). PR pins are not coming to the public profile (owner, 2026-11-11)
- "Overtaken on a leaderboard" push; week-long duels between two people; the Coach's weekly review mentioning friends (their data would go into an AI prompt, so the privacy policy changes first)

### Rollout
- [ ] Backend first: merge with `SOCIAL_ENABLED` unset, deploy, run the migration, turn it on for a test account, then set it
- [ ] No new native module is needed, so the fingerprint shouldn't change, but ship each social release as a store build anyway: App Review has to see other users' content with Report and Block in place. Two releases, Groups in the first (owner, 2026-11-25; see "Release order" under Changes from the design review). Later copy fixes can go over the air
- [ ] Seed the App Review demo account from `origin/main` (prod user 3): public, following a second seeded account that has highlights of each type, and in one group with it
- [ ] Docs: CLAUDE.md (the tab list, the `utils/social.py` checks, `feed_card` as the only way out, the boards registry, the flag), `API_ROUTES.md`, `docs/feature-reference.md` (env var, moderation runbook), CHANGELOG, and What's New as "• " bullets

### Done when
- [ ] A new account and an existing one both start private: a stranger sees only photo, username, name, bio and counts, and nothing from it on a leaderboard, feed or group until a follow is accepted. An unconfirmed username (if Phase 0 adds the flag) is unreachable everywhere
- [ ] A private profile shows a stranger and a pending requester nothing beyond photo, name, username, bio and counts, checked against the raw response; accepting the request opens the rest, and going public accepts everyone waiting
- [ ] Two accounts can find each other, follow, and compare on every board in the registry
- [ ] A PR, a badge and a rank-up each appear in a follower's feed without anyone posting, can be undone from the summary, and stop appearing when their switch is off; an import or an old-dated workout produces nothing
- [ ] Each highlight takes its own reaction, the author gets one push for it, and the count is right after reacting and un-reacting
- [ ] A group's members see each other on its boards and feed without following each other, a non-member sees nothing of it, and nothing in the app punishes a group for one member's missed week
- [ ] Block and report work from every place a person, highlight or group is shown; a report shows up in `/admin/reports`, and hiding a highlight or group or suspending a user takes effect at once
- [ ] Deleting an account removes every trace other users could see
- [ ] Privacy policy, terms and App Store privacy answers are live before the build that turns it on

---

## 🏆 12. PR Dashboard
> A dedicated screen for viewing personal records — recent PRs across all exercises plus workout-level records (best single-workout volume, best single-workout rep count) that aren't tracked as per-exercise PRs today.

- [x] **Backend — PR history foundation** (built 2026-08-11; design differs from the original sketch below because `PersonalRecord` rows are upserted in place — beaten PRs were never kept, so a history table was required)
  - [x] `PREvent` append-only table (`models.py` + migration `j8k9l0m1n2o3`): one row per PR moment with `previous_value` (beaten value, null on first PR) and a direct `workout_id` FK (the `set_id → Set → Exercise → Workout` chain breaks on set deletion — `SET NULL`)
  - [x] Every PR upsert branch in `workout_routes.py` (strength / cardio / duration) also appends a `PREvent`
  - [x] `_recompute_prs_for_templates` rewritten as a chronological replay through the same upsert helpers, so edit/delete rebuilds both current PRs and the event chain consistently
  - [x] `flask backfill-pr-events` CLI command (app.py) — replays all workouts for existing users (dry-run by default, `--apply` to write, `--force` to rebuild); **must be run against prod after deploy** or existing users see an empty dashboard

- [x] **Backend — dashboard + history endpoints** (`personal_record_routes.py`)
  - [x] `GET /api/personal-records/dashboard` — one round trip: paginated `recent_events` feed (with `improved_by` sign-normalized so cardio best_time deltas read positive; `estimated_1rm` excluded per the never-surface-as-PR rule; `?type=weight|reps|time|distance` filter), `workout_bests` (best single-workout volume + total reps, computed on read — no migration), and `stats` (PRs this month, PR streak = consecutive weeks with ≥1 PR, per-exercise days-since-last-PR for the 10 most-trained lifts)
  - [x] `GET /api/personal-records/history?exercise_template_id=&pr_type=` — ascending progression rows for the over-time tables/sparklines; `estimated_1rm` allowed here (as an "Est. 1RM trend" metric, never labeled a PR)

- [x] **`PRDashboardScreen`** (`screens/ProfileTab/PRDashboardScreen.tsx`, built 2026-08-12; visually revamped 2026-08-13 — "trophy case" direction)
  - [x] **"This Week's PRs" feed** — `GET /api/personal-records/dashboard` scopes `recent_events` to the last 7 days by default (`RECENT_FEED_WINDOW_DAYS` in `personal_record_routes.py`), **falling back to the user's most recent PRs regardless of age when the week is empty** (scoped to whichever type filter is active) so a quiet week doesn't leave the dashboard looking dead. The response's `recent_events_scope` (`'week'` \| `'all_time'`) tells the frontend which framing applies — title becomes "Recent PRs" (from "This Week's PRs") and a "No new PRs this week — here's your most recent" note appears above the feed when it's showing a fallback. Momentum stats (streak/this-month/days-since-last-PR) are unaffected — computed from the full history, not this window. An empty feed always means zero PRs of that (filtered) type have *ever* been recorded, since the fallback already exhausted all-time history first. Per-type icon badge, exercise name, PR label, value with a gold delta pill, relative date ("Today"/"Yesterday")
  - [x] Each PR card taps through to `WorkoutDetails` (ProfileStack has its own copy — no cross-tab hop needed)
  - [x] Filter chips (All / Weight / Reps / Time / Distance) re-filter the feed in place — header/hero/records/stalled/pins stay mounted, no full-page reload; a small inline spinner shows next to the section title while the new page loads
  - [x] "Workout Records" section — best single-workout volume + best rep count cards, icon badge each, tap to view the workout
  - [x] **Entry point: the whole Personal Records box on `ProfileScreen`** (`renderPRBar`) — the 3 switchable pinned-PR cards (unchanged swap-to-change-exercise behavior) now sit inside one tappable gold-**bordered** box (`colors.surface` fill, `PR_GOLD` border — not a filled gold background); tapping anywhere on it opens the PR Dashboard (nested swap-button `TouchableOpacity`s claim the touch responder first, so they don't also trigger navigation — standard RN behavior, not DOM bubbling). Dashboard header's right slot is a "View All" link (replacing the removed customize gear — see below) → `PersonalRecordsScreen`, the "all current bests" reference view, which also keeps its own gold banner back into the Dashboard
  - [x] Hero card — laurel-flanked weekly PR streak as the focal number, gold-bordered card, with PRs-this-month / total-PRs as a secondary row below a divider
  - [x] "Time Since Last PR" section — days-since-last-PR rows for the 10 most-trained lifts, urgency icon/color at 14d (watch) and 30d (stale, `colors.warmup`), tap → progression view. Own All/Weight/Reps/Time/Distance filter chips (independent of the feed's own chips above), switching client-side with no extra fetch — the dashboard endpoint already returns each exercise's `by_type` breakdown (per-category last-PR date + `weight_context`, grouped server-side by `(exercise_template_id, pr_type, weight_context)` so the most-recent weight is reported for `max_reps`, `null` when that exercise has never earned a PR of that type — those exercises drop out of a type-filtered view rather than showing a misleading "stalled since forever")
  - [x] **3-dot menu per feed card** ("View Chart" / "Share PR") replacing the two separate inline icons — same floating-`Modal` + tap-position pattern as `WorkoutLog.tsx`'s exercise menu; "Share PR" still renders `PRShareCard` (`components/PRShareCard.tsx`, modeled on `WorkoutShareCard`) off-screen via the existing `captureAndShare` helper
  - [x] **`PRProgressionScreen`** (`screens/ProfileTab/PRProgressionScreen.tsx`) — laurel-flanked "current best" hero card (with total improvement since the first recorded PR) atop a per-exercise PR-over-time **table** (Date | Value | Δ | Workout, newest first, current-best row marked with a trophy icon, rows tap → workout) + sparkline (react-native-gifted-charts), metric chips (Max Weight / Est. 1RM / Rep Record / Best Time / Best Distance / Longest Hold, shared list in `PR_METRIC_OPTIONS`) and per-weight / per-milestone context chips; shared value/delta formatting in `utils/prFormat.ts`
  - [x] ~~Customizable dashboard~~ — **removed 2026-08-18**: the gear icon → drag-to-reorder/hide-sections modal (`pr_dashboard_layout_${uid}`) was replaced by the "View All" link in that same header slot; sections now always render in a fixed order (hero, records, stalled, pinned progression)
  - [x] **Pinned Progression section** — pin/unpin exercises from `PRProgressionScreen`'s header (max 6, `pr_dashboard_pins_${uid}`, helper in `utils/prPins.ts`); each pinned card fetches its own history and renders a live sparkline + current value/delta (default series picked by `pickDefaultPrSeries` in `utils/prFormat.ts` — highest-priority metric with any events, most-recently-PR'd weight/milestone context), tap → full progression view
  - [x] **Consistent gold section headers** (`components/GoldSectionRule.tsx`, built 2026-08-19) — promoted from `PRDashboardScreen`'s original local `SectionHeader` (gold icon + uppercase label, a PR-gold sibling of the app-wide `SectionRule`) into a shared component, then applied everywhere a PR-gold section exists: all four Dashboard sections incl. the "This Week's PRs"/"Recent PRs" feed title (now with an icon + optional trailing `right` accessory for the filter-loading spinner), a new "Progression" header on `PRProgressionScreen` (previously had **no** section labeling at all above its chart+table), and `PersonalRecordsScreen`'s muscle-group headers (Max Weight/Max Reps sorted by muscle) + per-exercise headers (Time tab) — previously a fourth, different plain-strip style
  - [x] **`PersonalRecordsScreen` rows tap through to Progression** (built 2026-08-19) — every row across all three tabs (Max Weight default + by-muscle, expanded Max Reps accordion entries, Time tab) now navigates to `PRProgressionScreen`; previously this was the one PR surface with no path to a chart. The Max Reps accordion header still toggles expand/collapse unchanged — only the expanded weight/reps rows underneath it navigate
  - [x] **Real axes + `isAnimated` on both charts** (built 2026-08-19) — `PRProgressionScreen`'s chart and the Dashboard's pinned-card sparklines were axis-less "shape only" sparklines; both now show a recessive x-axis (compact `M/D` labels via new `fmtChartDate` in `utils/prFormat.ts`, one per data point) and y-axis (value ticks, dashed rules), plus `isAnimated` on mount. Y-axis ticks are guaranteed whole numbers via a new `formatChartYLabel` helper (`roundToDigits={0}` alone can still leave a fractional label on the offset-derived bottom tick) — used as `formatYLabel` on both charts. Progression's chart also dropped `disableScroll` — a long history now scrolls horizontally instead of squeezing labels until they collide, matching `StrengthScoreScreen`'s established chart convention (`yAxisLabelWidth`, `xAxisTextNumberOfLines`, muted `colors.border`/`colors.textSecondary` axis styling)
  - [x] **Progression pre-selects the metric/context actually tapped** (built 2026-08-20) — every entry point into `PRProgressionScreen` (feed card, feed 3-dot menu, stalled row, pinned card, all `PersonalRecordsScreen` rows) now passes the specific `prType`/`weightContext` that was tapped through new optional `PRProgression` route params, instead of always landing on the highest-priority metric; the fetch effect only falls back to the old auto-pick (`PR_METRIC_OPTIONS` priority order) when the seeded type turns out to have no history for that exercise (e.g. `time` is ambiguous between `best_time`/`max_duration` and is deliberately left unseeded, via `stalledCategoryToPrType` in `utils/prFormat.ts`). "Time Since Last PR" rows also gained a subtitle: in "All" mode it names which category (Weight/Reps/Time/Distance) actually produced the shown day-count — and whenever that category is Reps (in "All" mode or with the Reps segment active) it also shows the weight the rep record was set at (the category-selection logic itself was revised 2026-08-23, see below)
  - [x] **Pinned Progression moved above Time Since Last PR; both PR-type pickers switched from pill chips to a segmented control** (built 2026-08-22) — fixed section order is now Hero → Workout Records → Pinned Progression → Time Since Last PR → feed. The independent All/Weight/Reps/Time/Distance pickers (stalled section + feed) are now one connected 5-segment bar instead of two rows of separate pill buttons — same state/behavior, just a single bordered bar with hairline dividers between segments and the active one accent-tinted. Later promoted into a shared, generic `components/SegmentedControl.tsx` (see below) once `PRProgressionScreen` needed the same picker
  - [x] **Pinned charts animate once per dashboard visit, not on every re-render; pin any PR type per exercise; smarter pickers on Progression** (built 2026-08-22)
    - Pinned Progression's sparkline cards were re-animating (`isAnimated`) on every unrelated dashboard state change (e.g. switching the feed's filter), because `FlatList`'s `ListHeaderComponent` was handed a bare render function — a fresh identity every render, which can force React to remount that subtree. Fixed two ways: (1) `ListHeaderComponent={renderHeader()}` now passes an already-built element instead of the function, and the pinned section was extracted into its own `React.memo`-wrapped `PinnedProgressionSection` component so unrelated state changes don't touch it; (2) belt-and-suspenders — a `pinsAnimatedRef` in `PRDashboardScreen` flips true after the charts' first real-data paint and is threaded down as `isAnimated={animate}`, so even a forced remount can't replay the entrance animation after the first one for that screen visit
    - **Pin any PR type**, not just one pin per exercise — `PRPin` (`utils/prPins.ts`) gained optional `prType`/`weightContext`; pins are now keyed by `pinMatches`/`pinSlotKey` (exercise + type + context) instead of exercise id alone, so e.g. Max Weight and Rep Record on the same lift can be pinned as two independent cards. `PRProgressionScreen`'s pin button now pins/unpins whatever metric+context is currently selected. Legacy pins (saved before this shipped, no `prType`) loosely match any type on that exercise and keep falling back to `pickDefaultPrSeries`'s old auto-pick
    - **`PRProgressionScreen` picker overhaul**: the metric selector (Max Weight/Est. 1RM/Rep Record/etc.) switched from wrapping chips to the new shared `SegmentedControl`; the weight/milestone context selector (rep records per weight, cardio bests per milestone) replaced its wrapping chip row with a horizontal snapping list — the selected value sits centered under a marker, tap or scroll-and-settle to pick a different one
    - Fixed the progression table's "Workout" column header wrapping onto two lines on narrow screens (`numberOfLines={1}`)
    - Fixed the pinned sparkline chart overflowing its card: gifted-charts renders `yAxisLabelWidth` *in addition to* the `width` prop (the y-axis label column sits outside the plot area), so the plot width now reserves for it (`PIN_CHART_PLOT_W = PIN_CHART_W - PIN_CHART_Y_LABEL_W`) instead of sizing the chart to the card's full available width and then adding the label column on top
  - [x] **"Time Since Last PR" All mode now surfaces the STALEST category, not the most recently-hit one** (built 2026-08-23) — the aggregate `days_since_last_pr`/`last_pr_at` per exercise (`personal_record_routes.py`) previously tracked whichever category (Weight/Reps/Time/Distance) had been PR'd most recently; since rep PRs are earned far more easily/often than weight PRs, that trivially meant "All" almost always showed Reps, masking genuinely stalled categories like Weight. The aggregate now tracks whichever category has gone the **longest** without a PR instead, with a new `stalest_category` field telling the frontend which one — `stalledRowCategory` (`PRDashboardScreen.tsx`) now just reads it directly instead of re-deriving a (most-recent, and therefore Reps-biased) winner client-side
  - [x] **Progression's weight-context picker lists contexts smallest to largest** (built 2026-08-23) — `contexts` (`PRProgressionScreen.tsx`) previously listed weights in whatever order they were first PR'd (Map insertion order), now sorted ascending by value for display; which context defaults in when the metric changes is unaffected — computed separately (`firstSeenContext`, the chronologically-first one) so the display sort doesn't also silently change the default selection
  - [x] **Fixed duplicate y-axis labels and misaligned points on narrow-range charts (e.g. Rep Record)** (built 2026-08-23) — both PR charts (`PRProgressionScreen`'s and the Dashboard's pinned sparkline) padded the raw min/max by a percentage and let each tick's *label* round independently (`roundToDigits`/`formatChartYLabel`); for a series spanning only 1-2 reps that could produce ticks like 7, 7.75, 8.5, 9.25, 10 — which round to 7, 8, 9, 9, 10, showing "9" twice — and let labels drift out of sync with where points actually plotted. New `computeChartYAxisRange` (`utils/prFormat.ts`) snaps the whole range to whole-number, evenly-divisible steps up front instead (the same technique `StrengthScoreScreen`'s score-history chart already used, now shared), so both charts derive their axis and their points from the exact same numbers
  - [x] **Pinned card's Rep Record subtitle now says "Max Reps"** (built 2026-08-23) — was reusing `PR_METRIC_OPTIONS`' "Rep Record" label (meant for Progression's own metric picker); the pinned-card subtitle now special-cases `max_reps` to "Max Reps", matching the label this PR type gets everywhere else it's shown
  - [x] **Weekly weight/reps momentum shown next to "This Week's PRs"** (built 2026-08-23) — the dashboard endpoint now sums `value - previous_value` across the last `RECENT_FEED_WINDOW_DAYS` (7) for `max_weight` and `max_reps` `PREvent`s (`stats.weekly_weight_increased`/`weekly_reps_added`; first-ever PRs, with no `previous_value`, don't contribute — same convention as every other `improved_by`-driven delta), independent of the feed's own `?type=` filter so it doesn't flicker/change as the user taps chips. Rendered as a compact "+35 lbs · +8 reps" accessory in the feed's `GoldSectionRule` `right` slot (yields to the filter-loading spinner while one is active), hidden entirely when both totals are zero. `PREvent.improved_by` is a plain Python method, not a DB column, so it can't be summed in SQL — the route recomputes the delta directly from `value`/`previous_value`, which is safe here since neither `max_weight` nor `max_reps` improve downward (only `best_time` does)

- [x] **Near-PR hint during logging** (built 2026-08-12) — `WorkoutLog` prefetches current max-weight PRs once on open (`GET /api/personal-records`); while a strength set is focused (not warm-up/done/bodyweight), a gold hint renders under the row via `nearPrHint` in `utils/prFormat.ts`: within 5% below PR → "5 lbs from your 250 lbs PR", tie → "Ties your … PR", above → "Beats your … PR!". Threaded `WorkoutLog → ExerciseBlock → SetRow` as a focused-set-only prop so ExerciseBlock's `React.memo` still skips untouched exercises

---

## 📅 13. Weekly Summary
> A recap card summarizing the user's past week — workouts, volume, distance, PRs, bodyweight change. Surfaces automatically on the Dashboard at the start of each new week, and is always viewable from the Progress section.

- [x] **Backend** (`routes/stats_routes.py`)
  - [x] Add `GET /api/stats/weekly-summary?week=<iso-week or date>` (default: most recently completed week) returning: workout count, total volume, total reps, total cardio distance (per unit), PRs earned that week, bodyweight change (first vs. last entry in the week, or vs. prior week's last entry)
  - [x] Only include fields the user actually has data for that week (e.g. omit distance if no cardio logged) so the frontend can conditionally render sections
  - [x] Include muscle group breakdown for the week — reuse the `muscle_sets` query from `GET /api/stats/muscle-volume`, scoped to the summary's week, to surface most-trained muscle group
  - [x] Include which days of the week had a workout (array of dates or weekday booleans) for a Mon–Sun consistency dot row
  - [x] Include total training time — sum of `Workout.duration` across the week's workouts
  - [x] Include "most improved lift" — the exercise with the largest estimated-1RM increase over the week (compare first vs. last `estimated_1rm` PR snapshot in range, or recompute from sets) — recomputed from `Set` data via Epley 1RM (this week's best vs. last week's best), since `PersonalRecord` rows have no history
  - [x] Include a 4-week rolling average (volume, workouts) alongside the single prior-week comparison, so the week-over-week delta isn't thrown off by one unusually big or skipped week
  - [x] Include avg RPE for the week, only when the user has RPE enabled (`workout_show_rpe_${uid}`) and has logged any RPE values that week
  - [x] Include total calories burned for cardio activities — turned out NOT to need new persistence; ported `cardioCalories.ts`'s MET-table formula into Python and recompute weekly from already-stored `Set.cardio_duration`/`distance` fields

- [x] **Dashboard surfacing**
  - [x] On app open, if it's a new week (Mon by default, or user's configured week start) and last week has ≥1 workout logged and the summary hasn't been shown yet, show the Weekly Summary card/modal
  - [x] Persist "last shown week" to AsyncStorage (per-user key) so it only appears once per week
  - [x] Dismiss/close leads back to normal Dashboard

- [x] **`WeeklySummaryScreen` or card** (Progress section of Training tab)
  - [x] Always-accessible entry point to view the most recent (or a past) weekly summary, not just the auto-popup
  - [x] Stat rows conditionally rendered per the backend response: Workouts, Volume, Distance, PRs earned (list), Bodyweight change
  - [x] Reuse `PR_TYPE_LABELS` / stat card styling patterns from `WorkoutSummaryScreen.tsx` for visual consistency
  - [x] Show delta vs. the prior week (▲/▼ %) for workouts and volume — reuse the `last_week_total` comparison pattern already computed in `GET /api/stats/muscle-volume`
  - [x] Also show the 4-week rolling average alongside the single-week delta, so a spike/dip reads in context rather than in isolation
  - [x] Tie workout count to the user's `workout_weekly_goal_${uid}` — show "3/4 workouts toward your goal" instead of a bare number
  - [x] Surface the current weekly streak (already tracked, dashboard 🔥 badge) inside the summary card
  - [x] Most-trained muscle group line ("Chest was your focus this week")
  - [x] Mon–Sun dot row showing which days had a workout
  - [x] Total training time stat alongside Volume/Reps
  - [x] "Most improved lift" callout when applicable (exercise + 1RM gain)
  - [x] Avg RPE stat, shown only when the user has RPE enabled and logged any that week
  - [x] Calories burned stat (cardio weeks only), once the backend persists/derives it

- [ ] **Push the recap, don't just wait for app open** — fire a push via the existing APScheduler re-engagement job (`app.py`) each week alongside the in-app popup, so a user who doesn't open the app Monday still gets "Your week: 4 workouts, 12,400 lbs 💪"; tapping deep-links into `WeeklySummaryScreen`

---

## 🧠 14. Smart Training Assists
> Newer feature ideas that build on infrastructure already in place — set types, the coach injury profile, and the AI generation endpoint.

- [ ] **Auto warm-up set suggestions** (`WorkoutLog.tsx`)
  - [ ] When a user enters their first working-set weight for an exercise, offer to auto-insert 2–3 warm-up sets (e.g. 40% / 60% / 80% of that weight) using the existing `set_type: 'W'` support
  - [ ] Rounds suggested weights to the user's plate increment (`weightDelta`, already used for the −/+ keyboard buttons)
  - [ ] One-tap "Add warm-ups" action, editable/removable like any other set afterward

- [x] **Exercise substitution for flagged injuries** (built 2026-10-08) (`CoachProfileModal.tsx` injuries field + `ai_routes.py`)
  - [x] `GET /api/exercises/<id>/alternatives` — same primary `muscle_group`, different equipment, excluding exercises that hit the user's flagged injury area (reuse the injury list already collected in the coach profile)
  - [x] Surface a "Swap exercise" option in `ExerciseBlock`'s 3-dot menu that opens a small picker of alternatives instead of the full exercise library
  - [x] AI coach already asks about injuries — use the same data here instead of collecting it twice

- [x] **Plateau / deload nudge** (built 2026-10-08, advice only) (depends on §10 "PR velocity" being built first)
  - [x] When `GET /api/stats/pr-velocity` reports a plateau (<1%/month over 8 weeks) for a lift the user trains regularly, show a one-time dismissible card on `CoachScreen`: "Bench Press has plateaued — consider a deload week"
  - [ ] Tapping it could pre-fill an AI-generated deload routine via the existing `POST /api/ai/generate` flow (lower volume/intensity for a week)

---

## 🏋️ 15. Exercise Details Upgrade
> Revamp `ExerciseDetailScreen.tsx` — merge About + top-level stats into a single "Overview" tab, replace thin/generic descriptions with real per-exercise content, and polish the tab-switch animation. Grounded in a read of the current file: About and Stats are two separate tabs today (3 tabs total: About / Stats / History), and `description` resolves via a fallback chain (wger.de fuzzy name search → route-param `description`, which no navigation call site actually passes → one of 9 generic per-muscle-group blurbs → a hardcoded generic default) — so almost every exercise ends up with either a possibly-wrong wger match or the same shared paragraph as every other exercise in its muscle group.

- [x] **Merge About + stats into a single "Overview" tab**
  - [x] Collapse the 3-tab layout (About / Stats / History) down to 2 (Overview / History) — Overview combines the muscle pills, `MuscleDiagram`, description, and the single-number stat cards currently in Stats (Estimated 1RM, Max Weight, Max Vol/Set, Max Reps, Total Sets, Total Reps, Workouts for strength; Total Distance, Total Time, Avg Pace, Sessions for cardio)
  - [x] Decide where the three time-series charts (1RM/max-weight/volume over time, currently under Stats' Progress section with a 1M/3M/6M/All range toggle) land in the merged layout — e.g. a collapsible "Show more" below the stat grid (matching the pattern already used on Strength Score's hero card) so Overview doesn't get overly long
  - [x] Handle the cardio/strength asymmetry explicitly — cardio exercises currently get no muscle pills/diagram and no charts at all; decide what (if anything) fills that space in the merged Overview rather than leaving it blank

- [x] **Real per-exercise description content**
  - [x] Replace the wger.de fuzzy-match + generic-muscle-group-blurb fallback chain with actual per-exercise text
  - [x] Decide sourcing: hand-curate for the seeded library exercises vs. one-time AI-generate-and-cache (e.g. a `description` column added to `ExerciseTemplate`, populated once via a backend script, spot-checked before shipping)
  - [x] Keep a sane fallback for custom (user-created) exercises, which have no curated text to draw from

- [x] **Show Strength Score rank inline in Overview**
  - [x] For lifts with strength-standards data, surface the same percentile/rank badge used on `StrengthScoreScreen`'s lift rows directly in Overview, linking out to the full Strength Score screen instead of requiring a separate trip there

- [x] **Smoother tab-switch animation**
  - [x] Replace the current fade-out → swap tab → fade-in (two sequential 100ms `Animated.timing` calls) with a single crossfade (old content fading out while new content fades in at the same time) — still plain RN `Animated`, not Reanimated (worklets crash at runtime in this app)

---

## 🤖 16. AI Coach Upgrade
> Better insights and better-generated workouts, grounded in what the AI Coach context builders actually feed the model today. Insights (`POST /api/ai/insights`) and generation (`POST /api/ai/generate`) are both real Claude Haiku calls with a context-building step, not rule-based — but the context is thinner than it could be: insights never call the existing `compute_most_improved_lift`/`compute_most_improved_cardio` helpers (only Weekly Summary does), and neither insights nor generation know what day of the week it is or what the user's own routine schedule looks like beyond its name — only rolling 7/14/28-day set counts.

- [x] **Feed "most improved lift" (and cardio) into AI Coach, not just Weekly Summary**
  - [x] Call `compute_most_improved_lift`/`compute_most_improved_cardio` (`utils/lift_progress.py`/`utils/cardio_progress.py`) from `_build_insights_context` (`ai_routes.py`) too, and surface a genuine recent win as its own insight rather than relying on the LLM to notice a PR buried in the raw `top_prs` list (which today only includes `estimated_1rm` PRs anyway — no cardio PR types feed insights at all)
  - [x] Also feed the recomputed most-improved result into `_build_user_context` (used by `POST /api/ai/generate`) so newly generated routines/templates can factor in a lift that's trending well (e.g. don't deload something that just hit a new PR)

- [x] **Give the coach real day-of-week / weekly-schedule awareness**
  - [x] Today's insight context only knows raw rolling-7-day set counts per muscle group (`_build_insights_context`) — it has no idea what day it is, and no knowledge of the user's routine schedule beyond its *name* (`active_routine_name`)
  - [x] Read the active routine's day rotation (`RoutineDay`, ordered by `day_order` — there's no weekday field, so "next up" is inferred from workout history via `_routine_rotation_context`, matching the most recent `Workout.name` against a day's `label`) so the coach can tell "Legs: 0 sets so far, but Leg Day is next in rotation" apart from "Legs: 0 sets, no leg day anywhere in this split — genuinely under-trained"
  - [x] Pass the current day-of-week and rotation position into the prompt context, so `_build_insights_prompt`'s MEV/MRV flags (`OVER MRV`, `below MEV`, `not trained recently`) stop firing prematurely for muscles the split simply hasn't reached yet
  - [x] Apply the same day-of-week/rotation awareness in `_build_user_context` — `POST /api/ai/generate`'s "prioritise undertrained muscles" directive had the identical premature-judgment risk

- [x] **RPE-based fatigue signal**
  - [x] Insights currently only flag overreaching by comparing rolling set counts against `MUSCLE_MRV`/`MUSCLE_MEV` — `Set.rpe` is already logged but never read by `_build_insights_context`
  - [x] When recent sets for a muscle group (≥3 RPE-logged sets this week) average 9+ RPE, surface that as its own distinct `HIGH FATIGUE` flag (real fatigue, not just volume) even when set count alone looks fine — gated on RPE data actually being present rather than the on-device `workout_show_rpe_${uid}` toggle, which the backend can't see

- [x] **Distinct color for achievement insights**
  - [x] `renderInsightCard`'s left-border priority color currently only distinguishes `high`/`medium`/everything-else (`colors.danger`/`colors.warmup`/`colors.accent`) — give `type: 'achievement'` its own positive treatment (e.g. `colors.save`) so a genuine win visually reads differently from a routine reminder or neutral suggestion

- [x] **Wire the unused "Notes to Coach" field into generation**
  - [x] `CoachProfile.notes` (the "Notes to Coach" free-text field) is saved from `CoachProfileModal.tsx` but never sent to `POST /api/ai/generate` — `AiGenerateSchema` has no `notes` field at all. Either send it through and let the model factor it in, or remove the input if it's meant to stay cosmetic

---

## ✍️ 17. Copy Polish — Remove Em Dashes from User-Facing Text
> Em dashes (—) are all over UI copy, toasts, empty states, onboarding text, and the legal pages — they read as AI-generated. Swap for a period, comma, or colon depending on the sentence. Code comments are fine as-is (not user-facing); this is about strings a user actually sees. Full audit below, grouped by file.

- [x] **Onboarding & auth**
  - [x] `OnboardingPersonalInfoScreen.tsx:95` — "Totally optional — you can add..." → period
  - [x] `OnboardingTutorialScreen.tsx:53,87,92` — carousel copy ("AI Coach — personalised...", "training — when to push...", "your goals — no fluff.") → colon / period
  - [x] `OnboardingScreen.tsx:89,98,99,261` — AI-onboarding chat bot lines ("Got it —", "Perfect —", "right now —", "your program —") → comma / period
  - [x] `ResetPasswordScreen.tsx:233` — "Sent — check your email" → period

- [x] **Toasts & empty states**
  - [x] `PRProgressionScreen.tsx:52` — "...up to N exercises — unpin one first." → period
  - [x] `PRDashboardScreen.tsx:480,588` — "No new PRs this week — here's..." / "...yet — keep training!" → period
  - [x] `MeasurementsScreen.tsx:316,364,401` — "No entries/measurements/photos yet — tap..." (×3) → period
  - [x] `CreateRoutineScreen.tsx:331` — "No templates yet — create one first" → period
  - [x] `CoachScreen.tsx:788,1183` — "No routines/active routine/data — ..." → period
  - [x] `TemplateDetailScreen.tsx:295` — "No exercises yet — tap Add..." → period
  - [x] `GPSCardioScreen.tsx:333,443,517` — "Screen will stay on —", "Saved offline —", "GPS tracking still works —" → period
  - [x] `WorkoutLog.tsx:1237` — "Saved offline — will sync when connected" → period

- [x] **Coach / Strength Score copy**
  - [x] `CoachScreen.tsx:914,1258,1271` — "Hey {name} —...", subtitle lines → comma / period
  - [x] `WorkingSetsInfoModal.tsx:27,30,31,32,54` — MEV/MAV/MRV definitions → colon per definition, period for the closing caveat
  - [x] `StrengthScoreScreen.tsx:304,309,449,765,786` — bodyweight captions + info modal copy → period / colon; the Epley formula line (786) had two em dashes bracketing a parenthetical, swapped for actual parens

- [x] **PR labels & summaries**
  - [x] `WorkoutSummaryScreen.tsx:192,203,226` — "Your first workout — incredible!", "{exercise} — new {type} PR!" (×2) → period / colon
  - [x] `WorkoutDetails.tsx:460,481` — "{exercise} — {PR label}" (×2) → colon
  - [x] `PersonalRecordsScreen.tsx:317` — "PR Dashboard — recent PRs, streaks & records" → colon
  - [x] `GreekRankIntroScreen.tsx:61` — "...to Aretē — the pinnacle of human achievement." → comma
  - [x] `PaywallScreen.tsx:29` — "AI Coach — generate routines & templates" → colon

- [x] **Legal / public pages (`routes/legal_routes.py`)** — highest visibility, worth doing first
  - [x] Homepage `<title>` and Greek Rank blurb (~line 12, 242)
  - [x] Privacy Policy `<title>` + body (~336, 353, 394–411) — the "Fitness data:" line and every third-party bullet (Anthropic/RevenueCat/Sentry/Resend/Expo/Apple-Google/Railway) use "— description", converted each to a colon after the `<strong>` tag
  - [x] Terms of Service `<title>` + body (~457, 508–509, 515, 538)

- [x] **Backend error messages (lower priority, dev-facing but user-visible on failure)**
  - [x] `ai_routes.py:580,617` — "AI service not configured — add..." / "anthropic package not installed — run..." → period

- [x] **Admin page (internal only, lowest priority)**
  - [x] `admin_routes.py:63` — "Exercise Images — Aretē Admin" → pipe

---

## 🏃 18. Endurance Score
> Cardio counterpart to the Strength Score: pace-percentile ranking for running, feeding the Greek rank's 45% performance slot as `max(strength_overall, endurance_overall)` so cardio-focused users have a real path to Aretē without diluting the strength score. Planned 2026-09-02 (full design discussion in session history).
>
> **Locked decisions:**
> - **Real pace standards** (min/km percentile tables by gender, mirroring `STANDARDS`' bodyweight-ratio tables), not relative-improvement scoring
> - **Running only in v1** — seeded `Running` + `Running (Treadmill)` templates get `standards_key='Running'` (pooled, like Bench Press across equipment). Cycling/rowing/walking still log + earn PRs but don't feed the score. Rowing is the natural fast-follow (Concept2 times are highly standardized) — per-key design already supports adding activities
> - **Two tiers**: Core (5K / 10K / Half / Marathon) 70% + Speed (400m / 800m / 1K / 1 Mile) 30%; missing tier drops and weights renormalize (same as strength). Speed tier is what makes sub-5K-only runners scoreable at all — they generate no core-distance PRs
> - **Best-within-tier, not mean-within-tier** — every stored short-distance `best_time` is linearly-scaled average pace from a longer run (systematically slower than a true effort), and all of a runner's per-distance times derive from the same runs, so a mean double-counts the extrapolation penalty. True interval efforts logged as separate sets DO produce accurate short-distance PRs and naturally dominate via the existing upsert (keeps fastest)
> - **`max()` blend, not average** — a lifter who never runs is completely unaffected; a hybrid athlete gets credit for their stronger discipline; trivially correct when one leg is missing
> - **Endurance-specific age anchors** (WMA age-grading curve), NOT the lifting Masters coefficients in `age_scaling_factor` — running declines differently with age
> - **Lookup is inverted vs. strength** — lower pace = better; interpolate downward, clamp at 99.9 fast / floor 1.0 slow
> - Draft pace table calibrated against recreational race-finisher distributions (sanity anchors, men: sub-20 5K ≈ 90th pct, sub-3:00 marathon ≈ high-90s, median marathon ~4:25; women ~12% slower per breakpoint). Keyed off `CARDIO_DISTANCE_MILESTONES` floats by import (1.60934, 21.0975, 42.195) so the join key can't drift
> - Unit safety verified: `_convert_stored_weights` only touches `max_weight`/`estimated_1rm`/`max_reps` — cardio `best_time`/`best_distance` values stay minutes/km regardless of kg↔lbs switches

### Phase 1 — Backend foundation (runners get a real Greek rank, no new UI) — built 2026-09-03

- [x] **`utils/endurance_standards.py`** (new file — keep the 460-line strength file focused)
  - [x] `PACE_STANDARDS[gender][distance_km][percentile] = min_per_km` for all 8 milestone distances, both genders
  - [x] `compute_pace_percentile(distance_km, gender, pace)` — downward interpolation, strength-style clamping
  - [x] `CORE_DISTANCES` / `SPEED_DISTANCES` tier constants — `CARDIO_DISTANCE_MILESTONES`/`CARDIO_DURATION_MILESTONES` were MOVED here (workout_routes now imports them from this file), so the pace-table keys share the exact floats PR rows are written with
  - [x] `endurance_age_factor(age)` — WMA-based piecewise-linear anchors (same interpolation pattern as `_AGE_FACTOR_ANCHORS`, different values)
  - [x] `compute_endurance_overall(per_distance_percentiles)` — best-within-tier, 70/30, renormalize missing tier
- [x] **Standards-key wiring**
  - [x] `SEEDER_STANDARDS_MAP` += `('running', None)` / `('running', 'treadmill')` → `'Running'`; seed.py's cardio loop now assigns `standards_key` (it never did before)
  - [x] Data migration `l0m1n2o3p4q5` backfilling `standards_key='Running'` on the two seeded global Running templates — applied + verified on local dev DB
- [x] **`strength_score()` updates** (`routes/strength_score_routes.py`)
  - [x] **Split the 422 gate**: `gender` missing → still 422; `bodyweight` missing → strength leg skipped (`overall`/`overall_rank` = `null`, not 0 — StrengthScoreScreen reads `missing_for_strength` to keep its "Log Bodyweight" gate), endurance + Greek rank compute normally
  - [x] `endurance_overall` from `best_time` PRs on `standards_key='Running'` templates (fastest pace per distance across pooled templates, endurance age credit before lookup)
  - [x] `performance = max(strength_overall, endurance_overall)` into `compute_greek_score`'s 45% slot
  - [x] Additive response fields: `endurance_overall`, `endurance.distances` breakdown (label/pace/percentile/rank/tier), `greek_score_components.endurance` + `.performance`
  - [x] Bonus: snapshot writes now skipped when there's no strength data (cardio-only users no longer accrue score-0 `StrengthScoreSnapshot` rows)
- [x] **Backend tests**: 22 unit tests (`tests/test_endurance_standards.py` — table integrity incl. monotonicity both axes + gender gap, interpolation/clamping, age factor, tier aggregation) + 4 route tests (`TestEnduranceLeg` in `test_stats_routes.py` — runner-without-bodyweight end-to-end, max() blend, strength-only unaffected, gender still gates)
- [x] Confirmed `test_unit_conversion_registry.py` still passes (no new weight columns)

### Phase 2 — EnduranceScoreScreen (parity with Strength Score) ✅ DONE

- [x] **`GET /api/stats/endurance-score`** — full payload: hero score + rank (reuse `STRENGTH_TIERS` percentile tiers — tier system is discipline-agnostic), tier breakdown, per-distance list (pace, percentile, rank badge, thresholds = pace needed at each tier boundary), history
- [x] **Snapshot history split**: add `score_type` column to `StrengthScoreSnapshot` (`server_default='strength'`) + migration; filter **all three** existing reads by `score_type='strength'` (`strength_score()`'s history query, its 24h-dedupe check, `/api/stats/strength-score/history`) or endurance snapshots pollute the strength chart
- [x] **`screens/TrainingTab/EnduranceScoreScreen.tsx`** — mirrors `StrengthScoreScreen` structure (hero ring, distance rows instead of lift rows, score-over-time chart via `computeChartYAxisRange`, share card via shared `components/share/ShareCardParts.tsx` chrome, rank-up celebration + `AsyncStorage` last-tier key pattern)
  - [x] Pace displayed in min/mi or min/km per existing `gps_distance_unit_${uid}` pref (stored values always min/km)
- [x] **Navigation**: register in `TrainingStack` + `navigation/types.ts`; entry tile on `CoachScreen` next to the Strength Score tile; add `/api/stats/endurance-score` to `PreloadScreen`'s preload list

### Phase 3 — Polish ✅ DONE

- [x] **`GreekRankScreen` Score Breakdown**: replace the single ambiguous "Strength" row with separate Strength + Endurance rows, higher one marked as the counting "Performance" component
- [x] Info-modal copy on both score screens explaining the `max()` blend + endurance methodology (best-within-tier, extrapolation caveat)
- [x] CLAUDE.md updates (new util file, new route, new screen, `score_type` column, 45%-slot formula) + CHANGELOG entry

### Phase 4 — GPS best-efforts extraction (fixes the interval-training gap) ✅ DONE
> **The gap**: `GPSCardioScreen` saves a session as one continuous recording — a track workout's fast 400m reps get averaged away with warmup/recovery jogs into one slow bout, so GPS-tracked interval training never produces true short-distance PRs (manual multi-set logging does — `_compute_and_upsert_cardio_prs` treats each set as its own bout). A Strava-style best-efforts scan makes speed-tier data honest for everyone, not just manual loggers.

- [x] **Best-efforts scan on GPS save**: from the recorded GPS points (timestamped route data already captured for `route_polyline`), find the fastest rolling window covering each milestone distance ≤ total run distance (400m / 800m / 1K / 1 Mile at minimum; longer milestones benefit too — a negative-split 10K contains a faster 5K than the run's average)
- [x] Feed extracted segment times into the existing PR pipeline (`best_time` upsert per milestone) alongside the whole-bout computation — upsert keeps the fastest, so this only ever improves PRs
- [x] Decide where the scan runs: client-side before save (has raw points + timestamps in memory; polyline encoding is lossy on timing) vs. backend (needs timestamped points persisted, not just the encoded polyline — likely a schema addition). Leaning client-side — no migration, data's already in hand at save time
- [x] Surface extracted best efforts on `CardioDetailsScreen` ("Best 1K: 4:32" chips) so users see what the scan found
- [x] Backfill consideration: historical GPS runs only have the lossy polyline (no per-point timestamps) — best efforts apply to new runs only; documented in CLAUDE.md and the migration

> **As built** (2026-09-23): the scan is client-side in `utils/bestEfforts.ts` and runs over the in-memory GPS points at save, since the encoded polyline drops per-point timing. Results persist as `cardio_best_efforts` rows on the Exercise — not recomputed — because `_recompute_prs_for_templates` rebuilds PRs from what's stored on the Exercise, so efforts living only in the POST body would be wiped by the next edit of any workout for that exercise. Each effort is fed to `_compute_and_upsert_cardio_prs` as one more bout, so no new PR logic was needed. Duration milestones were included as well as distance (furthest covered in 10/20/30/60 min → `best_distance` PRs). Windows are pause-aware (a `resumed` flag on each point, set where the live distance counter already skips the gap), interpolated at the exact milestone boundary, and gated on a plausibility floor plus a minimum point count so GPS noise can't bank an unclearable all-time PR. Editing a run's distance/duration by hand clears its efforts.

### Phase 5 — Cardio on the Coach Progress tab ✅ DONE
- [x] Distance metric on the Progress chart (`distance_km` per bucket, same counting rule as `_cardio_totals`), shown in the GPS distance unit
- [x] 3M range (13 weekly buckets) between 30D and 6M; every other week labelled so the narrow bars' dates don't collide
- [x] Range menu anchored to its button (`measureInWindow`), flipping above when there's no room below; previously fixed at `top: 120`
- [x] Metric tabs only for what the user has ever logged (all-time `metrics_logged` from the endpoint); nothing logged shows "Start logging to track your progress" with no tabs or range
- [x] Optional weekly distance goal (`workout_weekly_distance_goal_${uid}`, km): switch, -5/-1/+1/+5 and a typed value in the Weekly Goal modal; fill line on the card; goal line on the Distance chart. Display only, no streaks
- [ ] Verify on device: 3M label centring, the menu position on Android (edge-to-edge + `statusBarTranslucent`), and the modal's keyboard avoidance

---

## 📲 19. Home Screen Widgets
> Glanceable Aretē on the home screen and lock screen: this week's goal, your Greek Rank, and the next routine day, one tap from logging. Strength-first like the rest of the app, but every widget works for cardio users too. Planned 2026-09-17.
>
> **Constraints found while planning** (verify before building, since library support moves fast):
> - The app is managed/CNG: there are no committed `ios/` or `android/` folders, so widget targets must come from Expo config plugins and only exist in EAS builds (never Expo Go, same as HealthKit and GPS).
> - A widget can't call the API: the JWT lives in the app's SecureStore keychain item, which extensions can't read. The app has to push a small data snapshot out to storage the widget can read, and the widget renders from that.
> - `app.config.js` switches `bundleIdentifier` on `IS_DEV` (`com.aretefitness.app` vs `.dev`), so the iOS App Group and the widget extension's bundle ID must switch with it (`group.com.aretefitness.app` / `group.com.aretefitness.app.dev`), or dev builds write to a container the widget never sees.
> - Shares native groundwork with the Apple Watch plan (Pre-Launch section 7): an App Group, an extra Apple target, and EAS signing for it. Whichever ships first should set this up so the other reuses it.

### Decisions to make first
- [x] **iOS tooling**: `expo-widgets` (widgets written as React components with `@expo/ui`, CNG generates the extension, App Group and SwiftUI glue, no Swift). Stable from SDK 56; the app was upgraded 55 to 57 for it on 2026-09-23/24 (57 rather than 56 because 56 ships a Hermes memory regression). Rejected `@bacons/apple-targets`: hand-written SwiftUI can't be run or iterated on from this Windows machine. Still to confirm in the Phase 0 spike: EAS signs the extension for both bundle IDs
- [x] **Android tooling**: `react-native-android-widget` (2026-09-25). `expo-widgets` 57's Android side is a placeholder (its widget only draws its own name, with no data methods); real Android support lands in expo-widgets 58, so revisit once the app is on SDK 58 and one widget definition could serve both platforms. `react-native-android-widget` 0.22.1 has a codegen TurboModule and bridgeless `ReactHost` headless tasks, and its Android module compiled locally against RN 0.86
- [x] **Premium**: the Scores widget is Premium, with a locked state for free users (decided 2026-09-26). Weekly Goal, Greek Rank and Up Next are free
- [x] **Launch scope**: iOS first, Android after (decided 2026-09-25)

### Phase 0 — Spike (half a day, throwaway branch)
iOS spike on branch `spike/ios-widget` (2026-09-25): a small Streak widget (`widgets/StreakWidget.tsx`) showing the weekly streak Home already fetches, written through `utils/widgets.ts` from `DashboardScreen`'s `fetchStreak`. Setup found: `expo-widgets` generates an `ExpoWidgetsTarget` extension (bundle ID `<app>.widgets`) and the App Group; `Widget.updateSnapshot(props)` writes the props into the App Group and reloads the timeline itself, so no native `UserDefaults` module is needed. The widget layout is a function with a `'widget'` directive that babel ships as a string and the extension evaluates with the `@expo/ui/swift-ui` components as globals, so it can't use anything else from the app.
- [x] iOS: EAS `development` build installs, the widget can be added, and it shows the streak after Home loads (verified on an iPhone 2026-09-25)
- [ ] iOS: EAS credentials create the extension's bundle ID, App Group and provisioning profile. Dev bundle ID done 2026-09-25; production still to do on the first production build that includes the widget
- [x] Android: same Streak widget (`widgets/AndroidStreakWidget.tsx`, drawn by `widgets/androidWidgetTaskHandler.tsx`, registered in `index.js`). Verified on an emulator with an EAS `development` build 2026-09-25
- [x] Record the resulting setup steps in CLAUDE.md (plugin config, `widgets/` folder, lazy load, how to run a widget build) before building for real

### Phase 1 — Data bridge
- [x] **Snapshot schema** (2026-09-25, `utils/widgetSnapshot.ts`) (versioned, one JSON blob, only what widgets render): `version`, `updatedAt`, `userId`, weekly goal (`target`, completed day dates this week, current streak, optional distance goal in km plus this week's distance in km, and the GPS distance unit to show them in), Greek Rank (`rank`, `score`, `nextRank`, points to next, gate text from `utils/greekRank.ts`), scores (strength/endurance percentile + rank label, nullable), active routine (`name`, next day label + index for the deep link), units (`weight_unit`, GPS distance unit), accent color
- [x] **`utils/widgetData.ts`**: `writeWidgetSnapshot(partial)` merges the blob and hands it to each widget's `updateSnapshot` (iOS; which also refreshes it), or the Android library's update API. Grows out of the spike's `utils/widgets.ts`
- [x] **Write points** (reuse data already fetched, no new requests; the list as built is in CLAUDE.md, Home screen widgets): after `PreloadScreen` finishes, after a workout save or delete (weekly goal, streak, rank), after `greek-rank` / score fetches, on active-routine change, on weekly-goal or unit change
- [x] **Week rollover without opening the app**: store completed dates, not a count, and have the widget compute "this week" itself, so Monday morning shows 0/3 instead of last week's 3/3. iOS: add a timeline entry at next Monday 00:00 local
- [x] **Logout / account switch**: clear the snapshot in `AuthContext`'s logout and login paths alongside the existing `multiRemove`, and refresh widgets, so the next account never sees the previous user's rank. Widgets render a "Log in to Aretē" state when the snapshot is empty
- [x] Unit tests for snapshot building (week filtering across a Monday boundary, empty/logged-out state, cardio-only user with no strength score)

### Design (mock: https://claude.ai/artifact/AD5gF6dtvHxUFDt4moF3SA, revised 2026-09-26)
- Every widget carries the Aretē logo beside its label: a light version on dark widgets, dark on light. iOS shows it with `Image uiImage` from a file the app copies into `widgetsDirectory`; Android with `ImageWidget`
- Greek Rank, small, held by a gate: "Unlock by logging a Strength or Endurance Score" (medium keeps the full gate text). At Aretē there's no progress line; it says "Excellence"
- Up Next comes in small and medium. Small: routine name, day, a small muscle diagram and Start. Every day done: "Great Job! All N Days Complete" (an exclamation mark by request, an exception to the copy rule). Start opens a new workout with the day filled in
- Up Next's muscle diagram is the app's `MuscleDiagram` (front and back, the day's muscles highlighted), captured to a PNG with `react-native-view-shot` when the routine section is written, since neither widget runtime can draw `react-native-body-highlighter`'s SVG. One file per day, dark and light
- Scores comes in small and medium. Small shows one score, Strength or Endurance, picked when the widget is added (an expo-widgets `configuration` enum on iOS 17+, `widgetFeatures: 'reconfigurable'` on Android). Free users see a Premium lock in both sizes
- Lock screen (iOS): circular (weekly goal ring), rectangular (rank, progress, points to next), inline (workouts this week, beside the date)

### Phase 2 — iOS widgets
Built 2026-09-26 on `spike/ios-widget` (`widgets/WeeklyGoalWidget.tsx`, `widgets/GreekRankWidget.tsx`, props in `utils/widgetProps.ts`); not yet run on a device.
- [x] **Weekly Goal** (small, and medium): ring or dots for this week's workouts vs. goal, streak count, rank-colored accent. Tap opens Dashboard
  - When a weekly distance goal is set (`workout_weekly_distance_goal_${uid}`), a fill line under the dots as on the Coach card, reusing `distanceGoalProgress` from `utils/weeklyDistanceGoal.ts` so "15 / 15 mi" reads complete the same way in both. Medium size shows the numbers; small may show the line alone
- [x] **Greek Rank** (small + medium): rank name in its `GREEK_RANK_COLORS` color and icon, progress bar to the next rank; when held by a top-rank gate, show the gate requirement instead of points (same wording as the app). Tap opens the Greek Rank screen
- [x] **Lock screen** accessory widgets (plus the inline line beside the date): circular (weekly goal ring), rectangular (rank + progress)
- [x] Light/dark follow the system; use the stored accent for highlights (fixed sizes with `minimumScaleFactor` rather than Dynamic Type: a widget's size doesn't grow with the text)
- [x] Stale-data handling: if `updatedAt` is older than ~7 days, dim values and show "Open Aretē to update"

- [ ] Device check on the dev build. Done 2026-09-29: medium Weekly Goal, and Greek Rank in light and dark. Still to check: small Weekly Goal, the three lock screen widgets, taps open Home and Greek Rank, log out and in, and a Monday rollover (set the phone's date forward)

### Phase 3 — Android widgets
Built 2026-09-26 on `spike/ios-widget` (`widgets/androidWidgets.tsx`, drawn from the same `utils/widgetProps.ts` as iOS); not yet run on a device.
- [x] Weekly Goal and Greek Rank equivalents with the same snapshot and tap targets
- [x] Resizable layouts (2x2 small, medium from about 4 cells wide), with the widgets' own rounded corners. Not Material You dynamic color: the widgets use the app's accent and surfaces, as iOS does
- [x] Device check on an Android dev build: both sizes of each, light and dark, taps open Home and Greek Rank, and the hourly redraw rolls the week over on Monday

### Phase 4 — Up Next routine widget (both platforms)
Built 2026-09-29 on `spike/ios-widget` (`widgets/UpNextWidget.tsx`, `UpNext` in `widgets/androidWidgets.tsx`), small and medium, with the muscle diagram; not yet run on a device. Needs a new dev build on each platform (a new widget).
- [x] Small and medium widget: active routine name, today's "Up Next" day (same selection logic as the Dashboard Active Routine card: first day not completed this week, resetting to Day 1 each week), and a Log button
- [x] **Deep link**: `aretefitness://widget/up-next?routine=&day=` opens WorkoutLog pre-filled with that day. Add the route to linking config, including the cold-start and logged-out cases (queue the link until auth resolves)
- [x] Empty state when there's no active routine: "Pick a routine" linking to the Coach tab

### Phase 5 — Scores widget (small + medium, Premium)
> **After launch** (decided 2026-09-30): the widgets ship with Weekly Goal, Greek Rank and Up Next. The design is settled in the mock; this needs `isPremium` in the snapshot and a native per-widget setting for the small size's score, so a build on each platform.
- [ ] Medium: Strength and Endurance Score rings side by side (percentile + rank label), each hidden individually when that score has no data
- [ ] Small: one score, chosen when the widget is added; its own empty state when that score has no data
- [ ] Locked state for free users in both sizes: needs `isPremium` in the snapshot, written from PurchaseContext

### Phase 6 — Live Activity for an active workout (stretch, iOS)
Planned 2026-10-08. `expo-widgets` already has `createLiveActivity` (`start`, `update`, `end`, `getInstances`), `@expo/ui` `Text` takes `timerInterval` / `date` / `pauseTime` for a native ticking timer, and the plugin already sets `NSSupportsLiveActivities`. No Swift, no new target, no backend.

**Decisions**
- [x] **Replace the notification on iOS, keep it as the fallback.** Use the activity when it starts; fall back to `postLiveWorkoutNotification` for Expo Go, iOS < 16.2, Live Activities off in iOS settings, or a start error. The rest-over alert notification stays (an activity can't play a sound)
- [x] **Reuse `live_workout_notif_enabled`**, relabelled in Settings to "Live workout on lock screen". No new key
- [x] **No push updates.** The app updates the activity locally; elapsed time and the rest countdown tick natively from timestamps
- [x] **Apple Watch:** on iOS 18+ the activity mirrors to the Watch Smart Stack for free (glanceable state, no watchOS target). It does not log sets from the wrist, so the native watch app (section 7, Phase 2) stays a separate decision

**Step 0 — spike (throwaway branch, one EAS dev build; stop and rethink if any of these fail)**
Run on an iPhone 13 dev build 2026-10-08. A layout change needs only a Metro reload, not a build: the extension's Live Activity entry is generated by the plugin and the layout ships from JS.
- [x] Debug button starts / updates / ends a hard-coded activity
- [x] The native timer (`Text` `timerInterval` + `pauseTime`) keeps ticking with the app suspended; pause freezes it
- [ ] Every Dynamic Island region renders (compact, minimal, expanded). **Not verifiable on an iPhone 13** (no Island): only the banner shows. Keep the Island layouts simple and check them on an Island phone (14 Pro or newer) before shipping
- [x] An activity survives an app kill and `getInstances()` finds it on relaunch (count was 1)
- [x] `isStale` stays false after the stale date with the app closed: iOS doesn't re-draw the layout then, so a "Rest over" state keyed on it can't work. Dropped. At zero the countdown stops at 0:00 and the rest alert notification signals the end. The ~12 h "abandoned" dimming is dropped for the same reason (the orphan sweep is the backstop)

**Build**
Built 2026-10-08 (tests pass; verified on an iPhone 13 dev build). Deviations from the plan above: `clearSession` does NOT end the activity, because WorkoutLog calls it on every resume from minimized; the end points are explicit (save, discard in WorkoutLog and the mini bar, unmount without minimize, logout/login, cold-launch sweep in `WorkoutSessionProvider`). Dismissal is always `immediate` (no `after(date)`). No "Rest over" state or stale dimming (see the spike result).
- [x] `utils/liveActivityProps.ts` (pure): display strings, pause-adjusted `startedAtMs`, rest state (`running` with end time / `paused` with remaining / null), accent. Becomes the one copy of the "current exercise" rule now pasted in WorkoutLog and twice in AppTabs
- [x] `widgets/WorkoutLiveActivity.tsx`: lock screen banner + compact / minimal / expanded Island; added to `__tests__/widgetLayouts.test.ts`. Spike version written 2026-10-08 (`createLiveActivity('WorkoutLiveActivity', ...)`); no `app.config.js` entry is needed, since the plugin's generated bundle already includes the Live Activity and the layout ships from JS
- [x] `utils/liveActivity.ts`: lazy-required controller, serialized queue like `enqueueLiveNotifOp`; `startOrUpdateLiveActivity`, `endLiveActivity`, `endOrphanedLiveActivities`; returns whether an activity is active; no-op on Android / Expo Go
- [x] Start in the foreground when a non-edit WorkoutLog opens (ActivityKit needs a foreground start), including a restored session
- [x] Update on state change only: set toggled, exercise added/removed, workout paused/resumed, rest start/pause/resume/adjust/stop, and once at minimize (the context only gets the exercises on `saveSession`). Drop the rest state at minimize: `MinimizedSession` doesn't carry the rest timer
- [x] Both background effects (WorkoutLog, AppTabs) post the notification only when the controller reports no active activity
- [x] End on save success, discard, `clearSession`, and logout (`AuthContext`); `endOrphanedLiveActivities` on `AppTabs` mount when there's no stored session or workout backup
- [x] Deep link: `WIDGET_LINKS` entry + `widgetRouteFor` case so a tap reopens WorkoutLog
- [x] Settings: relabel the `live_workout_notif_enabled` toggle
- [x] Tests: props builder (pause math, rest states, exercise choice), controller ordering and no-op paths, end-on-clear (update the `WorkoutSessionContext` test's notifications mock), guardrail test for the lazy native import
- [x] Device checklist (iPhone 13, 2026-10-08, all passed): minimize, lock, rest ticking and reaching zero while locked, save, discard, kill and relaunch, Live Activities disabled (fallback notification), Island vs non-Island phone
- [x] Docs: Live Activity subsection in `src/workout-tracker-native/CLAUDE.md`
- [ ] CHANGELOG entry after checking `eas build:list`

**Open questions**
- [ ] A pause whose update fails (throttled / suspended) leaves the lock screen counting. Accept or mitigate?
- [x] GPS cardio runs (`GPSCardioScreen`) are a separate in-progress flow with their own timer: planned as Phase 7 below, together with minimizing a run
- [ ] Skip edit mode and "Perform Again" prefill; confirm restored sessions follow the same check
- [ ] Logout mid-workout: WorkoutLog may unmount without an end path, so `AuthContext` ends the activity directly (the orphan sweep is the backstop)
- [ ] Premium gating: assumed none

### Phase 7 — GPS cardio: minimize and Live Activity (planned 2026-10-08, not started)
Resolves the GPS question in Phase 6's open questions. Two features that depend on one change: **a run can't be minimized today because `GPSCardioScreen` owns the whole run**, and its unmount cleanup (`stopBackgroundTracking`, `stopLocationWatch`, `clearTimer`) ends tracking. Leaving the screen stops the run, which a `gps_run_checkpoint_${uid}` then lets the user recover on the next visit. A Live Activity can't outlive that either, so the run's state has to move out of the screen first.

**What exists:** the screen holds `trackingState` (idle/running/paused), `coords`, `distanceKm`, `elevationGainM`, the wall-clock timer (`baseElapsedRef` + `segmentStartRef`), and the location pipeline (`utils/gpsTracking.ts`: a background task when "Always" is granted, else a foreground watch + keep-awake). Per-fix logic (accuracy filter, `resumed` gap handling, climb, distance) runs inside `onLocationUpdate`'s `setCoords` updater, which calls `setDistanceKm` from inside the updater. Saving builds the POST body in `handleSave` (best efforts via `extractBestEfforts`, offline queue fallback).

**Decisions (the first two confirmed 2026-10-08)**
- [x] **One active session at a time.** A lifting workout or a GPS run, not both. Starting one while the other is open or minimized asks to finish or discard the other first. Reason: the mini bar, the Live Activity controller (`getInstances()[0]`) and the "one thing in progress" mental model all assume one; two would need a stacked bar and two activities for a rare case
- [x] **Back = minimize while a run is running or paused.** No confirm, the run keeps going. From idle, back just leaves. The mini bar's discard keeps the existing double confirm (`confirmDiscard`), since a route can't be re-walked
- [x] **The mini bar gets Resume (back to the map) and Discard only**, like a lifting workout. Pause/Stop stay on the screen. Revisit if testers want a Pause on the bar
- [x] **Separate Live Activity layout for runs** (`createLiveActivity('GpsLiveActivity', ...)`, its own props), sharing the controller. Distance and pace can't tick natively, so JS updates them (see below)
- [x] Android: minimize works the same; no Live Activity (its foreground service notification already shows the run)

**A. Pull the per-fix logic out (no behavior change; do first)**
- [x] (built 2026-10-08) `utils/gpsRun.ts` (pure): a state shape `{ coords, distanceKm, elevationGainM, climb, skipNext }` and `applyFix(state, loc)` doing the accuracy filter (`MAX_ACCURACY_M`), `resumed`, `addAltitude` and `haversineKm`. No setState inside another setState's updater. Also the elapsed math (`runElapsedSeconds`) and `buildGpsRunBody` (the POST body from `handleSave`)
- [x] Tests for it (`__tests__/gpsRun.test.ts`, 20 cases; the screen now holds one `RunState` and its 17 existing tests pass unchanged): a fix over 30 m accuracy is dropped; the first fix after a pause adds no distance and is marked `resumed`; climb only from accurate altitudes; elapsed across pause/resume; the body for each activity and unit (including `best_efforts` and the offline path's identical body)

**B. Move the run into a context** (built 2026-10-08; 10 new tests in `__tests__/GpsRunMinimize.test.tsx`, and `GPSCardioScreen.test.tsx` now wraps the screen in the provider. Account changes are handled by an effect keyed on the user id inside `GpsRunProvider`, not by `AuthContext`. **Not shippable without C**: until the mini bar exists, leaving a running run's screen keeps it recording with nothing in the app to show it)
- [x] `context/GpsRunContext.tsx`, provided next to `WorkoutSessionProvider`: owns the state above plus the location subscription (`onGpsLocation` / `watchPositionAsync`), the checkpoint writes, and `start` / `pause` / `resume` / `stop` / `discard`. It exposes the state and `runElapsedSeconds`; consumers tick their own 1 s display interval, like `MiniWorkoutBar` does for a workout
- [x] `GPSCardioScreen` becomes a view of the context. Its unmount cleanup no longer stops tracking, and `cleanupOrphanedTracking()` moves to the provider's cold launch, run only when there is no run to restore
- [x] Keep the crash flow as is: the 10-point checkpoint, and "Review & Save" on the next visit to the screen. Nothing about recovery changes
- [x] The screen's saving stays in the screen (modal, name, POST, offline fallback), reading the run from the context and `buildGpsRunBody`; save and discard call the context's `finish()`, which stops tracking and clears the checkpoint
- [x] The foreground-only fallback (no "Always" permission) keeps its keep-awake while minimized, since the watch only runs with the screen on; say so in the docs
- [x] Logout and login stop an active run (`AuthContext`, like the Live Activity end points) and clear its checkpoint only for the account that owned it

**C. Minimize, in the app** (built 2026-10-08. Deviations: the bar is its own component, `components/MiniRunBar.tsx`, rather than a generalised `MiniWorkoutBar`, since the two share only a look; the one-session rule lives in `GpsRunProvider.start()` (refuses while a workout is open or minimized) and `WorkoutLogScreen` (refuses a new workout while a run is active), the two places every start goes through; the bar hides while the map screen is open via `screenOpen` in the context. Back needed no code: since B, leaving the screen is minimizing)
- [x] Back button / swipe-back minimizes a run in progress
- [x] `MiniWorkoutBar` shows a run when one is active ("Run · 2.31 mi · 24:10", Resume, Discard), pulling the generalised "what is in progress" out so the bar has one source. The bar and the tab bar behave as for a workout (hidden while the screen is open)
- [x] Entry points: Dashboard's Cardio button goes to the screen when a run is already active instead of showing an idle Start; starting a lifting workout while a run is active, and a run while a workout is open or minimized, asks first
- [x] Update `__tests__/GPSCardioScreen.test.tsx` (19 cases) for the context, and add context and mini bar tests
- [x] **A killed app brings the run back** (found on a device 2026-10-09): `GpsRunProvider` restores the account's checkpoint at launch and on sign-in as a paused, `recovered` run. The mini bar says "Unsaved Run" with Review (its GPS died with the app, so there is nothing to resume), and the screen opens on the save sheet. This replaced the "Unsaved activity" alert the screen used to show. Up to 10 points and the time since the last checkpoint can be lost. The bar also slides up like the workout bar
- [x] **Device feedback 2026-10-13:** the map screen now uses `slide_from_bottom` with no swipe-back, like WorkoutLog (it slid in from the side), and the tab bar is removed the moment it opens instead of collapsing (`screenOpen` in `CustomTabBar`); Back hands over to the bar immediately. Stop asks "End this activity?" first (Pause is the break). Both mini bars say Open, not Resume, since an open workout or run isn't paused (Review stays for a recovered run). Home says Resume Workout while a workout is minimized, and Track Activity / Log Workout say "Workout in progress" / "Activity in progress" instead of opening the other session (`utils/sessionConflict.ts`, shared with the two screens)

**D. Live Activity for runs** (built and checked on a device 2026-10-14. `widgets/GpsLiveActivity.tsx`, `utils/gpsLiveActivityProps.ts`, wiring in `GpsRunProvider`; `utils/liveActivity.ts` is now one controller per kind with the workout's exports unchanged. It follows the same Live Workout on Lock Screen switch. `frequentUpdates` is not on: it is a native plist change needing a build, so only if the device shows throttling)
- [x] Generalise `utils/liveActivity.ts` to take the activity kind (one controller, `getInstances()` per factory). `GpsLiveActivity` layout: logo tile, activity name, a native ticking elapsed timer (with `pauseTime` while paused), distance, current and average pace or speed (cycling shows speed), no sets or progress bar
- [x] Props builder `utils/gpsLiveActivityProps.ts` (pure, tested): distance and pace in the user's `gps_distance_unit`, reusing `fmtPaceValue`, `toDisplayDistance`, `currentPaceMinPerKm` so it matches the screen
- [x] **Updates are JS-driven** (in code: immediate on start, pause, resume and stop; distance and pace at most every `RUN_ACTIVITY_UPDATE_MS`, with a trailing push) : push when the displayed distance changes, at most every ~5 s, and always on pause/resume. `NSSupportsLiveActivitiesFrequentUpdates` is a plugin option (`frequentUpdates`) if the system's budget throttles it on a long run. The background task delivers fixes while the screen is locked, so JS is running; verify that on a device
- [x] Start when the run starts (foreground), update from the context, end on save, discard, logout and the cold-launch sweep (extend the sweep to both kinds). A tap opens the screen (`WIDGET_LINKS` entry, like `workout`)
- [x] Fallback when no activity can run: nothing extra; the OS's own location indicator and the Android foreground service already cover the run
- [x] Device check (iPhone 13, 2026-10-14, all passed): the run activity appears without a new build, distance and pace keep updating while the phone is locked, pause freezes it, and it goes away on save, discard and after a kill. `frequentUpdates` wasn't needed
- [ ] The run activity's Dynamic Island views on a 14 Pro or newer (unverifiable on the iPhone 13, like the workout's)

**E. Docs and release** (done 2026-10-14)
- [x] CLAUDE.md: a "GPS run session" subsection (the context owns the run, the screen is a view, every end point, the one-at-a-time rule, why distance updates are JS-driven), and update "Workout Session Flow" in the root CLAUDE.md, which only describes lifting
- [x] CHANGELOG entry

**Device checklist** (the part tests can't cover)
- [x] Start a run, minimize, walk 100 m, resume: distance and route continued, no gap counted (device 2026-11-17: 5 min walk, minimized, resumed, saved)
- [ ] Minimize, lock the phone for 5 minutes, unlock: the run kept recording (background mode), and again with only "While Using" permission
- [ ] Pause, minimize, resume; stop from the screen after minimizing; save online and offline from a minimized run. Device 2026-11-17: pause and resume, and an offline save, both worked
- [ ] Discard from the mini bar: double confirm, tracking stops, the Live Activity goes
- [ ] Kill the app mid-run: relaunch offers "Review & Save" as today, and no Live Activity is left behind. Device 2026-11-17: force-quit mid-walk came back and resumed; still to check no Live Activity is left behind
- [ ] A lifting workout minimized, then a run started: the prompt appears; and the reverse
- [ ] Log out mid-run
- [ ] Battery and a long run (1 h+): update rate holds, memory stays flat (the thinned polyline in `displayCoords` already guards the map)

**Risks:** this is the largest refactor in the app's cardio path, on a screen whose crash-recovery behavior was fixed deliberately (see the 1.1.9 note about an unsaved GPS run being discarded by accident): Phase A's pure extraction and its tests come first for that reason. Two things to prove early on a device: that background fixes keep reaching JS with the app minimized and the phone locked (they do today with the screen open), and that Live Activity updates every few seconds aren't throttled.

### Done when
- [ ] CLAUDE.md documents the widget setup, the snapshot schema and every write point (so a new screen that changes widget data knows to write it)
- [ ] App Store screenshots/description mention widgets; CHANGELOG entry for the release that ships them

---

## 🔁 20. Drag & Reorder Upgrade
> Two related jobs: make `DraggableList` feel like a real reorder (it currently snaps), then let Home's actual cards be dragged instead of the chips arrange mode swaps in. Planned 2026-09-18.
>
> **Where it stands (2026-12-11)**: Part A and the rewrite plan below are done and passed the device checklist. `components/DraggableList.tsx` runs on Reanimated + Gesture Handler with slot-based positions and autoscroll, used in Home's arrange mode, `TemplateDetailScreen`, `AIWorkoutPreviewScreen` and `WorkoutLog`'s reorder mode. Rows are still one fixed `rowHeight`, which is what Part B needs lifted. Part A's superset toast and the menu's Reorder item followed the same day.
>
> **History to beat.** A first live-neighbour version (a persistent `Animated.Value` per row, reset in a layout effect) was reverted when rows got stuck mid-transform. bdf283f (2026-10-16) brought the same shape back, with an 80 ms re-zero timeout as a backstop, so neighbours slide and the drop eases home today. Whether rows still stick is unverified on device. A rewrite should derive each row's offset from the one drag value plus its index, so nothing persistent needs resetting.

### Part A — Make the drag look right
- [x] (2026-12-11) **Neighbours move out of the way**: the Reanimated rewrite below, slot-derived offsets on the UI thread, nothing persistent to reset
- [x] (2026-12-09) **Lift feedback**: the lifted row springs to 1.03 and back (one shared value, `motionSpring`), a soft haptic on drop; swaps already tick with `selectionAsync`
- [x] (bdf283f) **Drop animation**: the dragged row eases into its slot before the array reorders
- [x] (2026-12-09) **VoiceOver**: `rowAccessibilityLabel` makes each row one element with Move up / Move down actions and announces the new position. On in WorkoutLog, TemplateDetail and AIWorkoutPreview; Home's arrange rows hold their own buttons, so not there
- [x] (2026-12-09) **Reduce Motion**: neighbour slides and the drop go through `motionTiming` (the dragged row still follows the finger); removed from the guardrail's raw-animation allowance
- [x] (2026-12-09) **WorkoutLog reorder mode**: Cancel puts back the order and superset keys from entry; Android back closes the overlay keeping the order (no handler meant it closed the workout); reorder rows show the superset rail and chip. Tests in `__tests__/WorkoutLogReorder.test.tsx`
- [x] (2026-12-15, not yet on a device) **Superset feedback**: a superset now drags as one block (§29), so a reorder can't split one. The 2026-12-11 toast (b5f7015) was removed with it, having no way left to fire. Original: dropping an exercise between A1 and A2, or a member away from its group, dissolves the pair silently (`normalizeSupersets`). At least a toast; better, drag the group as one (§29)
- [x] (2026-12-11, not yet on a device) **One "Reorder" item replaces Move Up / Move Down**: shown when there are 2+ exercises; the row gets a 2 pt accent border and is centred once the overlay measures itself. Original: in WorkoutLog's exercise menu (owner, 2026-12-09: proposed). Today each is one step per menu trip and the moved block can leave the viewport. The item opens reorder mode with that exercise highlighted (accent border) and scrolled into view; it does not lift on its own, a drag still starts with a hold. The menu drops from 10 items to 9. The header's Reorder button stays. No tests reference the old items

### Rewrite plan: DraggableList on Reanimated + Gesture Handler (written and reviewed 2026-12-09)
> Not a crash risk any more: `RestTimer`'s bubble and `FlipBadge` already ship `Gesture.Pan` + shared values + `withSpring` + `scheduleOnRN`. No new native module (reanimated 4.5.1, RNGH 2.32 are in the build), so it can ship OTA; confirm with the fingerprint check anyway. Work in a worktree (shared checkout). Props stay the same, so call sites only change for autoscroll, and a revert is one commit.
>
> **Core design: rows placed by slot, not by array order.** A shared `positions: { [key]: slot }` map. Every row is absolute at `top: 0` and moved only by `transform: translateY` (never animate `top`: it is a layout prop, so Reanimated would commit to the shadow tree every frame). A row's y is `slot × step`, or the finger for the dragged row. A swap during the drag edits only the map; on drop the row springs to its slot, then `scheduleOnRN(onReorder, from, to)`. The positions rebuilt from the new `data` equal the map already on screen, so nothing jumps and nothing needs resetting. A declined reorder rebuilds from unchanged data and the rows spring back. Rows render in data order, so VoiceOver order and the Move up / Move down actions are unaffected. A key that arrives before the rebuild reads `positions[key] ?? index`.
>
> **Reduce Motion:** Reanimated's `withSpring`/`withTiming` follow the system setting by default (`ReduceMotion.System`, checked in 4.5's `src/animation/util.ts`). Never pass `ReduceMotion.Never` on these.

- [x] (2026-12-09) **1. Pure helpers** (`utils/dragReorder.ts`, each `'worklet'`): `slotForOffset(startSlot, dy, step, count)`, `moveSlot(positions, from, to)`, `positionsFromKeys(keys)`, `autoscrollStep(fingerY, viewTop, viewBottom, edge, maxSpeed)`. Plain Jest tests, no mocks (`__tests__/dragReorder.test.ts`, including the invariant the design rests on: any path of moves ends at the map the reordered data rebuilds). ~1 h
- [x] (2026-12-09) **2. Test mocks, before any component change.** The Reanimated stub in `jest.setup.ts` now has `useFrameCallback`, `useScrollOffset`, `measure` (returns null) and `scrollTo`. `gestureHandlerStub()` in `__tests__/testUtils.tsx` is a chainable `Gesture` + pass-through `GestureDetector`; `jest.setup.ts` lays it over the real library, and the 13 files that mock `react-native-gesture-handler` wholesale spread it and keep their extras. `__tests__/gestureStubs.test.tsx` renders `Gesture.Pan().activateAfterLongPress(300)` unmocked (it fails with `useEvent is not a function` without the stub). The real `GestureHandlerRootView` still can't render in Jest (native `install`); no test needs it today
- [x] (2026-12-09, not yet on a device) **3. Rewrite DraggableList** (fixed heights). Done as below; the gestures read `onReorder`/`onDragActiveChange` through a ref, so callers' inline handlers never rebuild them. `onDragActiveChange(false)` now fires after the drop commits, not at release. Tests in `__tests__/DraggableList.test.tsx` drive each row's pan callbacks (lift, slot changes, clamping, drop, declined reorder, a second hold mid-drop, a one-row list); the `useSharedValue` stub in `jest.setup.ts` now keeps its value across renders, as the real one does. The superset toast is not folded in. Original plan: A memoized `DraggableRow` in a `GestureDetector` with `Gesture.Pan().activateAfterLongPress(300)`, built in `useMemo` as RestTimer does (a re-render mid-drag must not reattach it). `onStart`: set `activeKey`, spring lift to 1.03, one `scheduleOnRN` for the haptic, `onDragActiveChange(true)` and the active key into React state (zIndex/elevation come from state, not the animated style, so Android draws the lifted row on top). `onUpdate`: `dragY`, slot changes edit `positions` and tick a selection haptic (at most one per 60 ms, or autoscroll turns it into a buzz). `onEnd`/`onFinalize`: spring to the slot, then commit, drop haptic, `onDragActiveChange(false)`. A second hold while a drop is still springing is ignored. Keep `rowAccessibilityLabel` as is. Delete the PanResponder, the layout-effect reset and the 80 ms timeout. ~1 day
- [x] (2026-12-09; autoscroll confirmed working on a device 2026-12-11) **4. Autoscroll.** Done as below. Up to 12 pt per 60 Hz frame, scaled by frame time so 120 Hz scrolls at the same speed. The viewport and list are measured on the first frame of each drag. Instead of the content height, which `measure` can't give, scrolling stops when the list's own end is in view, so it can't pass the content's end. The tracked scroll position is the one autoscroll last set, not `useScrollOffset`'s, which can lag a frame. Tests in `__tests__/DraggableList.test.tsx` run the frame callback. Original plan: Export `useDragScroll()` (`useAnimatedRef<Reanimated.ScrollView>()` + `useScrollOffset`); callers render `Reanimated.ScrollView` with its ref and pass `scroll` (optional; without it the list behaves as today). A `useFrameCallback` created with autostart off, switched on and off at pickup and drop (through `scheduleOnRN`, so it never runs between drags): within ~60 pt of the visible edge, `scrollTo` by `autoscrollStep` and add the same delta to `dragY`, so the row stays under the finger; slots computed in list coordinates; stop at the content ends. ~½ day
- [x] (2026-12-11, autoscroll confirmed on a device the same day) **5. Call sites.** Done as below: each now renders a `Reanimated.ScrollView` with `useDragScroll()`'s ref (TemplateDetail's and AIWorkoutPreview's scroll-to-top use the same ref; AIWorkoutPreview's per-day lists share one `scroll`). Original plan: WorkoutLog's overlay, TemplateDetail and AIWorkoutPreview get `useDragScroll`; Home's arrange mode (behind the flag) gets none. Keep `scrollEnabled={!dragging}` and `swipeEnabled={!dragging}` until step 6 shows they can go. ~2 h
- [x] (2026-12-11, passed on device; the `scrollEnabled`/`swipeEnabled` toggles stay, removing them was not tried) **6. Gesture conflicts on device.** (a) Does an active pan stop a plain RN ScrollView on iOS and Android? If not, use RNGH's ScrollView through `createAnimatedComponent`, or keep the toggle. (b) `ExerciseEditRow` swipe vs hold: swipe should win before 300 ms; if they fight, `.failOffsetX([-10, 10])` on the pan. (c) A touchable inside a row (Home's size/eye buttons, the swipe actions) must not fire `onPress` when a hold turns into a drag: iOS cancels touches in view by default, check Android. ~1–2 h
- [x] (2026-12-11, all passed) **7. Device checklist:** first to last in a 12-exercise workout on a small phone (autoscroll), drag while the rest timer ticks, drop on the starting slot, a swipe on another row mid-drag, swipe-to-delete in a template, Reduce Motion on, VoiceOver Move up / Move down, TalkBack, Android lifted row draws above its neighbours
- [x] (2026-12-11) **8. Cleanup:** DraggableList header comment, the contract (fixed `rowHeight`, optional `scroll`) in the app CLAUDE.md, the Reanimated memory note (it says Reanimated must handle Reduce Motion itself, which is wrong), tick Part A above. ~½ h

Estimate: about 2½–3 days, step 6 the least predictable.

**Afterwards:** Part B's variable heights become `positions` holding pixel offsets from measured heights (only `placeUnit` changes: it already places units of several rows). Supersets drag as one since 2026-12-15 (`blockOf`, units in `utils/dragReorder.ts`).
- [x] (2026-12-11, rewrite step 4) **Autoscroll** when the finger nears the top/bottom of the enclosing ScrollView, so long lists (WorkoutLog's exercise reorder) stop being capped by what fits on screen
- [x] (2026-12-11, device checklist; Home's arrange mode is behind the flag and wasn't checked) Verify each of the four call sites still behaves, especially `WorkoutLog` (the memo/stable-props note in the component header) and the swipe-to-delete rows in `TemplateDetailScreen`

> **Status 2026-09-23 — customization is shipped dark.** `HOME_CUSTOMIZATION_ENABLED = false` (`constants/dashboardCards.ts`) hides the customize button and pins Home to Active Routine, Cardio This Week, Week Calendar, Recent Workouts at full width, because the chip-based arrange mode isn't the interaction we want to ship. Built, tested and waiting behind the flag: per-card widths with two halves sharing a row (`sizes` in the layout, `packRows`), compact variants for Active Routine and Cardio This Week, and the Weekly Goal and Greek Rank widgets (`components/dashboard/`). Part B below is what unblocks the flag. When it lands, the size toggle has to move off the chips too: a width control on each lifted card, or a long-press menu.

### Part B — Drag Home's real cards
> Home's arrange mode swaps each card for an equal-height chip because the cards range from a fixed-height calendar to a workouts list hundreds of points tall, which `DraggableList` can't take. Dragging the cards themselves needs variable-height support.
- [ ] **Variable row heights**: measure each card with `onLayout`, keep a height table, and compute swap thresholds from cumulative offsets rather than `index * rowHeight`. Depends on Part A's autoscroll, since a tall card can exceed the viewport
- [ ] **Decide what a dragged card looks like**: full-size cards make a long page during a drag. Options: scale the lifted card down (Apple-style), collapse the non-dragged cards to headers while dragging, or cap the dragged card's height with a fade
- [ ] **Long-press to enter**: hold any card to start arranging, matching the home screen convention, with the existing options button kept as the discoverable path
- [ ] Cards that are conditional (Active Routine only exists when one is active) must keep their place in the order while absent
- [ ] Keep the eye/hide affordance reachable without the chips: an overlay control per card in arrange mode
- [ ] Retire the chips only once cards drag as well as chips do; `dashboard_layout` storage and `utils/dashboardLayout.ts` stay as they are either way

### Done when
- [x] (2026-12-11; Home's arrange mode not checked, it is behind the flag) A reorder reads as continuous motion in all four call sites, with nothing left transformed after a drop
- [ ] Home's cards can be dragged at their real size, and `WorkoutLog`'s reorder list scrolls while dragging
- [~] (2026-12-11: fixed heights and autoscroll are in the app CLAUDE.md; variable heights come with Part B) CLAUDE.md notes the new contract (variable heights, autoscroll) so future call sites know what they can rely on

---

## 💎 21. Premium Worth Buying
> Goal: a free user who trains for a few weeks should *want* Premium, see exactly what it would show them about their own training, and be able to buy it without friction or doubt. Written 2026-10-04 from a review of `PaywallScreen.tsx`, `PurchaseContext.tsx` and every `isPremium` gate.
>
> **Where it stands.** Premium today is: AI Coach generation, AI insights, Strength Score, Endurance Score, muscle volume zones (MEV/MAV/MRV), and lifting two caps (7 templates, 2 routines). Everything else is free: logging, GPS cardio, PRs, charts, Weekly Summary, Greek Rank, measurements, Health sync. Three weaknesses:
> 1. **Most of it is one-time value.** A generated program is used for months; a score is checked now and then. Little in Premium gives a reason to stay subscribed in month 4.
> 2. **Free users can't see what they're missing.** The score screens and insights are locked outright, so the paywall sells a description, not the user's own numbers.
> 3. **The purchase path has holes** (silent failures, stale entitlement, no savings shown, one generic pitch for eleven different entry points).
>
> **Principle to keep.** Logging is never paywalled and never degraded. Free is a complete tracker; Premium is the coach on top of it, and gets more valuable the more you log.
>
> **Branch note.** `launch/premium-gate` (5058e0c, PR open, not yet in `main` or the `improve/*` stack) already adds the paywall's Terms/Privacy links, removes `EXPO_PUBLIC_BETA_PREMIUM` from the production profile and adds `flask grant-beta-premium`. Merge it before starting Phase 0 so this work builds on it rather than redoing it. On the `improve/*` stack all three eas.json profiles still set `EXPO_PUBLIC_BETA_PREMIUM=true`.

### Decisions needed first (owner)
- [x] **Prices and trial** (owner, 2026-10-08): monthly $4.99, annual $29.99 with a 1-week free trial, lifetime $69.99 (raised from $59.99 before launch). Set these in App Store Connect; the paywall reads the store's prices, so nothing in code changes (annual saves 50% against twelve monthlies).
- [x] **Template/routine caps** (owner, 2026-10-08): keep them, but the onboarding-generated routine and its day templates don't count (`starter` flag, see CLAUDE.md).
- [x] **How much AI is free** (owner, 2026-10-08): the onboarding program is free, and free accounts get one part of the weekly review a week. They no longer get insights in the Coach tab (it shows a lock and points to the Weekly Summary).
- [x] **What a free user sees of the scores.** Their overall tier and ring, with the breakdown blurred (Phase 2).

### Phase 0 — The purchase path must be correct (launch blocker)
> None of the rest matters if buying fails silently or a subscriber is shown the paywall.
- [x] Merge `launch/premium-gate`; confirm Terms of Use + Privacy Policy links are on the paywall (App Store guideline 3.1.2)
- [x] **Entitlement stays current** (`PurchaseContext.tsx`)
  - [x] `await Purchases.logIn()` before reading customer info, and take the `customerInfo` it returns; today the read can race the login and check an anonymous user
  - [x] `Purchases.addCustomerInfoUpdateListener` so expiry, renewal and a purchase on another device apply without a relaunch
  - [x] Refresh customer info when the app returns to the foreground
  - [x] On logout: `Purchases.logOut()` and reset `isPremium`, so a failed status check can't leave the next account with the last one's Premium
  - [x] Drop the duplicate login + load that both mount effects run when a user is already signed in
- [x] **Purchase failures say something.** Return a reason from `purchasePackage` instead of `false`: cancelled (silent), pending / Ask to Buy ("Waiting for approval"), network, store problem, already owned (offer Restore)
- [x] **Restore tells a failure from "nothing to restore."** A network error must not read "No purchases found"
- [x] **Plans that fail to load** show a message and a Try Again button instead of spinners forever; retry `getOfferings` when the paywall opens with none
- [x] Legal line matches the plan picked: no "automatically renew" wording under Lifetime; state price and period for subscriptions
- [x] Accessibility: label on Close, `selected` state on plan cards
- [x] Tests: entitlement listener, login race, logout reset, each failure reason, offerings retry

> **Status 2026-10-04:** done in code and tests on `improve/paywall`. Not yet exercised against the real store: run a purchase, a cancel, a restore and an expiry with a sandbox account before release.

### Phase 1 — A paywall that converts
- [x] **Pitch what they tapped.** Every entry point already passes `source` (`ai_coach`, `strength_score`, `endurance_score`, `muscle_volume`, `templates`, `routines`, `app_icon`) and the paywall ignores it. Map each to a headline ("Strength Score is part of Premium") and move that feature to the top of the list
- [x] **Show the annual saving from real store prices**: "Save 40%" badge and "$3.33/mo, billed yearly" under Annual (`product.price` / 12, formatted with `product.currencyCode`)
- [x] **Button names the plan**: "Start 7-Day Free Trial", "Subscribe for $39.99/year", "Buy Lifetime for $99.99"
- [x] **Trial reminder.** Starting a trial schedules a local notification two days before the first charge, if notifications are already allowed. The on-screen Today / Day 5 / Day 7 timeline was built and removed 2026-10-05 (owner: unnecessary); the plan card and button already state the trial
- [x] **Feature rows with substance**: one line each on what it does for you, not just a name ("See which lifts are holding your score back")
- [x] Motion: press scale + haptic on plan cards, staggered fade-in on feature rows, check animation on success before the screen closes
- [x] **Manage Subscription** row in Account Settings for subscribers (opens Apple's subscriptions page), showing the plan and renewal date from customer info
- [x] Premium users who somehow reach the paywall see "You're Premium" instead of prices

> **Status 2026-10-05:** built and tested on `improve/paywall`; reviewable in the dev build with `PAYWALL_PREVIEW` (`constants/featureFlags.ts`), which shows a free account and sample plans. Savings, button and trial read the store's own prices; real prices and a real trial still need the TestFlight check.

### Phase 2 — Let free users see their own locked value
> A locked screen sells nothing. Their own number, partly shown, sells itself.
- [x] **Strength Score / Endurance Score teaser.** Free users open the screen and see their overall tier and ring; the per-lift percentiles, history chart and "what to improve" are blurred behind one Unlock button. The server already computes all of it
- [x] **Per-lift rank on Exercise Detail and Personal Records**: show the rank badge greyed with a lock rather than hiding it
- [x] **One free insight a week.** Show the top insight in full and the count of the rest ("3 more insights this week")
- [x] **Upsell at the moment it's relevant**, each at most once per event and never mid-workout:
  - [x] After a PR on a ranked lift, the workout summary links to where it ranks (the POST flags `scored` PRs)
  - [x] Weekly Summary: locked parts of "Coach's Read" (built with the weekly coach review below)
  - [x] Muscle chart: one large lock over the advanced stats below the muscle card (free accounts, `PremiumTeaser`)
  - [x] Template and routine headers show "3 of 5 free" before the cap is hit
- [x] **Premium welcome.** After purchase, a short screen listing what just unlocked with a button to each, instead of a toast

> **Status 2026-10-06:** done on `improve/paywall` except the two upsells held for Phase 3 above. Exercise Detail's per-lift rank is now locked for free accounts too (owner). Not yet seen on a device, the blur in particular.

### Phase 3 — Reasons to stay subscribed
> Features that produce something new every week from data the app already has. Most are already specced; this is the order to build them in.
- [x] **Next-session targets (progressive overload).** Built 2026-10-08 as rules, no AI: `utils/overloadTarget.ts` reads last session's working sets (`previousSets`, now carrying RPE from `/api/stats/exercise/last-session`) and "Today's Target" in the exercise's 3-dot menu opens a sheet with last session ("8 x 185 lbs @ 7"), the target ("8 x 190 lbs") and a one-line reason. Hold at RPE 9+, add a rep to the weakest set if the sets fell off, add one plate step when every set matched. Premium only, nothing for free accounts (no upsell mid-workout). Not yet seen on a device
- [x] **Weekly coach review** in Weekly Summary: what went well, what lagged, one change for next week (built 2026-10-08: `POST /api/ai/weekly-review`, `components/WeeklyReviewCard.tsx`). Premium reads all three parts, free the first. Generated by a button (shared `GenerateAction`: the card clears and the button narrows into a pulsing star while writing; the Coach tab's Generate Insights uses it too), once per week, cached on the device. It reads the summary week exactly (`week_start` + `as_of` in `_build_insights_context`), so any week can be reviewed. Not yet seen on a device
- [x] **PR velocity + plateau / deload nudge** (§10, §14). Built 2026-10-08: `GET /api/stats/pr-velocity` (`utils/pr_velocity.py`), "Progress rate" card on Exercise Detail (locked for free), dismissible `PlateauNudge` on the Coach tab (premium, back after 28 days). The nudge is advice only: the AI deload routine from §14 is not wired
- [x] **Fatigue monitor: volume vs last week** (§10). Built 2026-10-08 as the "Weekly load" section of `AdvancedStatsCard`, comparing with last week up to the same weekday
- [x] **Muscle training frequency + 4-week volume trend** (§10). Built 2026-10-08 on the muscle volume card rows
- [x] **Push / Pull / Legs balance** (§10). Built 2026-10-08 as a section of `AdvancedStatsCard`
- [x] **Exercise substitution for flagged injuries** (§14). Built 2026-10-08: `GET /api/exercises/<id>/alternatives`, "Alternatives" in the workout exercise menu (premium). Injury rules are name based (`utils/exercise_alternatives.py`), so a custom exercise with an unhelpful name can slip through
- [x] Workout density metric (§10). Built 2026-10-08: `density` on progress buckets and a "Workout density" section of `AdvancedStatsCard`, among the Progress tab's advanced stats (bars per period of the chart range, behind the advanced stats lock for free)
- [x] Decide for each whether free users get a teaser (Phase 2 pattern) or nothing: see the build plan below

**Build plan (written 2026-10-08).** Five batches, in this order. Each ships with backend and frontend tests, and nothing is paywalled inside a workout (the Phase 2 rule), so the two in-workout features show nothing to free accounts.

- **Batch A, muscle chart upgrades** (Coach > Progress, one extension of `GET /api/stats/muscle-volume`, no migration): per-muscle `session_count` this week and `weekly_history` (the 4 weeks before it, oldest first), plus `last_week_to_date_total` (last week's sets up to the same weekday, because this week is partial and comparing it with a full last week would read as detraining every Monday).
  - Muscle training frequency and the 4-week trend: a Zones / Frequency / Trend switch on the muscle card (`MuscleVolumeCard`), pips for sessions (orange at 1, green at 2 or more) and a 5-bar sparkline with an Up / Steady / Down label.
  - 4-week trend: an arrow per muscle (up / flat / down vs the average of the 4 weeks, within 15% is flat).
  - Fatigue monitor: a banner comparing this week with last week at the same point, using this TODO's thresholds (yellow above +20%, red above +35%, red below 40% of last week). Quiet until the user has 2 workouts this week.
  - Push / Pull / Legs balance: a stacked bar and a pull:push ratio badge, pure frontend from `muscle_sets`.
  - Free: sees the muscle card as before, and one large lock (`PremiumTeaser`, `muscle_volume` paywall source) over the blurred fatigue, balance and density cards below it. This replaced the first idea, a "why" link for a muscle under its MEV for 2 weeks, which the lock made redundant.
- **Batch B, workout density**: `density` (volume per minute) on `GET /api/stats/progress` buckets, and a 4th metric in the Progress chart selector. Locked option for free accounts.
- **Batch C, PR velocity and plateau nudge**: `GET /api/stats/pr-velocity` (best estimated 1RM per session over 12 weeks, linear regression, lbs or kg a month, plateau under 1% a month over 8 weeks with 4+ sessions). "Progress Rate" on Exercise Detail; a dismissible plateau card on Coach with a deload suggestion, shown again after 4 weeks. Free sees a greyed rate with a lock, like the per-lift rank.
- **Batch D, next-session targets**: rule-based, no AI, so it is instant and works offline. `utils/overloadTarget.ts` (pure): double progression off the last session's working sets, hit the top of the rep range at RPE 8 or below then add the plate increment, otherwise ask for one more rep, hold at RPE 9.5 or above. Opened from "Today's Target" in the exercise menu in WorkoutLog ("Last: 8 x 185 @ RPE 7. Try 8 x 190"). Premium only, nothing for free accounts. Kept out of `WorkoutLog.tsx` where possible (hook plus `ExerciseBlock`).
- **Batch E, injury-aware substitution**: `GET /api/exercises/<id>/alternatives` (same primary muscle, different equipment, minus exercises that load the flagged injury areas), "Swap exercise" in `ExerciseBlock`'s menu opening a picker. Premium only, hidden for free accounts. Needs a map from the coach profile's injury options to the muscles and movements they exclude.

### Phase 4 — Enforce it and protect the cost
- [x] **Server-side premium** (§5 "Server-side premium enforcement"): built 2026-10-13. `User.is_premium` (migration `t8u9v0w1x2y3`), RevenueCat webhook, `POST /api/premium/sync`, `is_pro` now reads `has_premium`. **Off until `PREMIUM_ENFORCED=true`**; the turn-on checklist is in CLAUDE.md under Server-side premium
- [x] Gate the AI routes on the server (built 2026-10-13): insights premium only, generate and save premium except the onboarding routine (3 generations a day for free), weekly review trimmed to one part for free
- [x] `flask grant-beta-premium` re-run on release day: not needed, no beta testers joined after the 2026-10-01 grant (owner, 2026-10-30)

### Phase 5 — Know whether it's working
> There is no product analytics in the app today, so conversion can't be measured.
- [x] Our own table rather than a vendor (owner, 2026-10-31): `paywall_events`, written by `POST /api/paywall/events` from `utils/paywallEvents.ts`, read by `/admin/paywall`. No new third party, so the privacy policy's Usage data paragraph only had to say what's recorded
- [x] Events (built 2026-10-31): `upsell_shown {source}` (once per source per launch, from `PremiumTeaser`), `paywall_viewed`, `plan_selected {plan}`, `purchase_started {plan, trial}`, `purchase {plan, trial, outcome}`, `restore {outcome}`, every one with the paywall's source. "Upsell tapped" is `paywall_viewed`'s source
- [x] (done 2026-11-09, owner) Before the build that sends these ships: App Store Connect → App Privacy, add Usage Data → Product Interaction (linked to the user, not used for tracking, purpose Analytics)
- [ ] After that build is live: open `/admin/paywall` and check a purchase on a sandbox account lands in the funnel
- [ ] Watch in RevenueCat: trial start rate, trial-to-paid, month-1 and month-3 retention, plan mix
- [ ] First things to test once there's traffic: trial vs no trial, annual-first vs monthly-first, teaser depth on the score screens

### Done when
- [x] (checked 2026-11-09, owner) A purchase, a restore, a failure and an expiry each behave correctly on a real device with a sandbox account
- [x] Every paywall entry point shows a pitch for the thing that was tapped
- [x] A free user can see their own Strength Score tier and one real insight without paying (the insight is now the free part of the weekly review)
- [x] At least two Phase 3 features give a subscriber something new each week (weekly review, fatigue monitor, trends, balance, progress rate)
- [ ] Paywall views and conversions are measured per source

---

## 📍 22. GPS Cardio: Never Lose a Tracked Activity
> Goal: once a user taps Start, the route is on disk before it is on screen, and nothing deletes it without their say-so. Written 2026-10-07 after a user lost a walk.
>
> **What happened.** A user tracked a walk with location set to Always, left the app, and finished. The workout never reached the server (no `POST /api/workouts` from the account in the window). The app shows a "Restore activity?" prompt on the next GPS screen open, which means the app had been killed or restarted mid-walk; they tapped Discard, which deleted the checkpoint with no confirmation. The Apple Health entry they saw came from another source, not Aretē. An earlier walk also drew a straight line across a stretch with no fixes.
>
> **Root causes in the code.**
> 1. The run lives only in `GPSCardioScreen` state. The background task in `utils/gpsTracking.ts` hands points to the mounted screen; with no subscriber (app killed or relaunched) they are dropped.
> 2. The crash checkpoint was written only when the point count hit a multiple of 10, and background batches can jump past it. The restore prompt shows only if the user opens the GPS screen, and `cleanupOrphanedTracking()` ends the OS task on every mount.
> 3. Every fix is joined to the previous one regardless of the time between them, so a gap draws a straight line and adds its distance. The `resumed` flag only skips distance after a pause; the saved polyline still connects across it.
> 4. The offline queue deletes a workout after 3 rejected attempts (4xx), and the GPS save has no request timeout.
> 5. A GPS save never writes to Apple Health or attaches heart rate (only `WorkoutLog` and the queue flush do).

**Status after section 19 Phase 7 (2026-10-14).** Root causes 1 and 2 are fixed in code, not yet released: the run lives in `GpsRunProvider`, so minimizing keeps recording; the checkpoint is written after 10+ new fixes; a killed app's run comes back at launch on the mini bar; and orphaned-task cleanup runs once per launch. Causes 3 to 5 are still open, and nothing yet explains why iOS ends the app.

> **Second report (2026-10-14, a hike at Mohonk, build with the old back arrow, so 1.1.9 or earlier).** "Always" location, started a hike, turned the screen off without closing the app, and came back to the recovery screen showing **0:37 and 0.03 mi**: iOS ended the app about 40 s in, right after the 10-fix checkpoint. The saved hike (33m 6s, 1.07 mi) starts at the lodge where the 37 s run was, then draws one long straight line to the trail: 0:37 plus about 32.5 min is the saved time, so the recovered run was most likely resumed from the trail (to confirm with the user). `resumed` left the jump out of the distance, but the route is saved as one line, so the map joins it. It also showed **2,477 ft of elevation gain on a 1.07 mi hike**: GPS altitude noise getting past the 5 m hysteresis.

### Phase 0 (old): superseded
- [x] The "Unsaved activity" prompt shipped in 1.1.9 (commit 5a98b05). Section 19 Phase 7 replaced it with the mini bar's Unsaved run, which the Unreleased CHANGELOG covers, so its 1.1.9 bullet is no longer worth adding

### Phase 1: Why does iOS end the app with the screen off? (started 2026-10-14)
- [ ] From the user: Settings > Privacy & Security > Analytics & Improvements > Analytics Data, any `JetsamEvent` (memory kill) or Aretē crash log around the hike; their iOS version, Low Power Mode, and whether they tapped Resume after the recovery screen
- [ ] Sentry and TestFlight crash reports for that window (no Sentry token on this machine, so this one is yours)
- [x] Code review of everything that runs while the app is in the background during a run (2026-10-14). Ruled out: background location is configured in the 1.1.9 build (`UIBackgroundModes: ['location']`, the Always permission text); the app has no over-the-air updates or JS reloads that could restart it; a failed token refresh on bad signal does not sign out (only a genuinely invalid refresh token does, and that would show the login screen, not a recovery prompt). **Leading suspect: iOS ending the app for what it does in the background.** With the phone locked on the map screen, 1.1.9 re-renders the whole screen, map included, every second (its clock), moves the map and rebuilds the route on every fix, and has no `AppState` handling at all. That is enough work to draw a memory or CPU termination, and possibly a background-rendering one. The current code still does the same while the run is on the map screen (the 1 s tick and the map follow); only a minimized run avoids it, which is Phase 2
  - Note: Sentry (production DSN is set in `eas.json`) only sees JS errors and native crashes. An OS termination for memory, CPU or background work is not reported there; only the phone's Analytics Data has it, so the user's logs are the deciding evidence
- [ ] Reproduce on the dev build: start a hike on the map screen, lock the phone for 10+ minutes while moving, then check Analytics Data for a kill
- [ ] Optional: read-only check of past GPS routes (ops-maintainer agent, reduced stats only: point count, longest segments, no coordinates) for straight jumps, to see how often this happens
- [ ] Decide whether to add the user id to request logs so a future report can be traced

### Phase 2: No map work while the app is in the background
- [x] (built 2026-10-14, not yet on a device) `GPSCardioScreen` makes no map calls (`animateToRegion`, polyline updates) while `AppState` isn't `active`, and catches up when the app comes back. Also stops its 1 s clock re-render and turns off the map's own location dot and follow while backgrounded; the run bar stops ticking too. New `hooks/useAppActive.ts`; 4 tests in `GpsRunMinimize.test.tsx`. Cheap, and worth doing whatever Phase 1 finds: the screen stays mounted when the phone is locked on the map

### Phase 3: No straight lines across gaps (built 2026-10-16; device 2026-11-17: none on a 5 min walk with a minimize and a force-quit, not yet tested across a real signal loss)
- [x] A time-gap rule in `applyFix` (built 2026-10-16): a fix more than **60 s and 100 m** after the previous one starts a new segment, adds no distance, counts no climb, and is marked `resumed` (`GAP_SECONDS`, `GAP_MIN_METRES`). Raised from the planned 15 s: under trees the accuracy filter drops fixes for tens of seconds, and splitting there would have cut a wooded hike into pieces and lost real distance
- [x] **Decided: a new `Exercise.route_segments` column** (JSON list of encoded polylines, one per segment; migration `u9v0w1x2y3z4`, applied locally, production gets it on deploy). Keep writing `route_polyline` as the full joined line so builds from before this still draw a route. Validated in `_validate_exercises` (a list of strings, at most 500, each at most 500 KB); kept on an edit that doesn't send it. `tests/test_route_segments.py`
- [x] The live map, Cardio Details, Workout Details and the share card's trace draw one line per segment, all through `utils/routeSegments.ts` (falls back to `route_polyline` as one line for older routes)
- [x] Test that best efforts never span a gap (they already skip `resumed` points; the test uses a jump fast enough to fool them but not the plausibility filter)
- [ ] Optional: "GPS signal was lost for 2 min" on the save sheet when a gap was recorded

### Phase 4: Believable elevation gain (filter built 2026-10-16; barometer later)
- [x] **Decided (2026-10-16): a stronger GPS altitude filter now, the barometer later.** Built 2026-10-16 in `utils/gpsMetrics.ts`, not yet on a device: only altitudes rated within 10 m, a **trimmed average of the last 15** (the planned median of 5 still read a flat noisy mile as 157 m), a 10 m threshold, and climb capped at half the ground covered (`MAX_CLIMB_GRADE`), so standing still counts nothing. Tuned on synthetic 1 mile tracks with 15 m jitter and 10 m drift: flat ground 10 to 30 m instead of 120+, a 60 m climb 60 to 75 m. **Trade-off taken:** short hills undercount by about half (two 30 m hills read about 30 m); an 8 m threshold got more back but read 20 to 50 m on the flat, and invented climb was the reported bug. Hikes already saved can't be corrected: routes keep no altitudes
- [ ] Later, with the next native build: the barometer's relative altitude on iOS (`expo-sensors`, a Motion & Fitness permission prompt; check it keeps reporting with the phone locked), falling back to the filter

### Phase 5: A save that can't lose the workout
- [x] **Decided: never drop a rejected workout, lifting or GPS.** (built 2026-10-16, not yet on a device) After `MAX_REJECTED_ATTEMPTS` refusals the queue marks it `rejected` with the server's status and message instead of deleting it, and stops sending it on every reconnect. Home lists each one on a "couldn't sync" card (name, date, reason) with Retry and Delete behind a confirm; the waiting card counts only those still waiting, and the tab's dot counts both. The flush toast says they're kept on Home. Workouts dropped by builds before this can't be recovered
- [x] (built 2026-10-16, not yet on a device) A `timeoutMs` option on `apiFetch`, used by the GPS and WorkoutLog saves and the queue's uploads (`SAVE_TIMEOUT_MS`, 15 s: a save is small, and with the client_id a save cut off early is retried, not lost or doubled). **Behaviour change:** WorkoutLog used to stay open on a network error and wait for Save again; a new workout now goes to the offline queue, as it already did when NetInfo said offline. An edit still stays open (the queue only takes new workouts). GPS keeps its Save Offline prompt
- [x] Idempotency (built 2026-10-16): `newClientId()` per workout, a nullable `Workout.client_id` column unique per user (migration `x2y3z4a5b6c7`, applied locally). A repeat POST returns 200 with the existing workout (same keys, no new PRs); two racing saves are settled by the unique constraint. WorkoutLog keeps one id per open screen (a minimize and resume starts a new one); a GPS run makes its id when it starts and keeps it in the crash checkpoint. `tests/test_workout_client_id.py`
- [x] **Decided: activity type and distance only** (no calories, no route). Write GPS saves to Apple Health and Health Connect with the right activity type (running, cycling, walking, hiking; today every cardio workout goes in as running) and the distance, with the run's real start time, and attach heart rate as WorkoutLog does, including for workouts uploaded later from the queue (built 2026-10-17, not yet on a device). One way in, `utils/healthSync.ts` (`syncFinishedWorkout`), used by WorkoutLog, GPS saves and the queue. HealthKit gets the activity type and the distance as the workout's total (metres); Health Connect a typed session plus a separate Distance record. A GPS save passes its first and last fix as the time (`runWindow`), not the save moment. Queued workouts carry these details beside the payload and get heart rate once uploaded. **Also fixed:** Health Connect's session types were 56 and 79, which are RUNNING and WALKING, so every strength workout went in as a run and every cardio one as a walk; now 70 (strength) and 0 (other)
- [x] **Decided: declare the Health Connect permissions.** (2026-10-18) A prebuild confirmed no `android.permission.health.*` anywhere: the library's plugin only adds the rationale intent filter and its manifest only a `<queries>` entry, so Android Health sync could never be granted. `app.config.js` now declares `health.WRITE_EXERCISE` and `health.WRITE_DISTANCE`. Two more gaps the library's plugin leaves, now filled by `plugins/withHealthConnect.js`: `setPermissionDelegate` in MainActivity.onCreate (without it the permission launcher is an uninitialised lateinit and requestPermission throws) and the Android 14+ `VIEW_PERMISSION_USAGE`/`HEALTH_PERMISSIONS` activity alias (without it Health Connect won't show the dialog); a prebuild confirmed all three land. Still to do: a new Android build, check on the emulator that the Settings Health switch grants and a run lands in Health Connect with its distance, then complete Google's Health Connect declaration in the Play Console before the release goes out
- [ ] Also from this: someone who granted Health Connect access before distance was asked for won't have it; their sessions still go in without distance until they grant it in Health Connect

### Phase 6: Pick a run back up after a kill (built 2026-10-17, checked on a device 2026-11-17)
- [x] **Decided: Keep Recording.** (built 2026-10-17; device 2026-11-17: force-quit mid-walk, reopened and kept recording) A recovered run's save sheet has Keep Recording above Save and Discard: it restarts GPS through `resume`, keeps the distance, time and client_id from before the kill, and starts a new segment, so nothing is drawn or counted across the gap. Afterwards it is a normal run (the bar says the activity, the Live Activity comes back). Not offered after Stop: a run ended on purpose stays ended. Both `resume` and the recovered run mark the gap, so either alone is enough; a test covers a short pause (under a minute and 100 m), where `resume`'s marker is the only protection
- [x] Checkpoint at most every 5 s while fixes arrive (`CHECKPOINT_EVERY_MS`, driven by fixes because they keep coming with the phone locked where a timer may not fire), from the first fix rather than the tenth, and the moment the app goes to the background. A kill loses about 5 s at most instead of up to a minute, and the Mohonk hike's 37 s run would have been on disk from its first fix

### Done when
- [ ] On a device: walk with the phone locked on the map screen and minimized, force-quit mid-walk and Keep Recording, pause and resume, and switch to airplane mode before Stop. The full route is recoverable in every case, with no straight line across a gap, pause or resume
  - Done 2026-11-17: minimized, force-quit and Keep Recording, pause and resume, saved offline and uploaded on reconnect, no straight lines. Still to do: phone locked on the map screen
- [x] (audited 2026-11-09) No path deletes a tracked activity without a second confirmation
  - GPS: the save sheet's Discard, a recovered run's Discard and the mini bar's Discard all ask "Discard this activity?" first (tests in `GPSCardioScreen` and `MiniRunBar`); every other `clearRun` follows a save to the server or the offline queue. A checkpoint is dropped unasked only when it holds under 2 fixes, which is no route. A sign-out checkpoints a run in progress under its owner
  - Saved activities: Delete on Cardio Details and Workout Details asks first. A queued workout the server refused is deleted only from its Home card, behind "Delete this workout?"
  - Found and fixed: a sign-out deleted a minimized lifting workout with no warning beyond "Are you sure you want to log out?", and since `WorkoutSessionProvider` outlives the sign-out, the next account to sign in on the phone saw it on their mini bar. It is now stashed under its owner's key (`SESSION_KEY_FOR`) and comes back when they sign in, as a GPS run does (2 tests in `WorkoutSessionContext.test.tsx`)
  - Fixed 2026-11-09: the crash backup of a workout *open* when the app was killed, and a minimized one restored at a launch that came up signed out, went to whoever signed in next. Both now carry their `ownerId` and are restored only to that account
- [x] (audited 2026-11-09) A workout the server rejects stays on the phone and is visible: after 3 refusals it's kept, marked with the server's reason, and listed on Home's "couldn't sync" card with Retry and Delete (`offlineQueue.test.ts`, `DashboardScreen.test.tsx`). Since 2026-11-09 the server also converts rather than refuses values an older build might have queued (§5)
- [ ] A hike's elevation gain is in the right range

---

## 🧠 23. A Coach That Learns
> Ongoing (owner, 2026-10-16): keep making insights and the Coach better as the app grows. Insights today are generated fresh each refresh and never stored; the only memory the Coach has of a user is their training data plus `insight_feedback` votes. The order below measures first, then gives the Coach memory, then uses it.

### Built
- [x] Helpful / not helpful thumbs on each insight, stored in `insight_feedback` and quoted into the next insights prompt (last 20 votes, 90 days); MRV and fatigue flags still win (2026-10-15)
- [x] Reason chips on a thumbs down (`known` / `irrelevant` / `wrong` / `vague`), each with its own instruction to the Coach; "Thanks. The Coach will use this." after a vote; "Shaped by your feedback" on a batch the votes steered; a word-for-word repeat insight keeps its vote (2026-10-16)
- [x] (2026-12-08) On a device: vote, pick a reason, refresh, and check nothing flashes or shifts

### Next, in order
- [x] **Measure before tuning.** An `/admin` page with the helpful rate per insight type and per reason, and the most voted-down titles. Without it no prompt change can be judged (planned in §24, part 1)
- [x] (2026-11-02: `src/scripts/coach_prompt_check.py`, six fixture users logged through the real workout POST; `--model`, `--runs`, `--json` to compare; `--dry-run` for prompts only. The route's model call is `_request_insights` and its model `INSIGHTS_MODEL`, which the script uses too. Its first dry run found repeated lifts logging fake estimated-1RM and hold PRs, fixed the same day) **A prompt check to run before any prompt or model change.** A handful of fixture users (new, plateaued, overreaching, cardio-only, kg) through `_build_insights_context` → the model → `_verify_insights`, reporting how many insights `_is_grounded` drops, length, and banned copy (em dashes, exclamation marks). Not in the pytest suite, since it calls the API
- [x] **Treat "Looks wrong" votes as bugs.** List them on the admin page with the insight text, so a misread of the data becomes a fix to the context or `_is_grounded` rather than only a nudge to one user's prompt
- [x] (2026-11-11: `insights` table, one batch per refresh; votes send `insight_id`, text-only votes from older builds still work) **Store generated insights** (an `insights` table, one row per insight per batch). Votes then key on an id instead of the title and body text, and the Coach can see what it said before
- [x] (2026-11-11: newest batch 5 to 21 days old, numbered in the prompt; one `follow_up` insight pointing at it by number, checked in `_verify_insights`. Prompt check: a follow-up in 3 of 3 answers where the data showed the deload was ignored, 1 of 3 where it barely could, none dropped as ungrounded) **Follow-through.** With stored insights, tell the Coach last batch's suggestions and let it check them against the data ("Last week: add 2 sets of rows. You added 3."). The biggest step from a report toward a coach
  - [ ] On a device: refresh, wait 5 days (or backdate the batch on a dev DB), refresh, see a follow-up with the check icon
- [x] (2026-11-12) **Notes to Coach in insights and the weekly review.** Quoted as the client's words, used for injuries, events and preferences, never cited as data. Prompt check: the `plateaued` fixture's sore shoulder and 45-minute weekdays shaped advice in 3 of 3 answers, nothing dropped as ungrounded
- [x] (2026-11-12) **Checkable targets.** Suggestions name a `muscle_sets` / `workouts` / `top_weight` target; the server records the start, measures it 5 to 21 days later and hands the Coach the verdict
- [x] (2026-11-12) **Follow-through record.** Outcomes per insight type over 90 days go into the prompt, so the Coach adapts to what this client actually does
  - [x] (2026-11-13) Admin: a Follow-through card on `/admin/coach`: targets reached, follow-ups written per refresh that had something to check, follow-up helpful rate beside the rest, per type (target coverage, outcomes, reached rate) and reached rate by week. Screenshotted light, dark and 390px with sample data
  - [x] (2026-11-13) On deploy: add `PROMPT_CHANGES` lines (`utils/admin_stats.py`) dated the deploy day for the follow-through prompt, targets and the follow-through record, and Notes to Coach in insights, so both weekly charts mark them
  - [ ] Not measured: how often the server drops a target the model named (only kept targets are stored)
- [x] (2026-11-25: `_disliked_types`; deload and rest exempt, since they carry the MRV and fatigue warnings. Add a `PROMPT_CHANGES` line on deploy) **A hard rule under the soft nudge.** 3+ not-helpful votes on a type with no helpful ones → `_verify_insights` ranks that type last. Warnings (deload, MRV, fatigue) exempt
- [x] (2026-11-25, with its own instruction: next_change never repeats a voted-down suggestion) **Votes in the weekly review prompt** (`_build_insights_prompt(review=True)` skips them today)
- [x] (2026-11-11: `coach_profiles` + `/api/me/coach-profile`; the first sync uploads the device copy, a reinstall pulls it back; the AI routes and swap alternatives fall back to it) **CoachProfile on the server.** Goal, experience, injuries and notes live only in AsyncStorage (`coach_profile_${uid}`), so a reinstall loses them and nothing server-side (scheduled insights, notifications) can read them
  - [x] (2026-12-08) On a device: update an installed build with a saved profile, check `/api/me/coach-profile` has it; delete and reinstall, sign in, see it back
  - [ ] App Store privacy answers: insights the Coach writes are now kept on the server (privacy policy updated 2026-11-11); check nothing in the answers says otherwise
- [ ] **Implicit signals.** Opening a suggested exercise or starting the routine an insight pointed at counts as a strong helpful. Needs insights to carry an action first
- [x] **Re-evaluate the model** (2026-11-10). All three Coach calls moved from `claude-haiku-4-5-20251001` to `claude-haiku-5-5` (`COACH_MODEL`): insights and the review at effort `low`, generate at `medium`. Prompt check, 18 answers each: 4.5 kept 54 of 86 (32 repeats of a type), 5.5 low kept 69 of 82, about 4.8s vs 7.7s a call and about a seventh of the cost. Also: answers read by block type (thinking comes first), refusals fail the call, and `_is_grounded` accepts cardio evidence named with its milestone ("Running 5K")
- [ ] **Try the routine generator and weekly review on prod** after the Haiku 5.5 deploy: the prompt check only covers insights

---

## 🛠️ 24. Admin Console
> Planned (owner, 2026-10-16; detailed 2026-10-17): grow `/admin` from the one exercise-images page into a console the owner uses day to day. Order follows what gets opened most: Coach & AI, then ops & content, then user lookup, then growth. Mostly read-only: the only writes are RevenueCat re-sync, force sign-out and exercise library edits (images included), each one audit-logged. Premium still comes only from RevenueCat. Desktop first, but the layout shouldn't break on a phone.
>
> Shipping order, one PR each: **Foundation → Exercise image search (§2b) → Coach & AI → Visual pass → Dashboard → System → Library editing → User lookup → Growth.** Image search jumps ahead of Coach because images are being added by hand right now and it only needs the Foundation. The dashboard (added 2026-10-18) goes before System because most of its tiles read data that already exists; tiles for later pages appear as those pages land.

### Where things stand
- `routes/admin_routes.py` (584 lines): the whole page is one `ADMIN_PAGE` string, served by `GET /admin/exercises`; data from `/admin/exercises/data`; writes are `POST /admin/exercises/<id>/image` and `POST /admin/exercises/<id>/apply-suggestion` (downloads the GIF to `static/exercise_images/<id>.gif`)
- Auth is `_require_admin` (HTTP Basic, `ADMIN_PASSWORD`, `secrets.compare_digest`). No rate limit, no audit trail, writes accept any body
- `test_route_guardrails.py` skips `/admin*` rules ("checked separately")
- `flask-limiter` is already wired (`limiter.py`, `limiter.init_app` in `app.py`); `CORS(app, origins=_origins)` covers every route
- `seed.py` already pages through the full ExerciseDB catalog (`_load_exercisedb`, `/exercises?limit=1300&offset=`), into a git-ignored `exercisedb_cache.json` that only exists on whoever ran it

### Foundation (PR 1), built 2026-10-17
- [x] `templates/admin/base.html`: shared layout, dark palette, top nav. The nav lists only pages that exist (Exercises, Audit log); each later PR adds its own link
- [x] `templates/admin/exercises.html`: today's page moved over unchanged (same JS, markup and CSS, checked against the old string)
- [x] `GET /admin/` redirects to `/admin/exercises` for now; point it at `/admin/coach` when PR 3 lands
- [x] Failed-login limit: `limiter.shared_limit("20 per 15 minutes", scope='admin-login', deduct_when=401)` on the blueprint, one counter across every admin route, successful requests not counted. There's no `ProxyFix`, so on Railway every request has the proxy's address and this is one counter for everyone: a guessing run locks the owner out for the window too. (The app's login limits share that problem; worth a `ProxyFix(x_for=1)` on its own)
- [x] Write guard `_admin_write` under `_require_admin` on both POSTs: 403 unless the body is JSON and the `Origin` host matches. Compares host only, since behind Railway's TLS proxy Flask sees http while the browser's Origin says https. CORS left as is: the Origin check is what refuses a cross-site write
- [x] `admin_audit_log` table + migration `a5b6c7d8e9f0`; `audit()` in `utils/admin_audit.py` adds the row to the write's own commit. Both image writes record before / after (apply-suggestion also the ExerciseDB id)
- [x] `GET /admin/audit`: last 200 rows, newest first
- [x] Tests: `test_route_guardrails.py` walks every `/admin` rule (wrong password 401, right password with no body and no `RAPIDAPI_KEY` never 500); `test_admin_routes.py` covers the redirect, nav, write guard (foreign / missing Origin, form body, https Origin), audit rows and escaping, and the limiter (on its own app, since Flask-Limiter only installs its hooks when it starts enabled). Guard and limiter tests checked to fail with the code removed
- [ ] Deploy and check on prod: log in, save an image, see it on the audit page

### Visual pass (PR 3b, owner 2026-10-18: "hard to scan, no charts, layout is off"), built 2026-10-18
- [x] Colors as light / dark tokens in `base.html` from the data-viz reference palette: follows the OS, a toggle in the nav overrides it (kept in `localStorage`). Every admin page uses them, the exercise page included (its GIF tiles renamed `.gif-tile` so they don't collide with the stat tiles)
- [x] Layout: centered 1180px page, a title with its range control, a row of summary tiles, then one card per section with a heading and a one-line explanation; two columns where it fits; phone width checked (tiles two across, charts scroll sideways and open on the newest days)
- [x] Charts as server-rendered SVG: geometry in `utils/admin_charts.py` (round 1 / 2 / 5 ticks, 24px bar cap, 2px gaps between stacked segments, rounded top only), drawn by `templates/admin/_charts.html`, a small vanilla hover layer in `base.html` (tooltips built with `textContent`, keyboard focus too). Each chart has its numbers under "Show table"
  - Coach: helpful rate per week as a line (a week with no votes breaks the line), prompt changes as labelled markers; per insight type a neutral helpful-rate bar and a thumbs-down reasons bar with a legend
  - AI usage: calls per day stacked by endpoint (fixed colors per endpoint), estimated cost per day as its own chart
- [x] Status (failures) shown as an icon and a word, never color alone
- [x] Screenshotted in both themes, at desktop and phone width, with realistic sample data
- [x] Tests: `tests/test_admin_charts.py` (ticks, gaps in a line, slot order, rounded tops, marker placement, money ticks, page chart data), tooltip escaping on the Coach page

### 0. Dashboard (PR 4, owner 2026-10-18), built 2026-10-18: the page `/admin/` opens on
One screen that says whether anything needs attention today, then links into the page that explains it. Figures come from the same helpers as the pages they link to (`utils/admin_stats.py`), and the rules live in `utils/admin_dashboard.py`.
- [x] **Needs attention**, an "All clear" line when nothing trips; each item an icon, a word ("Check" / "Problem") and a linked sentence:
  - AI failures in the last 24 hours: any while there are under 20 calls, above 5% after that; "Problem" from 20%
  - New "Looks wrong" votes since the Coach page was last opened (the visit is kept in a new key-value `admin_state` table, migration `a7b8c9d0e1f2`)
  - RapidAPI calls left under 100 ("Problem" under 20). Only known once a call has been made since the last restart
- [x] **This week**: workouts logged in 7 days, users who logged a workout in 7 days (the stand-in for active users until §4's `user_activity_day`), each with a 7-day sparkline and the change against the 7 days before; premium users out of all accounts
- [x] **Coach** card: helpful rate over 30 days against the 30 before, votes in 7 days, the newest "Looks wrong" title
- [x] **AI** card: month-to-date estimated cost and calls, failures in 24 hours, insights p95
- [x] **Exercise library** card: library exercises without an image (users' custom ones left out), catalog fetched or not, RapidAPI calls left
- [x] **Recent admin activity**: the last 5 audit-log rows
- [x] Screenshotted with and without alerts, light and dark
- [x] Tests: `tests/test_admin_dashboard.py`, each rule on the data that trips it and just under it, a fresh DB is "All clear", a Coach visit clears the "Looks wrong" alert
- [ ] Waiting on later PRs: migration or env var out of line, `PREMIUM_ENFORCED` still off with the checklist green (PR 5, System); custom-exercise candidates (PR 6); new accounts and real active users (PR 8, Growth)

### 1. Coach & AI (PR 3, covers §23's "Measure before tuning" step), built 2026-10-18
**`/admin/coach`** (now where `/admin/` lands), from `insight_feedback`
- [x] Range: 30 days / 90 days (default) / all
- [x] Totals, then per insight type: votes, helpful %, and each thumbs-down reason, labelled as the app's chips are
- [x] Helpful rate per week for the last 12 weeks, with prompt changes marked on the week they shipped. The dates are `PROMPT_CHANGES` in `utils/admin_stats.py`: **add a line there with every prompt or model change**, or the trend can't be read
- [x] Most voted-down titles (2+ not-helpful votes)
- [x] "Looks wrong" list, all time, newest first, with the full insight text, type, user and date

**`ai_call_log`** (migration `e9f0a1b2c3d4`)
- [x] Endpoint, user (`SET NULL` on account deletion so totals don't shrink), model, input / output / cache tokens, latency, success, error (200 chars)
- [x] `create_message()` in `utils/ai_client.py` wraps the three calls in `ai_routes.py` and logs in a `finally`; a failed log write is rolled back and logged, never fails the request
- [x] List prices in `PRICES` there (Haiku 4.5: $1 / $5 per million tokens; cache reads 0.1x, writes 1.25x). A model missing from it shows as $0, so add a row when the model changes

**`/admin/ai`**
- [x] This month's calls and cost, last 30 days' calls, failures and cost
- [x] Per endpoint: calls, failure rate, p50 / p95 latency (successful calls only), tokens, cost
- [x] Per day for 30 days, with the endpoint split
- [x] Top 10 users this month; last 50 failures with the error
- [x] Only counts calls from this deploy on

- [x] `tests/test_migration_chain.py`: unique revision ids, every `down_revision` exists, one head. The first draft of this migration reused `c7d8e9f0a1b2`, an old revision's id, which only showed as "multiple heads" at `flask db upgrade`, the step that runs before gunicorn on deploy
- [ ] On prod after deploy: open both pages; after the next insight refresh, check its row shows tokens and cost

### 2. Ops & content
**`/admin/system`** (PR 5), built 2026-10-18
- [x] Database ping with its time; migration state (the `alembic_version` revision against the head of `migrations/versions`, read through alembic's `ScriptDirectory`; "unknown" where there's no `alembic_version` table, as in the test suite); deployed commit and message from `RAILWAY_GIT_COMMIT_SHA` / `_MESSAGE`; `PREMIUM_ENFORCED` on or off
- [x] Env vars as set / not set, names only, grouped required / premium / optional with what each is for (`ENV_VARS` in `utils/system_status.py`: add a row when the code starts reading a new one)
- [x] Premium turn-on checklist as live status: both RevenueCat vars set, beta grants run (premium count above zero), RevenueCat answered a test sync in the last 7 days, then `PREMIUM_ENFORCED`. "Test sync" asks RevenueCat about one account through `fetch_entitlement_active` and stores only the result (in `admin_state`), never the user's premium flag; nothing about the user is written, so it isn't audit-logged
- [x] Premium accounts list (first 20)
- [x] Dashboard alerts added: database behind the code's migration head, a required env var missing, and "PREMIUM_ENFORCED can be turned on" once the checklist is green
- [x] Tests: `tests/test_admin_system.py`
- [ ] App versions in use: `apiFetch` sends `X-App-Version` (from `expo-application`), stored with the daily activity row (see §4), so it only counts builds from then on. Moved to PR 8 with the table it needs
- [x] **Fix (2026-10-18): stored premium was behind RevenueCat.** The page showed 3 premium accounts; RevenueCat has 31 beta testers on lifetime promotional grants (2026-10-01) plus purchasers. The grants predate the webhook and the sync (2026-10-13), the live App Store build (`51c0879`, 10/08) has no sync, and the app only syncs when its own answer changes, so testers were never written. Added "Sync everyone from RevenueCat" on the page (batches of 25, a no-answer never revokes, each change audit-logged), and the checklist's third step is now "every account checked against RevenueCat in the last 7 days, none unanswered", replacing "premium count above zero", so enforcement can't go on while testers would be refused
- [ ] On prod: press "Sync everyone from RevenueCat"; expect about 28 granted and the checklist's third step to turn green

**Library editing** (PR 6), built 2026-10-18
- [x] `/admin/exercises/<id>`: muscles as Off / Secondary / Primary per muscle (only the 11 muscles the volume chart and the AI coach know, plus Cardio), description, `bodyweight_load_factor` (Bodyweight / Weighted only, above 0 and at most 1.5), standards key shown read-only, the exercise's admin history. Users' custom exercises open read-only. Exercise cards on the image page link to it
- [x] Each changed field is its own audit row (`exercise.muscles.set` / `.description.set` / `.load_factor.set`); a load factor change shows the reminder to run `flask backfill-workout-volume --apply`
- [x] **The admin is the source of truth** (owner, 2026-10-17): `seed.py --update-muscles` and `--refetch-images` skip a field with an admin edit in the audit log unless `--force-admin-edits`, which lists every exercise it will overwrite first. `flask backfill-descriptions` leaves a description cleared in the admin cleared. Read through `admin_edited_fields()` in `utils/library_edits.py`
- [x] Found while building: `--update-muscles` matched by name and equipment without `user_id`, so a user's custom "Bench Press (Barbell)" could be rewritten; `--refetch-images` would overwrite GIFs picked in the admin; `backfill-descriptions` could write a library description into a custom exercise. All three now touch library rows only
- [x] `/admin/exercises/candidates`: users' custom exercises grouped by trimmed lowercase name and equipment, most users first, beside the closest library exercise by shared words ("Already in the library" when the words match). Promoting one stays a `seed.py` line plus a migration
- [x] Tests: `tests/test_admin_library.py` (validation, audit rows, read-only custom, seed skips and `--force-admin-edits`, custom rows untouched, refetch keeps admin picks, backfill-descriptions), the two `seed.py` protections checked to fail with the code removed

### 2b. Exercise image search (PR 2), built 2026-10-17
**Why finding the right GIF is hard today**
- The search box calls ExerciseDB's `/exercises/name/{q}`, a substring match on the whole name. Word order and spelling must match ExerciseDB's exactly: "incline dumbbell press" misses "dumbbell incline bench press", "pull down" misses "pulldown", "rdl" or "skull crusher" find nothing
- Only the first 20 come back, ranked by nothing except "same equipment first"
- A thumbnail shows only its equipment; the name is a hover tooltip and the target muscle isn't shown at all, so near-identical variants (close grip, wide grip, decline) can't be told apart
- Every thumbnail is a fresh RapidAPI call through the uncached proxy: up to 20 quota calls per search, every time
- Clicking a thumbnail saves it at once; a misclick overwrites the current image

**What the RapidAPI plan allows** (found 2026-10-17, from the response headers): 690 calls a month, and every list endpoint returns at most 10 rows whatever `limit` asks for. So the old search only ever showed 10, a full catalog copy costs about 135 calls, and each thumbnail is one call. `seed.py`'s fetch asked for 1300 a page, got 10, and stopped there (now fixed, see below).

**Built (PR 2, 2026-10-17)**
- [x] **Local catalog.** `exercisedb_catalog` table (migration `b6c7d8e9f0a1`). Fetched in steps from the page: each `POST /admin/exercises/catalog/fetch` reads 5 pages (about 50 rows, a few seconds, well under gunicorn's 30s on its one worker), the page loops until a short page. A run that stops partway keeps its rows, and the button becomes "Continue fetch" from where it stopped. A finished run is audit-logged with its row count, which is how the page knows the copy is complete. Search reads only the table: no API call
- [x] **Matcher** `search()` in `utils/exercisedb.py`, pure, tested in `tests/test_exercisedb_search.py`: any word order, plurals, punctuation, joined words (pull up / pull down / push down / dead lift / skull crusher...), word aliases (db, bb, kb, flye, latissimus), query shorthand followed through chains (rdl, sldl, ohp, military press → overhead press → shoulder press, lat pulldown → pulldown). Ranked by fewest extra words, then target muscle matching our primary muscle group. Last word matches as a prefix while typing. Fewer than 5 full matches adds close matches missing one word. `ez` and `bw` aliases from the plan left out: ExerciseDB's names already say "ez barbell" and "body weight" is the equipment, not in names
- [x] **Search panel**: "Find GIF" on each card opens a wide panel (full screen on a phone). Search box prefilled with the exercise name, debounced; selects for equipment (preselected to this exercise's), body part and target muscle; 12 tiles a page with "Show more" (12, not 24, since each new thumbnail costs a call); full name with matched words bold, equipment and target; current image in the header and its tile marked; "Used by ..." on GIFs other exercises have. A tile opens a preview with description, secondary muscles and **Use this GIF**; nothing saves until then. Esc or the backdrop closes it
- [x] `ExerciseTemplate.image_source_id`, set by "Use this GIF", cleared when a different URL is pasted and saved; saving the same URL is a no-op (no audit row)
- [x] **Quota.** Thumbnails at 180 (checked: works on this plan), stored in `exercisedb_thumbnails` after the first fetch so each costs one call ever, plus a week of browser cache. The saved file stays 360. Calls left this month shown on the panel, read from the headers of the last upstream call (unknown after a restart until the next call)
- [x] The old `/admin/exercises/<id>/suggest` route (ExerciseDB's name search) is gone
- [x] `seed.py` pages through the catalog 10 at a time via `utils.exercisedb.fetch_page`. Left as is: it still builds `gifUrl` on `v2.exercisedb.io`, which the admin's comments say these ids don't resolve on
- [ ] On prod after deploy: press "Fetch catalog" once (about 135 of the month's calls), then try a few hard searches. The preview shows the 180 thumbnail scaled up, so it's soft; the saved 360 file is sharper
- [ ] Add aliases as misses turn up: `_WORD_ALIASES`, `_JOINS` and `_PHRASE_ALIASES` in `utils/exercisedb.py`, one line each, plus a test case

### 3. User lookup / support (PR 7), built 2026-10-20
- [x] `/admin/users?q=`: email or username contains, or `#id`; `%` and `_` are plain characters (autoescaped LIKE); first 50
- [x] `/admin/users/<id>`: sign-in (password, or Apple / Google only: which provider isn't stored), `email_verified`, unit, gender set or not, push devices, sessions revoked so far; stored premium and whether the onboarding program was used; counts of workouts (with the last date), routines, templates, PRs, insight votes, AI calls this month; the account's admin history. Usernames on the Coach, AI and System pages link here
- [x] Actions, both behind the write guard and audit-logged: "Re-sync from RevenueCat" (sets `is_premium` to RevenueCat's answer, no change without one) and "Sign out everywhere" (bumps `token_version`). No manual premium grants, no account deletion
- [x] Never shows progress photos, body measurements, bodyweight or workout contents (a test checks bodyweight and a measurement don't appear)
- [x] Tests: `tests/test_admin_users.py`, including an old token refused after sign-out and the user signing in again

### 4. Growth dashboard (PR 8)
- [ ] `User.created_at` (server default `now()`) + migration. Existing accounts stay NULL and use the first workout date, shown as "est."
- [ ] **`user_activity_day` table** + migration (decided 2026-10-17): `user_id`, `day`, `app_version`; PK on user + day. It replaces the first draft's `last_seen_at`; "last seen" is the user's latest `day`. A single `last_seen_at` can say who was active today but not who was active last week, so DAU history and retention can't be drawn from it. Written by `INSERT ... ON CONFLICT DO NOTHING` on a user's first authenticated request of the day; an in-process `{user_id: day}` dict skips the insert after that, so it's about one write per user per day. Uses `user_today()`, not `date.today()`
- [ ] Signups per week, DAU / WAU / MAU over time, workouts per day, premium count, week-1 and week-4 retention by signup week (retention counts from the day activity rows start, and says so)
- [ ] Charts as server-rendered inline SVG from one Jinja macro (bar and line), no frontend build step

### Decisions (owner, 2026-10-17)
- [x] The admin is the source of truth for library edits; `seed.py` overwrites one only when specifically told to (PR 6)
- [x] Activity is tracked in a `user_activity_day` table, not a single `last_seen_at` column (§4)

### Later, not planned
- Push notification broadcast from the admin (uses `DeviceToken`)
- Running the backfill CLI commands from the browser
- Error tracking (Sentry or a small error log table)
- Editing user records
- Marking "Looks wrong" votes as triaged (needs a column; the list is sorted by date for now)

---

## 🧭 25. Progress & Coach Redesign
> Planned (owner, 2026-10-20). The Training tab hides three sub-tabs (Training / Progress / Coach), and on Progress the two scores look unequal: Strength is a big circle squeezed beside the weekly goal, Endurance a list row styled like the Weekly Summary link. Mockups (private canvas): https://claude.ai/artifact/TUe6dBVJUtwk1CcoAbgJ5r. Shipping order, one PR each, smallest risk first.

### Target layout
- Tab bar: **Home · Progress · Coach · Profile**
  - **Progress:** Overview | Exercises segments
  - **Coach:** Coach (AI) | Plans (routines + templates) segments
- Progress › Overview, top to bottom: This week card → Your scores card → trends chart → sets per muscle → advanced stats
- Exercises list: option D (today's cards plus one line: last top set, or the PR when it's recent)

### 1. Overview cards (in the current Progress sub-tab, no navigation change), built 2026-10-20
- [x] **This week card** replaces the Weekly Goal block and the Weekly Summary row: Mon–Sun day dots (filled = trained, today outlined) from `workout_dates`, "N of goal", the distance bar when a distance goal is set, a pencil button to edit the goal, and a "Last week" line that opens WeeklySummary
- [x] **Your scores card** replaces the big Strength circle and the Endurance row: twin rings of equal size (shared `ScoreRing`), a rank pill each, and a "this month" trend from the score `history` the endpoints already return. Empty states keep both halves (Endurance "Log a run to unlock", Strength "Set up your score")
- [x] Tests for both cards and the trend helper (`ThisWeekCard`, `ScoresCard`, `utils/scoreTrend.ts`, `trainedDaysOfWeek` in `utils/date.ts`, now shared with the widget)
- [x] On a device, light and dark: day dots, the count-up rings, an empty Endurance half, and the goal edit button (2026-10-20)

### 2. Chart controls, built 2026-10-20
- [x] Metric picker above the chart and range picker below it, both the app's `SegmentedControl` (the range dropdown, `RangePickerModal`, is deleted)
- [x] Headline number (`utils/chartHeadline.ts`): the picked bar, else the newest. The week or month still in progress shows the earlier average beside it ("4-week average 10,000") instead of a percentage, which would read as a drop every Monday; a finished period shows its change against the up-to-4 periods before it
- [x] Tapping a bar updates the headline and highlights the bar; the label above the bar and its width workarounds are gone
- [x] Dashed goal line kept; tapping the range already showing no longer refetches
- [x] Every bar compares against the same 4 periods on any range: `/api/stats/progress` sends `lead_in`, the 4 periods before the first bar (30D's oldest bars used to look back fewer weeks than 3M's)
- [x] Scores and chart sit on the screen background with no card; smaller score rings (`ScoreRing` takes a `size`); metric chips on one row; square-cornered chips and bars; a spinner, not "Nothing logged", while a new range loads, and a slow answer for a range already left is dropped
- [x] On a device: 3M and 1Y bar taps, a kg account, a cardio-only account (2026-10-20)

### 3. Tab restructure, built 2026-10-20
- [x] Tabs are Home · Progress · Coach · Profile. `ProgressTab` replaces `ExercisesTab`; Coach keeps the `TrainingTab` route
- [x] `CoachScreen.tsx` split: Progress › Overview is `screens/ProgressTab/ProgressOverview.tsx`, hosted with the Exercises segment by `ProgressScreen`; `CoachScreen` keeps Plans + Coach (about 1,800 lines down to about 1,100). Shared `TopTabBar` for both tabs' segment rows
- [x] `StrengthScore`, `EnduranceScore` and `WeeklySummary` moved to the Progress stack, with the score screens and the exercise screens moved into `screens/ProgressTab/`; every cross-tab link repointed (Workout Summary, Exercise Detail, Greek Rank, Personal Records, Paywall's unlocked list, the cardio "View History" action, Coach's rank pill)
- [x] Coach opens on Plans when there's an active routine, else Coach
- [x] Plans: one active routine card as in the mockup: routine name linking to it, "Up next · Day 2 of 4", the day in large type, exercise count and when it was last done, a rotation bar (done this week / next / rest), the first 3 exercises with sets × reps, and a full-width Start button. From `routineRotation` like Home; Home shares its 50-workout history through `appCache` (`routine_history`)
- [x] Exercises lost its own title (the segment row names it); Create sits beside the search box
- [x] Templates as a 2-column grid like the routines: name (2 lines), exercise count, up to 2 muscle chips, Log along the bottom; 6 shown before Show All (three full rows)
- [x] On a device: every cross-tab link above lands on the right screen (2026-10-20)
- [x] On a device: switching segments keeps the Exercises search (2026-10-20)
- [x] On a device: back from each cross-tab link returns where you came from; widget taps (2026-10-20)

### 4. Exercises list (option D)
- [x] Custom tag moved off the name's line (bottom right of the card) in the Exercises list and the workout picker, so a long name keeps the full width (2026-10-20)
- [ ] "Last 255 × 5 · Mon" on the equipment line, or the gold "PR 205 × 5" when the PR is recent. Needs each exercise's last top set and latest PR date from the server; find the cheapest source (extend `/api/stats/recent-exercises` or one batch endpoint), never one request per row
- [x] The workout picker's "Added" tag moved to the bottom right beside Custom (2026-10-20)

---

## ♿ 26. Accessibility (App Store Accessibility Nutrition Labels)
> Apple's labels say a feature is supported only when the app's common tasks work with it: logging a workout, Progress, scores and Greek Rank, a GPS run, the paywall, sign-in. At launch (2026-10-28) only Dark Interface is claimed; Larger Text and Sufficient Contrast pending a device test and the contrast audit. Tick each one in App Store Connect only once its "done when" holds.

### Reduced Motion
- [x] (2026-11-02: `utils/motion.ts`'s `motionTiming` / `motionSpring` jump to the end with Reduce Motion on, in 26 files; `utils/layoutAnimation.ts` skips list animations; charts pass `isAnimated={!reduceMotion()}`; the AI star pulse doesn't start; Reanimated `entering=` animations already follow the setting. Left on purpose: opacity pulses, the hold-to-stop fill, dragging, progress fills, `RankUpCard`'s own crossfade, and the native stack push / slide-up, which iOS keeps under Reduce Motion) Route the big animations through `hooks/useReduceMotion.ts` (only `WorkoutSummaryScreen` and `SplashExit` use it today, against about 35 animated files): PR celebration, rank-up and frame unlocks, the count-up score rings, list entrances, chart bar animations. With Reduce Motion on, swap motion for an instant change or a short crossfade
- [ ] Done when: every common task above shows no sliding, scaling or bouncing with Settings → Accessibility → Motion → Reduce Motion on

### VoiceOver and Voice Control
- [ ] Label every icon-only control (about 140 labels against about 420 touchables today): set checkmark, set type, RPE, rest timer, exercise menu, reorder handles, the GPS Pause/Stop/minimize buttons, share, chart range and metric pickers
- [ ] Set inputs announce what they are ("Set 2 reps", "Set 2 weight, lbs") and checked sets announce "completed"
- [ ] Score rings, the week dots and charts get one summary label each ("Strength Score 79, Advanced") instead of reading their parts
- [ ] Done when: a full workout can be logged and saved, Progress read, and a run started and stopped with VoiceOver alone; then the same with Voice Control ("Tap Save")

### Larger Text
- [ ] At the largest Dynamic Type size (and the larger accessibility sizes), fix anything that clips or overlaps: fixed-height cards, set rows, tab and segment labels, stat tiles. Cap only where a layout truly can't grow (`maxFontSizeMultiplier`), never turn scaling off

### Sufficient Contrast (first update after launch; audit 2026-10-28)
> Contrast audit of 114 files, both modes, every accent preset. Base tokens, PR gold, switches and the GPS screen pass. These five block the label; most are one constant each.
- [x] (2026-11-02: `scoreRankTextColor` in `constants/strengthRanks.ts`, Legend #7A6000; `ScoreRing` takes a `textColor`) Score rank colors in light mode: `SCORE_RANK_COLORS` (`constants/strengthRanks.ts`) are 1.40 to 2.64 on white in `ScoreRing.tsx:63`, `ScoresCard.tsx:88,106`, `StrengthScoreScreen.tsx` (420, 445, 547, 579, 597, 635, 653) and `EnduranceScoreScreen.tsx:402,427`. Add a light text set (candidates: #4B5563, #0369A1, #047857, #C2410C, #7E22CE, Legend #8A6D00) and use it for text; keep the bright ones for rings and fills
- [x] (2026-11-02; light Aretē text darkened to #7A6000, 4.4:1 on the background before) Greek Rank names: make `rankTextColor()` (`constants/greekRanks.ts`) return `GREEK_RANK_TEXT_COLORS[mode][name]` for every rank, not just Aretē, and route `GreekRankCard.tsx:53` through it (also `GreekRankScreen.tsx:142,376,516`, `ProfileScreen.tsx:404`, `CoachScreen.tsx:866`, `GreekRankIntroScreen.tsx:85-87,117`). Fails today: light Aretē 1.40, Demigod 2.16, Athlete 2.75, Hero 2.78; dark Olympian 2.70, Titan 4.03
- [x] (warm-up was already done; drop set 2026-11-02) Set-type markers: light `warmup` #FF9500 (2.20) to #B25000 (5.20), which also fixes the "plateau"/status orange in `MuscleVolumeCard`, `AdvancedStatsCard`, `ProgressRateCard`, `PRDashboardScreen:612`; `dropset` #AF52DE (4.13) to #9A3FC7 light / #BF7FF0 dark
- [x] (2026-11-02) Dark accents: Indigo #5E5CE6 (3.36 on surface) to #7D7AFF with black `text`; Blue #007AFF (4.24) to #0A84FF. Update BRAND.md's accent tables with the new values
- [x] (2026-11-02) RPE picker: the selected tile's description (`WorkoutLog.tsx:2132`, `rgba(255,255,255,0.85)` on accent, as low as 1.72) to `colors.accentText`
- [x] (2026-11-02) Sign-in placeholders: `AUTH.placeholder` (`theme/authColors.ts`) #636366 (2.84) to #8E8E93 (5.22); they are each field's only label
- [ ] Lower priority (the light token is actually #AEAEB2, 2.2:1, and real text-field placeholders share it; those five are placeholders in all but name, so fix them with the token, not one by one): app `placeholder` token where it's used as text (`SetRow.tsx:268`, `EditProfileScreen.tsx:265`, `CreateRoutineScreen.tsx:543`, `NewExerciseForm.tsx:186`, `OnboardingAboutYouScreen.tsx:323`; light #767680 = 4.49); light `border` 1.26 (dividers vanish)
- [ ] Done when: rerun the `contrast-auditor` agent and it reports no blocking findings (`__tests__/rankTextColors.test.ts` now holds rank names and set markers to 4.5:1); check light and dark on a device, then tick Sufficient Contrast in App Store Connect

---

## 🏅 27. Achievements (planned 2026-11-03, built through 2026-11-06)
> Lifetime milestones (100 workouts, 1 million lbs) as badges, each one unique, earned once and kept. Designs: https://claude.ai/artifact/EzWhWnkzJqDaoxVgXqid1K (A grid, B ladders, C Trophy Hall, placement on Your Journey, unlock sheet, badge system). Greek Rank stays effort-only: achievements add no rank points.

### Decisions (owner)
- [x] Layout (owner, 2026-11-04): C, the Trophy Hall. Top to bottom: 3 pinned badges, "Almost there" (the three closest badges with progress rings, scrolling sideways), Milestones, Feats, Hidden ("1 found · 7 to find"), Recently earned. The Milestones section (the ladders; heading "Milestones", never "Ladders", owner 2026-11-04) is three per row, open on the page with no card behind each (owner, 2026-11-04), one per badge type the user trains. Nine fill a 3×3 for anyone who doesn't ride; a rider's tenth tile sits alone on a fourth row, accepted over merging Running and Ride into one track (owner, 2026-11-04): the current badge drawn big, the track name in small caps on one line, saying what it counts rather than the badge family's name ("Elevation", "Exercises tried", never "Olympus" or "Explorer") (short labels such as "PRs" so every name in a row lines up), the badge's name in bold, and "5 of 8 earned". No progress bar on the tiles (progress lives in "Almost there"); tapping a tile opens that track's full ladder. Plates is one tile for its three lifts ("8 of 12 earned"), and a track the user doesn't train yet is left out with a line such as "Ride distance appears after your first ride."
- [x] Placement (built 2026-11-05): a Trophies card on Your Journey (`GreekRankScreen`) below the rank progress card, showing the newest 4 and the next badge, with See all opening a new `Achievements` screen in `ProfileStack`. A full catalogue inside `GreekRankScreen` would double an already 670-line screen and bury the rank, which is that screen's job

### Decided (owner, 2026-11-03)
- Stored, not recomputed: each badge is a `user_achievements` row with its `earned_at` and the `workout_id` that earned it (Phase 1). Existing users get their real dates from `flask backfill-achievements --apply`, never 40 badges dated launch day
- Kept once earned: deleting or editing a workout never takes a badge back, the way `starter_granted` is never cleared. `evaluate_achievements` only inserts, and nothing deletes a row except account deletion
- Unit-native ladders: kg users get their own round thresholds for volume and distance (Catalogue below), never a converted pound or mile number. A badge earned in one unit stays earned after a kg↔lbs switch and the other unit's matching rung isn't awarded again
- An unlock is a moment: the sheet on `WorkoutSummaryScreen`, a share card, NEW tags until seen, and up to 3 badges pinned to the profile (Phases 3 and 4)
- No "rung" in user-facing text: "rung" is planning shorthand only. The app says "5 of 8 earned", "Workouts · 5 of 8", "All 8 earned", and names the badge itself ("Next: Phalanx, at 250")
- Free for everyone: no `has_premium()` check on the achievements routes and no lock on the screens. Badges are a habit loop for every account and cost nothing to compute
- Only show what the user trains (owner, 2026-11-03): a track appears in the trophy case once the user has logged that kind of workout, so a lifter never faces a wall of locked running badges. Always shown: Workouts, Weekly streak, PRs, Explorer, Comeback. Shown after the first strength workout: Volume, strength feats; Plates per lift, after the first set of that lift. After the first run: Running distance, running feats. After the first ride: Ride distance, Century. After the first GPS activity with elevation: Olympus. Once any badge in a track is earned, it stays visible even if the user stops that kind of workout. The "x of y earned" totals count only visible badges, so the number never jumps when a hidden track exists
- Hidden badges (owner, 2026-11-03): a few surprises that don't appear until earned. The trophy case shows only a count ("3 hidden badges to find") with no hints, and `GET /api/achievements` never sends an unearned hidden badge's name or rule, so it can't be read out of the app

### Catalogue (first pass, tune before building)
Badge art (owner, 2026-11-03: Greek objects, key rim, olive crown, Greek names). So no two badges look alike, each badge is built from three things:
- **Shape and icon by track, each a Greek object:** Workouts an aspis (the round hoplite shield, never a pointed medieval one) with a column; Volume an Atlas stone with a globe; Streak an Olympic torch flame; PRs a stele with Nike's wing; Running distance a milled drachma with a winged sandal; Ride distance a spoked chariot wheel; Comeback the bow of Odysseus; Elevation the peak of Mount Olympus; Explorer a pocket compass (round dial with a ring on top and N/E/W ticks) with a compass rose; Plates a pinax (Greek votive plaque, a wide tablet with notched corners) showing a side view of the bar loaded with 1 to 4 plates a side, so the badge itself shows the count, with the lift name above the bar and the weight stamped below (owner picked this 2026-11-03 over black-figure lifters and halteres); Feats a Panathenaic prize amphora
- **Metal and rim by rung:** rungs 1 to 2 bronze with a plain rim, 3 to 4 silver with a thin Greek key (meander) band, 5 to 7 gold with a full key band. A ladder of 4 runs bronze, silver, gold, marble. Nothing else in the app uses the key pattern, so it marks achievements. Badge gold is its own named color in `constants/achievements.ts`, never `#FFD700` (reserved for the Aretē rank) or `PR_GOLD`
- **Top rung of every ladder:** marble inside an olive crown (the *kotinos*, the real Olympic prize). Draw broad olive leaves in sage, never the pointed PR laurel (`LaurelWreath`, PR gold), so badges and PRs stay distinct
- **Names are Greek, and never a Greek Rank name** (Titan, Olympian, Aretē...), so a badge can't read as a rank. The threshold is stamped on the base

Ladders:
- Workouts logged: 1, 10, 25, 50, 100, 250, 500, 1,000 (Ephebe, Palaestra, Gymnasion, Hoplite, Hekaton, Phalanx, Spartan, Chiliad)
- Hours trained (sum of `Workout.duration`, minutes, over every workout of every kind, so it shows for everyone; a GPS run counts its time out, stops included; a workout with no duration adds nothing): 10, 50, 100, 250, 500, 1,000, 2,500 hours (Hōra, Hemera, Selene, Etos, Olympiad, Aion, Chronos: hour, day, the lunar month, year, the four-year Games cycle, an age, time itself). Badge: the Tower of the Winds (the Athens timekeeping tower, a sundial on every face) on a stepped base with a ball finial, and inside it a pedestal sundial with its gnomon, never a half-dial, which reads as the Eos sunrise
- Volume lifted: lbs 10K, 50K, 100K, 250K, 500K, 1M, 2.5M, 5M (10K, 50K, 100K, Quarter Million, Half Million, Atlas, Colossus, Herculean); kg its own round ladder (5K, 25K, 50K, 100K, 250K, 500K, 1M, 2.5M), never 1M lbs shown as 453,592 kg. Reads `Workout.volume` (always lbs) through `volume_in_user_unit`
- Longest weekly streak: 2, 4, 8, 12, 26, 52, 104 weeks (Fortnight, Month Strong, 8 Weeks, Quarter, Half Year, One Year, Two Years; longest, so a broken streak never re-locks anything)
- PRs: 1, 25, 100, 250, 500, 1,000, 2,500, 5,000 (First PR, then "25 PRs" up to "5,000 PRs"). Scaled up (owner, 2026-11-04: 300+ PRs at 86 workouts, so the old 500 top would fall inside a few months, before the Workouts ladder is half done). Counts `PREvent` rows of the PR types the app shows, so `estimated_1rm` (never a user-facing PR) is left out; one heavy set that also sets a reps-at-weight PR still counts twice, as the PR list shows it
- Running distance (runs and walks, never rides, so a cyclist can't pass Pheidippides in an afternoon): mi 10, 26.2, 50, 100, 250, 500, 1,000 (10 Miles, Pheidippides, 50 to 500 Miles, Odyssey); km 10, 42.2, 100, 250, 500, 1,000, 2,000
- Ride distance (rides only, the template-name `isCycling` / `is_cycling` match the PR code already uses): mi 25, 100, 250, 500, 1,000, 2,500, 5,000 (Hippeus, Hippodrome, Quadriga, Pegasus, Helios, Okeanos, Oikoumene: horseman, racecourse, four-horse chariot, the winged horse, the sun's chariot, the river around the world, the whole known world); km 40, 150, 400, 800, 1,600, 4,000, 8,000
- Olympus, labelled "Elevation" in the app (lifetime elevation climbed, `Set.elevation_gain` from GPS runs and rides): Greek mountains, so the thresholds are real heights and need no unit ladder; display in ft for lbs users like the rest of elevation. Lycabettus 277 m, Hymettus 1,026 m, Parnassus 2,457 m, Olympus 2,917 m, Olympus ×5 14,585 m, Dodekatheon (×12, one Olympus per god of the Twelve) 35,004 m
- Explorer, labelled "Exercises tried" in the app (distinct exercises logged, each with at least one completed set; library and custom both count): 10, 25, 50, 100 (Xenos, Periegetes, Argonaut, Polymath)
- Plates (best completed set on a barbell bench press, squat and deadlift, the same lift matching as the Strength Score's big lifts; raw `Set.weight`, warm-ups excluded): 1, 2, 3 and 4 plates per lift, lbs 135 / 225 / 315 / 405, kg its own round ladder 60 / 100 / 140 / 180. Three short ladders, 12 badges ("2 Plate Bench", "4 Plate Deadlift")
- Feats (one-off, gold, amphora): Bodyweight Bench, 2× BW Deadlift, 1,000 lb Club (best squat + bench + deadlift), First 5K, Sub-25 5K, Marathon distance in one run, Century (100 mi in one ride; km users Metric Century, 100 km), Nostos (the comeback: a workout after 14 or more days away, the same gap that restarts a routine rotation; "nostos" is the Greek homecoming, Odysseus' return. Copy says "Back at it." and never mentions how long the user was gone). Feat art (owner, 2026-11-03: each feat is custom, its own object, never a shared frame): Bodyweight Bench a Bronze Age oxhide ingot (the Greek talent was a weight) with a level balance scale; 2× BW Deadlift a Greek stone weight (*stathmos*, a trapezoid with a carrying handle) with the scale tipped; 1,000 lb Club Herakles' knotted club with "1000" on its head; First 5K the grooved starting sill (*balbides*) with a runner; Sub-25 5K a water clock (*klepsydra*); Marathon a herm (Hermes' roadside pillar) with his herald's staff; Century Hermes' winged traveller's hat (*petasos*); Nostos Odysseus' ship with his bow. A new feat needs a new object, so add feats sparingly.

Hidden (one-off, gold, shown only once earned; judged on the user's local date via `user_today()` and the workout's own date, never UTC):
- Neomenia: a workout on January 1 (the Greek new-month festival)
- Embolimos: a workout on February 29 (the Greek name for an inserted, leap day)
- The Three Hundred: the 300th workout, a quiet nod to Thermopylae between Hekaton and Phalanx
- Eos: a workout started before 6:00 local time (the dawn goddess). Needs new data: `Workout.date` is the server's `datetime.now()` (UTC) at save, not the local start, so the app has to send the local start hour with the save. Drop it if that's not worth a field
- Kairos: a negative-split run, second half faster than the first (the Greek "right moment"). Has to be worked out on the phone at save, beside `utils/bestEfforts.ts`, and sent with the run: per-point timing is gone once the polyline is stored, so it can't be backfilled for older runs
- Triad: a PR on bench, squat and deadlift in the same calendar week
- Eniautos: a workout on the anniversary of the user's first one (the Greek "full year come round")
- Pi: a run of 3.14 mi or km on March 14
Leave out anything that rewards skipping rest or training through illness (no "workout every day of a month", no "two workouts in one day"). Bodyweight feats read raw `Set.weight` against the bodyweight log at the time, like the strength score, never effective weight

### Phase 1: Backend (built 2026-11-05)
- [x] `user_achievements` table (migration `e0f1a2b3c4d5`): `user_id`, `key`, `earned_at`, `workout_id` (SET NULL when the workout goes; `delete_workout` clears it explicitly too), `seen`. Unique on (`user_id`, `key`). Keys name the rung, not the value: `workouts_5`, `volume_6`, `plates_bench_2`, `feat_bw_bench`, `hidden_triad`. So a kg↔lbs switch keeps the rung and can't award the other unit's matching one, with nothing to convert
- [x] Catalogue and `evaluate_achievements(user)` in `utils/achievements.py`. One replay of the user's history (four tuple queries: workouts, sets, PR events, bodyweight logs) credits each badge to the workout that crossed it, and both the save check and the backfill use it. Not the stats routes' totals as planned: those give today's value but not the workout that crossed a line, which the backfill's dates need. Revisit if saves get slow for 1,000-workout accounts
- [x] Runs after POST and PUT/PATCH (`_award_achievements`, after the workout commits, so a failure loses the unlock, never the workout); `new_achievements` in both responses, each with `title`, `rung`/`of`, `threshold`, `unit` and `next`. A workout with no set that has reps, time or distance counts for nothing
- [x] `GET /api/achievements` (tracks with `value`, `visible`, per-badge `earned_at`/`workout_id`/`seen`, `next` with `remaining`; feats; earned hidden only plus `hidden_remaining`; `unseen`; `earned_count`/`total_count` over visible badges) and `POST /api/achievements/seen` (`keys`, or none for all). Read-only GET: badges are awarded only on save or by the backfill
- [x] `flask backfill-achievements --apply` (dry run without `--apply`, `--user-id`). Backfilled badges are marked seen, so existing users don't open to dozens of NEW dots. Safe to re-run
- [x] Run `flask backfill-achievements --apply` on prod after deploy (done 2026-11-06)
- [x] Tests: `tests/test_achievements.py` (thresholds per unit, keep-once-earned after a delete, kg/lbs switch never re-awards, backfill dates and dry run, hidden never leaked, visibility, feats, triad, seen, account deletion); route guardrails cover the new routes
- Calls made while building (owner to confirm):
  - Hours (owner, 2026-11-05): per workout, the larger of the timer (`Workout.duration`, minutes) and its logged cardio minutes, the weekly summary's rule, so a run entered after the fact counts. The timer counts up to 4 hours (`TIMER_CAP_MIN`) so one left running overnight can't hand out badges that are kept for good; logged cardio minutes aren't capped
  - Separate bug found on the way: the CSV export divides `Workout.duration` by 60 again (`workout_routes.py`, `duration_min`), so exports show hours under a minutes header
  - Distance unit (owner, 2026-11-05): `User.distance_unit` (migration `f1a2b3c4d5e6`), reported by the app from Settings and onboarding, and re-sent at startup by `syncDistanceUnit` when the server disagrees (unset on the phone reads as mi, as everywhere in the app). Until an account's app reports it, the server falls back to the latest cardio set's unit, then the weight unit
  - Running distance is on-foot names only (run, jog, walk, hike, ruck, sprint), as planned ("runs and walks"). Rowing, swimming and ski erg still count toward Workouts, Hours and Explorer; if rowers or swimmers turn out to be a real group they get their own track
  - Weekly streak counts weeks with at least one workout, not the phone-side weekly goal (badges are kept, and the goal changes over time). Profile's "longest streak" uses the goal, so the two can differ: the ladder screen must say "Weeks in a row with a workout" (Phase 3)
  - 1,000 lb Club is the "450 kg Club" for kg users (1,000 lb is 453.6 kg). The club's stamp comes from the unit, "450" for kg (Phase 2)
  - Whole-workout distance feats allow 0.5%, so a logged 3.1 mi earns First 5K
  - Bodyweight feats fall back to the profile bodyweight when no bodyweight is logged, the Strength Score's source
  - Eos and Kairos are out of `HIDDEN` until the app sends their data (Phase 3 below), so `hidden_remaining` starts at 6. Each joins `HIDDEN` in the build that starts sending it, so the count never includes a badge nobody can earn

### Phase 2: Badge art (built 2026-11-05)
- [x] `components/achievements/AchievementBadge.tsx` draws any server key (`workouts_5`, `feat_nostos`, `hidden_pi`; no key = the unfound shard) at any size, layer for layer as the sheet does: crown, drop shadow, dark edge, enamel face, glint, gloss, marble veins, key band, fittings, engraving, raised icon, plate bar, stamp. Geometry is generated, not retyped: `design/achievements/tools/export_rn.js` writes `constants/badgeArt.ts` from `Badges.dc.html` (rerun after any sheet change). How each key is drawn, metals by rung, stamps, meanings and accessibility labels are in `constants/achievements.ts`, and a test checks it against the server catalogue so a new badge can't ship without art
- [x] Realistic finish and detailing as specified: gradients and offset copies only, no SVG filters
- [x] Badge back (`BadgeBack.tsx`): name, EARNED/NOT YET, date or goal, workout, which number, the name's meaning. `utils/badgeBackLayout.ts` fits every line to the outline at its own height (the export records each outline's free span per row): it shrinks to a floor, wraps the name to two lines and the meaning to three, and cuts a long workout name with an ellipsis. An outline that can't hold the text (the π, the helmet's T-opening) turns over to a round plate in the same metal, and only as a last resort does the meaning drop. Every badge in the catalogue is tested to fit. Fixed 2026-11-06: the test only fed a stand-in title and line, so every feat, most hidden badges and Dodekatheon turned over blank (their real one-line sentences couldn't fit even the plate). Goal and count lines now wrap, a long one-word name shrinks further, past the plate lines drop from the bottom so the name always shows, and the test runs each badge's real lines
- [x] Flip (`FlipBadge.tsx`): RN Animated on the native driver, a crossfade under Reduce Motion, and the face turned away hidden from screen readers. The parent owns `flipped`, so the Phase 3 card decides when to turn it
- [x] Ride's lugged wheel, Nostos' ship, the custom hidden badges and every feat's engraving, all from the sheet
- [x] One accessibility label per badge (`badgeAccessibilityLabel`)
- Differences from the plan above (owner to confirm):
  - Locked badges follow the sheet, not the earlier note: same shape, icon and stamp in the locked greys with a thin solid band, no crown and no lock glyph
  - The full meander key band "at hero sizes" was never drawn for badge outlines (the sheet only has one for the round profile frames), so every size uses the dashed band. A real meander along non-round outlines would need new design work
  - Light mode: rendered on white, the dark edge keeps every badge's outline clear and nothing washes out, so badges take no theme prop. `contrast-auditor` not run yet

### Phase 3: Screens
- [x] `screens/ProfileTab/AchievementsScreen.tsx` in the chosen layout (built 2026-11-05). Pinning is Phase 4, so until then the top of the hall shows the three finest earned badges (metal, then newest) under "Your top badges", with no Change button. Opening the hall marks new badges seen on the server, and their dots stay for that visit
- [x] (built 2026-11-05, `AchievementTrackScreen`; a line under the header says what a track counts where the name could mislead, e.g. "Weeks in a row with a workout.") Track ladder screen, opened by a Milestones tile (owner, 2026-11-04, mocked on the canvas): header with the track name and "5 of 8"; a Next card with the next badge inside the accent progress ring, its name, the plain threshold ("250 workouts") and "137 so far · 113 to go"; then every badge in order as a row (badge, name, plain threshold, earned date on the right) on a vertical line drawn in the accent up to the latest earned badge and grey after it. Plates opens one screen with a row of four per lift, "Best 245 lbs" beside each lift's name, earned plates dated and the rest "Not yet", and one line saying what counts. The top badge of a finished ladder takes the Next card's place with "All 8 earned"
- [x] (built 2026-11-05, `BadgeDetailModal`; Share on every earned badge since the share card shipped, the modal owning the card and the capture. `GET /api/achievements` now sends each earned badge's `workout_name` and `workout_cardio`, so the back names the workout and View Workout opens the cardio screen for a run) Tapping any badge (track ladder, Feats, Hidden, Recently earned) lifts it onto a card over the 0.6 backdrop and flips it; tap again to flip back, Close to dismiss. Never a slide-up sheet. Earned back: as under Detailing, with View Workout and Share. Locked back (owner, 2026-11-04): name, "NOT YET", the plain threshold, "137 so far", "113 to go" and the name's meaning, drawn in the locked greys, with no buttons. A feat flips in place with no ladder screen; an unfound hidden badge's back reads "Keep training. This one finds you." and never hints at the trigger
- [x] (built 2026-11-05, `TrophyHallCard`, below the progress card until the Your Journey redesign moves things) Trophy Hall card on `GreekRankScreen` (owner, 2026-11-04, mocked on the canvas): a header row "Trophy Hall · 30 of 70 earned ›" that opens the hall, the three latest badges in the badge art with a small accent dot on any not yet `seen` (no NEW pills), and one line "Almost there 500 PRs, 61 to go". No progress bar and no coloured border
- [x] (built 2026-11-06, `GreekRankScreen` and `components/ChooseFrameSheet.tsx`) Your Journey redesign alongside it (owner's picks 1, 2, 3, 5 and 6, 2026-11-04, mocked on the canvas):
  - Hero leads with the gap: rank name, then "7 points to Demigod" (`ptsToNext`), then a small "Score 41 of 100 ⌄" button (owner, 2026-11-04: tap to show more). It opens What builds your score right under the hero and pushes the rest down, chevron flipped, `accessibilityState={{ expanded }}`; tap again to close. Closed when the screen opens. Animate the open with `LayoutAnimation`, skipped under Reduce Motion (`utils/motion.ts`). At the top rank, "You've reached the highest rank."; when held back by a gate, the gate line takes the points line's place
  - The one "Progress to {next}" card becomes three: **Progress** (the bar, the percent, and the band's ends "Hero · 28" / "Demigod · 48"); **What builds your score**, behind the score button above (each part's weight, "40% of your score", what it counts: Consistency "Weeks you trained, out of the last 12", Dedication "Workouts in the last 3 months", Volume "Working sets and cardio a week", then one tip naming the lowest part); **Top ranks** as its own card, still only when `showTopRanks`, with the gates' own Complete Profile / Log Bodyweight buttons
  - The tip is fixed copy per part, not AI: Consistency "Training in more weeks moves it most", Dedication "Each workout adds to it", Volume "A couple more working sets each session moves it most"
  - Frames move to the avatar (pick 3): the Use This Frame / Frame Equipped button and the "Rank up to unlock frame" hint between the rank circles and Progress go. A pencil badge on the hero avatar ("Change frame", 44pt target) opens a Choose a frame sheet: every rank's frame on the user's avatar, unlocked ones tappable (a tap puts it on through the existing `handleEquip` and closes), the one in use ticked, locked ones dashed with a lock and the score that unlocks them ("At 48"), unlocks following the rank held, never the raw score. The rank circles keep their scroll and selection, which now only shows that rank's range
  - Score links become cards inside Top ranks (pick 6, owner 2026-11-04: only the top ranks need them). The two outlined Strength Score / Endurance Score buttons at the bottom of the screen (`SCORE_LINKS`) go. Top ranks, still only when `showTopRanks`, replaces its two Strength / Endurance bars with two small cards side by side: the score's name with a chevron, the percentile large ("62nd percentile"), and "Counts" with an outline in the rank colour on the higher one, the one the gates read (`bestLeg`). Each opens its score screen with the same cross-tab `navigate('ProgressTab', { screen, initial: false })`. A leg with no score yet shows "–" and still opens its screen. Below the top ranks both screens stay reachable from Progress (`ProgressOverview`)
  - Unchanged: the letters in the rank circles
  - Calls made building it (owner to confirm):
    - The "Your score has earned Titan" banner is gone: when a gate holds the rank back, its line ("Reach the 50th percentile... to unlock Titan") takes the points line's place in the hero, as planned, and the Top ranks hint drops out wherever it would repeat the hero
    - The equipped star on the rank circles is gone, since the sheet shows "In use". Locked circles still preview their frame; locked frames in the sheet are the mock's dashed ring and lock
    - "At 80" on Titan's and Aretē's locked frames gives the score only. Their gate also applies, which Top ranks says
    - Choose a frame is a slide-up sheet (grabber, tap outside to close), four frames a row, "3 of 7 unlocked"
    - At the top rank the Progress card is titled with the rank and its ends read "Aretē · 92" and "100"
    - A tie for the lowest part goes to the part listed first (Consistency, the heaviest)
    - The pencil badge is drawn at 34 pt; the whole avatar is the button, so the target is well over 44 pt
- [x] (built 2026-11-06: geometry in `utils/frameArt.ts`, ported from `design/achievements/tools/gen_frames.js`; `LaurelRing` removed, nothing else used it) Profile frames redesign (`components/ProfileAvatarFrame.tsx`, owner asked 2026-11-04, mocked on the canvas): each rank keeps everything below it and adds one Greek ornament. Neophyte a plain ring; Athlete + a fine outer line; Hero + a Greek key band between two rails; Demigod + an egg-and-dart border outside the outer rail, eggs nearly touching with fine darts between and a thin rim around them (owner, 2026-11-04, chosen over four palmettes, which they didn't like, phalerae and bead-and-reel); Olympian + twelve studs (one per Olympian), large and in a pale tint of the rank colour so they read against the border; Titan + a ring of carved stone blocks, kept thin (about 4 units deep in the 120-unit frame) with the egg-and-dart right against it, or the frame grows past every other rank; Aretē gold, with the olive crown in place of the egg-and-dart (the crown sat hidden behind the border when both were drawn)
  - Readiness review (2026-11-04, every rank at hero, 72 and 44 px on the dark, light grey and white backgrounds), all fixed in the mock:
    - Every rank starts at the same distance from the photo (inner edge about 2 units out on a 36-unit photo radius), so changing frames never moves the photo; Neophyte and Athlete used to sit further out, which showed as a white halo in light mode
    - The egg-and-dart and Titan's blocks sit on a ground band in the rank's dark tint, so the page never shows through as white ticks between eggs or blocks
    - Light theme: the black offset shadows drop to about 20% (they read as heavy outlines on white) and every frame gets a 0.7-unit edge in the rank colour mixed 45% toward black, which keeps the yellow Aretē gold visible on white. `ProfileAvatarFrame` needs the theme `mode` for this
    - Under 64 px Titan drops the egg-and-dart and its blocks become the outer edge (blocks, eggs and studs together were noise at 44 px)
    - Reach past the photo, as a multiple of the photo radius: Neophyte 1.14, Athlete 1.24, Hero 1.34, Demigod and Olympian 1.50, Titan 1.57, Aretē 1.58. `frameOverflow` returns the part of that beyond `size`, per rank. Nothing reaches the edge of its own drawing box (Aretē's leaves were clipped there before the review)
  - Metal finish from each `GREEK_RANK_COLORS` value (diagonal sheen from a lighter to a darker mix of it, dark offset under every ring and ornament), gradients only, no SVG filters
  - Aretē's `LaurelRing` (the PR laurel) becomes the olive crown the top badges wear, so ranks, badges and PRs never share an ornament
  - Under 64 px (the 44 px rank-up card, the Home avatar) the key band drops out and the rails merge into one ring; ornaments stay. Ornaments draw outside the box through `frameOverflow`, extended from the wreath to every rank that has one, so callers keep their layout
  - The whole-frame opacity pulse (Olympian and up) becomes a glint rotating around the rim on the native driver. It must check `reduceMotion()` and stay still, as the current pulse now does (2026-11-04, `__tests__/ProfileAvatarFrame.test.tsx`)
  - Calls made building it (owner to confirm):
    - `frameOverflow(rank, size, avatarSize)` now takes the avatar size, since reach is a multiple of the photo radius; every caller passes it. The frame's 120-unit box is scaled so the photo radius (36 units) matches `avatarSize`
    - Your Journey's rank circles are 22 apart, was 16, so Titan's blocks and Aretē's crown side by side don't touch
    - "Small" is a frame `size` under 64 px: Home (44) and the rank-up card (44). Choose a frame (64) and Profile (72) get the full frame
    - Not checked on a device yet: the hero (116) now reaches 25 px past its box with Aretē, was 15
- [x] (built 2026-11-06, migration `d9e2f6a3b8c5`; WorkoutLog sends it only for a new workout dated today, counted back from the timer; a GPS save uses its first fix) Eos: the app sends the local start hour with the save (`WorkoutLog` has `startRef`; GPS has its start), stored in a new nullable `Workout.local_start_hour`; Eos joins `HIDDEN` and checks it < 6. New workouts only, no backfill
- [x] (built 2026-11-06, `isNegativeSplit` in `utils/bestEfforts.ts`: the second half of the distance in less moving time than the first, Run activity only, 1.6 km or longer; editing a run's sets clears it) Kairos: the phone works out a negative split at save beside `utils/bestEfforts.ts` (second half's pace faster than the first's) and sends it on the exercise; stored on `Exercise` (nullable bool), since the replay rebuilds badges from history and a value only in the request would be lost. New runs only
- [x] (built 2026-11-05, `AchievementUnlockSheet`; the save's `new_achievements` ride to the summary as `newAchievements` from both `WorkoutLog` and GPS saves) Unlock sheet on `WorkoutSummaryScreen` from `new_achievements` (several at once: show the highest, "+N more"). Kept to the badge, its name and one line of what it took and what's next ("Your 100th workout logged. Next: Phalanx, at 250."); no ladder dots and no "5 of 8 earned" (owner, 2026-11-04), which live on the track ladder screen. Follow Reduce Motion (`utils/motion.ts`), no confetti when it's on
- [x] (built 2026-11-05, `AchievementShareCard`, shared from the unlock sheet and the badge modal) Share card in `components/share/`, kept uncluttered (owner, 2026-11-04): the standard frame (accent strip, `#0D0D0D`), the wordmark alone at the top, the badge large with a soft glow in its metal, its name, one line of what and when ("Your 100th workout · Sep 28, 2026"), a divider and "Excellence, logged.". No ladder dots, no stats strip, no laurel (that's the PR card's)
- Calls made building the unlock sheet and share card (owner to confirm):
  - Which badge leads: the finest metal (a crowned top rung above gold), then the newest, the order "Your top badges" uses
  - Several at once (owner, 2026-11-06): swiped through rather than "+N more". The heading reads "3 ACHIEVEMENTS UNLOCKED", dots below the pager jump to a badge, each badge is set down the first time it's shown (the lead with a heavy thud, the rest a medium one) and Share shares the one on screen. "See your Trophy Hall" under the buttons closes the sheet and opens the hall in the Profile tab
  - It waits its turn: 0.9 s after the summary opens, 1.7 s with PRs, 3 s after a rank-up, so it never covers the PR haptic or the promotion mid-animation. A slide-up sheet with a grabber (drag down or tap outside to close), as the Unlock mock draws it; the "never a slide-up sheet" rule is for tapping a badge
  - Under Reduce Motion it appears without the slide or the badge's drop. No confetti (owner, 2026-11-06): the summary already fires its own, and two bursts were too much
  - "ACHIEVEMENT UNLOCKED" is in the badge's own metal; in light mode the metal's dark face colour, since the pale ink is unreadable on white
  - The line names the next badge's threshold plainly ("Next: Phalanx, at 250.", "Next: Atlas, at 1,000,000 lbs."). Ordinals now take commas ("Your 1,000th workout"), which `fmtOrdinal` lacked
  - Opening the sheet doesn't mark the badge seen: the Hall's dot is the second chance to notice a badge that came with two others
  - The badge is set down rather than popped (owner, 2026-11-06): it starts lifted, larger and tilted 7°, falls faster as it comes down over a shadow that tightens and darkens, then squashes slightly, sends a ring in its metal out from the impact and lands with a heavy haptic, which lights the glow (`SetDownBadge`). The Trophy Hall's three top badges are set down the same way as it opens, finest first, 0.14 s apart, with light haptics
  - Untrained tracks (owner picked option 1, 2026-11-06): a "Still to discover" row after Milestones replaces the grey text lines, one locked silhouette per track (its shape and icon, no stamp, no name) with the label and "After your first ride"; a tap shows the full sentence. Not yet covered, offered as follow-ups: untrained Plates lifts, a count of feats still hidden, and a "New in your Trophy Hall" line when a save first reveals a track

### Phase 4: Showcase
- [x] (built 2026-11-06) Pin up to 3 badges to the profile (`ProfileScreen` under the avatar), stored server-side so followers see them once §11 social ships
  - `user_achievements.pin_position` plus `User.badge_pins_saved` (the PR-pins pattern: choosing none is told apart from never choosing); `PUT /api/achievements/pins` takes earned keys in order; `GET /api/achievements` adds `pinned` and `pins_saved`
  - Until the user picks, Profile and the top of the Hall show the three finest, as before. The Hall's top section gets Change, opening `PinBadgesSheet` (tap order is display order, up to 3); its caption reads "Pinned to your profile" once chosen
  - Profile shows them at 40 pt under the name and bio, inside the profile card; a tap opens the Trophy Hall
- [ ] Optional push notification for an unlock earned outside a workout save (backfill, a streak week closing). Not built: nothing awards a badge outside a save today (a streak only counts on the save that extends it, and the backfill marks its badges seen), so there is no unlock for it to announce yet

### Ideas for later
- Seasonal or monthly challenges (e.g. 12 workouts in November) as a separate track that expires
- A few hidden badges revealed only when earned
- Coach mention: the weekly review can name a badge earned that week

### Done when
- [ ] A new and an existing account see correct badges and dates after the backfill, an unlock appears on the workout summary, and a kg user never sees a pound threshold

---

## 🎞️ 28. Design & Motion Follow-ups (from the 2026-11-10 design pass)
> Left over from the design tooling pass: impeccable's native audit of WorkoutLog (`.impeccable/audits/2026-11-10-workoutlog-native.md`) and the Emil Kowalski animation audit. Done so far: worklets verified on SDK 57, DESIGN.md, PRODUCT.md, WorkoutLog's VoiceOver labels and 44 pt targets (guarded by "gives every icon-only button a VoiceOver label" in `codeGuardrails.test.ts`), tab and Coach segment fades removed, shared ease-out curves in `utils/motion.ts`, the calmer set check mark and the Reanimated rest bubble.

### Motion
- [ ] Workout summary cascades (audit #5): the summary's staggered entrances run long; tighten or cut them so the result shows at once
- [x] (2026-12-03) Rest timer: the overlay fades in rather than appearing, and minimizing morphs it into the bubble (and back on expand) instead of swapping

### Accessibility (feeds §26)
- [x] (2026-12-08: 39 labelled; the one left is the PR accordion header, whose text comes in as a prop and which VoiceOver already reads) Label the 40 icon-only buttons still in `ICON_ONLY_ALLOWED` (17 files) in `codeGuardrails.test.ts`, shrinking the baseline as each file is fixed
- [ ] Check WorkoutLog at the largest accessibility Dynamic Type sizes (AX1 to AX5) and fix what clips or overlaps
- [x] (2026-11-25: `ElapsedClock` in WorkoutHeader ticks itself; WorkoutLog reads `getElapsed()` from refs) Isolate WorkoutLog's per-second clock so its tick doesn't re-render the whole log (audit finding)
  - [x] (2026-12-03: `RestTimer` ticks itself from the finish time; WorkoutLog arms one timeout for the end) The rest timer's countdown (`restRemaining`) is still WorkoutLog state, so the log re-renders each second while resting. Same fix: let `RestTimer` tick from `restEndsAtRef`

### Housekeeping
- [x] Commit Emil's 11 animation skills in `.claude/skills/` (MIT): emil-design-eng, animate-expo, review-animations, improve-animations, find-animation-opportunities, remove-animations, choreograph, animation-performance, animation-vocabulary, break-ui, apple-design
- [x] Add `.expo/` to `.gitignore`
- [x] (legal pages and email body done in b6f8006 on 2026-11-10; the sender name's macron 2026-11-25, RESEND_FROM is unset on Railway so the default is what sends) Replace the old app name with "Aretē: Strength & Cardio Log" in `privacy.html`, `terms.html`, the password reset email in `auth_routes.py` and `MAIL_DEFAULT_SENDER` in `.env.example`; check `RESEND_FROM` on Railway. Show the legal wording to the owner before changing it
- [ ] Share card footer text #636366 to #8E8E93 for contrast
- [ ] Speed up the full Jest run (~11 min: 155 suites at `--maxWorkers=2`, 665 s on 2026-11-17). Profile which suites are slowest first (`--verbose` timings); screen files pay a one-time render and module init each, so the heaviest few likely dominate

### Website (step 5 of the design pass)
- [x] Hallmark audit of the marketing site, then a redesign against DESIGN.md (Archivo, the marketing tokens) with a few GSAP touches that follow `prefers-reduced-motion` (2026-11-10: `homepage.html` only; audit was manual because Hallmark's linter wasn't allowed to run)
- [ ] Recapture the 8 site screenshots (`src/brand/shots/`) in the Green accent: they show Blue, and DESIGN.md says Green is the only accent outside the app
- [ ] Decide whether DESIGN.md keeps uppercase tracked eyebrows on the site (Hallmark bans them; the redesign kept them only on feature names)
- [ ] Keep improving the site past the 2026-11-10 redesign (owner: "looks good for now but definitely want to improve it"). Live now: bigger type, 60px header logo, desktop-only parallax on the phone shots (hero phone -35%, section phones ±20%, Plans ±30%). Open: how strong the parallax should be, and anything richer (pinned scrolling sections, a mobile treatment)

---

## 🔗 29. Supersets (planned 2026-11-17)
> Group two or more exercises in a workout so the lifter alternates between them (A1, A2, A1, A2...) and rests once per round instead of after every set. Covers pairs, tri-sets and giant sets with the same code. Replaces the old stub in §9.
>
> **Design decision: keep the blocks, link them.** The §9 stub said "alternating A/B rows". Interleaving sets from different exercises into one list breaks `ExerciseBlock`'s per-exercise memoization, its column header and the set-row numbering, and isn't how mainstream apps do it. Instead each member keeps its own block, joined by a colored rail on the left with "A1" / "A2" labels, and the *behavior* alternates: checking a set moves focus to the partner's same set, and rest starts only when a round is finished.

### Rules (decide once, enforce in one util)
- A group is identified by `superset_group` (small int, unique within one workout). NULL = not in a superset
- Members of a group are always **contiguous** in exercise order. A group with fewer than 2 members dissolves
- Cardio exercises can't join a superset (GPS runs, distance sets); strength and duration (timed holds) can
- Letters come from position, not the stored number: the first group in the workout is A, the next B. Stored ints are just keys, renumbered 1..n on save
- A **round** is the *i*-th working set (anything but `'W'`) across every member that has one. Warm-ups sit outside rounds, so A with two warm-ups still pairs its first working set with B's first. Uneven set counts are fine: a member with fewer sets just drops out of later rounds
- Checking a working set that doesn't finish its round moves focus to the next member's set in that round (always, whatever the auto-rest setting) and starts no timer. Checking the set that finishes a round starts rest if auto-rest is on. Warm-ups keep today's rule (never start rest, no jump)
- Supersets change nothing about PRs, volume, muscle sets or scores: each member's sets are still that exercise's sets

### Phase 1: logging (backend)
- [x] `Exercise.superset_group` nullable Integer in `models.py`, in `to_dict`; migration (check the latest `down_revision`)
- [x] `POST /api/workouts` and both branches of `PUT/PATCH /api/workouts/<id>` (existing exercise and new exercise) read `superset_group`. Validate: int in 1..50 or None (reject `bool`, which is an int in Python), anything else stored as None (the route guardrail test sends garbage bodies and must not 500). An existing exercise whose payload omits the key keeps its value, so old app builds editing a superset workout don't wipe it
- [x] Server-side normalize after writing a workout's exercises: drop groups with one member and groups whose members aren't contiguous by `order`, ungroup cardio, then renumber 1..n by first appearance (same rule as the app's util, mirrored; tests share cases)
- [x] `GET /api/workouts/export` CSV gains a `superset_group` column
- [x] Hevy import: map the CSV's `superset_id` column (already in the `test_import.py` fixtures, currently ignored) onto `ParsedExercise` → `superset_group`. Strong has no superset column
- [x] Tests in `src/tests/`: create/edit/round-trip, omitted key preserved on edit, garbage values, single-member and non-contiguous groups normalized, Hevy import keeps pairs, other user can't see or touch it (existing IDOR coverage)

### Phase 1: logging (app)
- [x] `utils/supersets.ts` (pure, fully unit-tested): `normalizeSupersets(exercises)`, `pairExercises(exercises, a, b)` (moves b next to a, joins a's group or makes a new one), `removeFromSuperset(exercises, idx)`, `supersetLabels(exercises)` (→ "A1", "A2", "B1"... or null), `nextInRound(exercises, exIdx, setIdx)`, `completesRound(exercises, exIdx, setIdx)`
- [x] `ExerciseEntry.superset_group?: number | null` in `components/workout/types.ts`; the save payload in `WorkoutLog.tsx` (~line 1445) sends it, renumbered via `normalizeSupersets` first
- [x] Prefill plumbing (see the app CLAUDE.md "WorkoutLog prefill"): add the field to `PrefillWorkoutData`, `prefillToEntries` in `WorkoutLog.tsx`, and `WorkoutDetails.buildPrefill` so Edit and Perform Again keep supersets. `buildTemplatePrefill` waits for Phase 2
- [x] Exercise menu (the "..." menu around `WorkoutLog.tsx:1980`): "Superset with..." (right after Replace Exercise) opens a bottom sheet of the other exercises; tapping one pairs them at once, no confirm step. Cardio exercises are left out of the sheet entirely, and the menu item is hidden on a cardio exercise's own menu. If no other non-cardio exercise exists, the item is hidden too. For a member already in a superset the menu shows "Add to superset..." (same sheet, makes a tri-set) and "Remove from superset". Goes through `queueAfterMenuDismiss` like Replace/Swap. Mockup: https://claude.ai/artifact/V7udwJrXdsyDXRWTgRsx9U
- [x] `ExerciseBlock`: a `supersetLabel?: string` + `supersetEdge?: 'first' | 'middle' | 'last'` prop (primitives, so `React.memo` still skips); renders the accent rail and the "A1" chip in the header. Rail color from theme tokens, not a new hex. The chip gets a VoiceOver label ("Superset A, exercise 1 of 2")
- [x] `toggleSetDone`: use `completesRound` to gate `startRest`, and on a non-final set scroll/focus to `nextInRound`'s set (reuse `listRef` and `onRegisterSetInput`). Keep the PR banner logic untouched
- [x] Every way the exercise list changes runs `normalizeSupersets`: remove (`deleteEx`, an Alert with no undo; removing one of a pair dissolves the pair), menu move up/down (`moveExercise`; replaced 2026-12-11 by the menu's Reorder item, which opens reorder mode), replace and swap keep the group unless the new exercise is cardio, add appends ungrouped, reorder mode (see below)
- [x] Reorder mode: `ExerciseReorderRow` shows the letter; after a drop, `normalizeSupersets` keeps the run that holds the group's first member and ungroups strays. Moving a whole group as one row is a later improvement (ties into §20)
- [x] Current exercise: `currentExercise` in `utils/liveActivityProps.ts` is "first exercise with a set left", which stays on A1 through a superset. It feeds the Live Activity (`currentExerciseName`, `nextSetLines`) and the minimized bar's label in `navigation/AppTabs.tsx`. Make it superset-aware (the member owning the lowest unfinished round's next set) and add cases to `__tests__/liveActivity.test.ts`
- [x] Minimized session, crash backup and offline queue store `ExerciseEntry` whole, so the field rides along. Add a restore test that a superset survives minimize/resume and a cold-start restore
- [x] Read-only views: `components/WorkoutDetails.tsx` shows the rail + letters (the screens that wrap it get it for free). Summary screen and share cards: letters only, or skip for now
- [x] Tests: `__tests__/supersets.test.ts` for the util (contiguity, uneven sets, three-member groups, dissolve on remove); WorkoutLog tests for pairing from the menu, rest gating, focus jump, save payload, and edit round-trip

- [x] `Workout.exercises` comes back sorted by `order` (it was database order, so a reorder made in Edit didn't show and a superset could come back split)
- [x] `toggleSetDone` scrolls to a timed-hold partner too (`DurationSetRow` registers its seconds input)
- [x] The keyboard's next-field order runs across a superset round by round (`logOrder`, used by `focusNextInput`)
- [x] (2026-12-08) Device check on iOS and Android: rail and chip in light and dark, pairing, rest gating, scroll to partner, Live Activity name
- [x] CHANGELOG entry (the server part ships ahead of the app, so it needs its own "## Server" line)

### Phase 2: templates and routines
- [x] `WorkoutTemplateExercise.superset_group` + migration; `WorkoutTemplate.to_dict(include_exercises=True)` returns it per exercise; template create/update routes accept it (same validation and normalize)
- [x] `TemplateExercise` type and `buildTemplatePrefill` carry it, so a superset template logs as a superset from Home, Coach, routines and the template screen alike
- [x] Template editor: pair/unpair in the same style as WorkoutLog (a Superset swipe action opens the same picker, which offers "Remove from superset" for a member)
- [x] "Save as template" from a workout keeps the groups
- [x] Requests send `superset_groups` alongside `exercise_template_ids` (template create/update, routine days). A template PATCH without it keeps each exercise's stored group, for older builds
- [ ] Creating a routine with new days (`CreateRoutineScreen`) has no pairing UI: pair in the day's template afterwards. Add it there if people ask

### Phase 3: Coach and polish
- [x] AI-generated routines and workouts may pair exercises: `_superset_directive` in `ai_routes.py` sets the allowance from goal, experience and session length (none for beginners, 75+ min, or strength unless 45 min or less; 1-2 pairs at 45 min or less; at most one at 60), the model marks pairs with a letter, `_supersets_from_letters` holds them to the normalize rules, and the day's `superset_note` is shown in the preview. Saved through `/api/ai/save` `superset_groups` (preview and onboarding)
- [ ] Measure: how often generated plans keep their pairs vs unpair them before saving (needs a privacy-policy check before recording anything)
- [x] (2026-11-23: nothing to change) The Coach's workout context mentions supersets, so it doesn't read A1/A2 as separate unrelated work. No Coach prompt lists workouts exercise by exercise: they get per-muscle set counts, PRs and the routine rotation, which a superset doesn't change. Revisit if a prompt ever lists a workout's exercises
- [x] Rest between members: optional short rest (Off by default; 10-60s) in Profile > Workout Settings, `workout_superset_rest_${uid}`. Runs only with auto-start rest on; the full rest still follows the round. Not in the in-workout settings sheet yet
- [x] (2026-12-15, not yet on a device) Drag a whole superset as one unit: `DraggableList`'s `blockOf` (an exercise's `superset_group`, `supersetBlock`) in WorkoutLog's reorder mode, TemplateDetail and AIWorkoutPreview. Holding any member lifts the whole superset; a single row can't land inside one; VoiceOver Move up / Move down step the block. Changing A1/A2 order or pulling a member out by dragging is gone (owner's choice): Remove from Superset unpairs
- [x] CHANGELOG + help/FAQ entry in the new Help & FAQ screen (FAQ 2026-11-23, "How do supersets work?")
- [ ] What's New bullet for the store listing

### Decided with the owner (2026-11-17)
- Supersets are **free**: no premium gate anywhere (logging, templates, Coach)
- Entry point is the **exercise menu only** ("Superset with..." / "Remove from superset"); no long-press on the block header

## 💬 30. Ask the Coach (planned 2026-12-24)
> Premium users ask the Coach questions, but only from a fixed list: no free text. The app sends a question id (plus an exercise id for the lift questions) and the server builds the whole prompt from its own template, so nothing the user types reaches the model and a modified client can only send an unknown id (400). Reuses the insights machinery: `_build_insights_context`, `COACH_VOICE`, `_brand_copy`, `create_message` cost logging and `daily_budget_spent()`.
>
> **Status: planned, not started.** The owner confirms the question list below before work begins.

### Decided with the owner (2026-12-24)
- **Premium only.** Free accounts get no questions (same as insights)
- **10 questions a day** for premium, the same as generation
- **Answers are not stored on the server in v1.** Recording which questions people ask is behavioural data, and `paywall_events` is the only kind recorded today: storing questions would mean changing the privacy policy and App Store privacy answers first. Answers are cached on the device only
- **Single-turn.** Each answer is generated fresh from the question and the user's data; earlier answers in the thread are not sent with a follow-up

### Question catalog (v1, owner to confirm)
| id | Shown as | Param | Context it uses |
|---|---|---|---|
| `stalled_lift` | Why has my [lift] stalled? | exercise | top-set history, PR events, weekly volume for that lift |
| `next_weight` | What should I lift next time on [lift]? | exercise | last 3 sessions, RPE, weight steps |
| `train_today` | What should I train today? | none | routine rotation (`_routine_rotation_context`), last 7 days' sets per muscle |
| `neglected_muscles` | Which muscles am I neglecting? | none | 28-day sets per muscle |
| `volume_check` | Am I doing too much or too little? | none | weekly sets per muscle vs goal and experience |
| `deload` | Do I need a deload? | none | weeks without a break, PR rate trend, adherence |
| `raise_score` | How do I raise my Strength Score? | none | score breakdown, weakest lift percentile |
| `cardio_progress` | How's my cardio going? | none | endurance score, best efforts, cardio volume |

Left out on purpose: sleep and recovery questions (the app has no data for them).

### Backend
- [ ] `utils/coach_questions.py`: the catalog, one entry per id (label, param type, context sections it needs, instruction to the model). The only source of question text
- [ ] `GET /api/ai/questions` returns the catalog (ids, labels, param type), so questions can be added or reworded with a deploy, without an app build
- [ ] `POST /api/ai/ask`: `@jwt_required`, `has_premium` gate, `daily_budget_spent()`, `@limiter.limit('10 per day')` keyed `ai_ask:<user>`. `AiAskSchema` in `schemas.py`: `question_id` validated against the catalog ids, `exercise_id` required only for exercise questions
- [ ] Exercise param: must be a global exercise or the user's own custom one (else 404), and one the user has logged. Its name is inserted by the server, quoted as data (a custom exercise name is user-typed text, the one remaining injection path, already present in insights)
- [ ] Split `_build_insights_context` into sections that can be built separately, so each question builds only what it needs (smaller, cheaper prompts). Insights output must not change: run `scripts/coach_prompt_check.py` before and after
- [ ] Structured output `{ answer, action_items (max 2), follow_ups (max 3 ids) }`; the server drops follow-up ids not in the catalog (and the one just asked); text through `_brand_copy`. `COACH_MODEL` at low effort, short answers
- [ ] Tests: unknown id 400, missing/foreign exercise 400/404, free user refused, rate limit, budget spent, follow-ups filtered, fresh user with no data gets an answer not a 500. Both routes covered by `test_route_guardrails.py` automatically (neither is public)

### App
- [ ] "Ask the Coach" section on the Coach segment of `CoachScreen`, below Insights: question chips from `GET /api/ai/questions`. Hidden for free accounts, like Insights
- [ ] Tapping a chip opens a sheet in the onboarding coach-chat style: the question on the right, the Coach's answer on the left with a typing indicator, follow-up chips underneath. A follow-up adds the next exchange to the same thread (each still single-turn on the server)
- [ ] Exercise questions open a picker of exercises the user has logged first
- [ ] AsyncStorage cache per question + param for the day (key constant owned by the screen or in `constants/`), so a repeat question costs nothing
- [ ] Errors: rate limit and budget-spent messages from the server shown as is; offline handled with `isNetworkError` like insights
- [ ] Tests: chips render from the catalog, exercise picker step, cached answer reused, follow-up tap, free account sees nothing
- [ ] CHANGELOG (server entry ships first), Help & FAQ entry, What's New bullet

### Later (not v1)
- Store questions and answers server-side so the Coach remembers them and answers can take thumbs up/down (privacy policy and App Store privacy answers first)
- Multi-turn follow-ups that send the earlier exchange
- More parameter types (a specific workout, a muscle group)
