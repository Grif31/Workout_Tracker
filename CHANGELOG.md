# Changelog

## 1.2.4 update (2026-12-17)

Over the air to 1.2.4 builds (update group 6c3fb190, commit 94e82e0).

### Bug Fixes
- Launch is one smooth splash: the logo no longer blinks out between loading steps.
- Exercise detail charts draw once instead of replaying when you switch tabs.
- Badges: the olive crown is shaded, and a badge no longer shrinks as its edge turns side on.

## Server (2026-12-16)

Backend only; live for every app version.

### Bug Fixes
- Admin dashboard: "today" follows Eastern time (`ADMIN_TZ` overrides), not the server's UTC, so workouts logged on a US evening count as today instead of showing 0.

## 1.2.4 (2026-12-15)

### New: Supersets
- Pair exercises into a superset from the exercise menu. Partners are marked A1, A2 and sit together in your log.
- Rest starts once you've finished a round, not after every set. The keyboard's Next key moves through the superset round by round.
- Want a breather between partners? Turn on Rest Between Superset Exercises in Workout Settings.
- Templates and routines can hold supersets, and Save as Template keeps them.
- AI-generated workouts and routines can pair exercises when your schedule suits it, with a line on why.
- Hevy imports keep their supersets.

### New: Smallest weight jump
- Set the smallest jump you can make on barbells, dumbbells, and machines and cables in Workout Settings. The keyboard's plus and minus buttons, Today's Target, Coach insights and the weekly review all use it.

### Improved: Badges
- Spin a badge with your finger: it has a solid metal edge, a shine that follows as you tilt your phone, and it settles on the nearest face.
- A badge's back is its own shape, with the date you earned it or the goal still to reach.
- Open a track in the Trophy Hall and watch your total climb past every badge you've earned to where you are now.
- Step through the rest of a badge's track without closing it.
- Turn a new badge over to its back right from the unlock screen.
- Turned side on, a badge shows a clean, rounded metal rim.

### Redesigned: The Coach tab
- Coach comes first, with your goal, schedule and rank at the top and one button to generate a workout.
- Your weekly review now lives on the Coach tab.
- Insights are tagged by type, and voting on them is one tap.

### Improved: The Coach remembers
- The Coach follows up on its own suggestions. A week or so later it checks the data and tells you whether the change happened, then the next step.
- Your Coach profile is saved to your account, so reinstalling the app or signing in on a new phone keeps your goal, schedule and injuries.
- Exercise swaps skip what loads your flagged injuries on every phone you sign in on.
- The Coach measures its own suggestions. When it asks for more back sets or a heavier squat, it checks your logged workouts afterwards and says whether you got there.
- The Coach learns which changes you tend to make and which you skip, and adjusts how it asks.
- Insights and your weekly review now read your Notes to Coach, so an injury, an event or a time limit you mention shapes the advice.

### Improved: Cardio and timed holds
- Cardio bouts check off like sets, and swipe to delete cleanly.
- Each cardio bout shows last session's time and distance. Tap it to copy it in, and prefilling previous sets fills cardio too.
- Timed holds get a target for today: stretch your shortest hold up to your longest, then add 5 seconds to all.
- Timed hold sets look and check off like lifting sets.

### Improved: Workouts saved offline
- When a workout saved offline uploads, Home shows it happening: "Uploading…", then the workout's name with a check mark.
- The upload banner names the workout and what it earned ("A new PR and a new badge."). Tap it to see the summary you missed while offline.
- Activities on Home show their full time (32m 47s) instead of rounding to the minute.

### Improved: Settings and help
- Notifications and GPS have their own screens in Settings.
- A new Help & FAQ screen answers common questions, supersets included, and gets you to support.

### Improved: Importing from Hevy and Strong
- A redesigned import screen, with a summary of what's coming in before you save.
- Your data exports moved here from Account Settings.

### Also New
- Edit your custom exercises: name, equipment, muscles, and how they're logged until you first log them. A rename carries to your past workouts.
- The PR Dashboard shows how many PRs you set per week on average.
- Minimizing a workout or run is smoother: the tab bar and mini bar slide up as the workout slides away, and screens no longer jump when the tab bar hides.
- Removing an exercise from a workout no longer asks first. Undo puts it back, superset included, and the Undo bar is a cleaner pill at the bottom.
- Sign up, log in and password reset label every field and show each error under its field. Other forms (workout and template names, routines, bodyweight and measurements) show their errors inline too, instead of a pop-up.
- The score screens, Weekly Summary and Greek Rank show the shape of the page while they load. Score screens open in one piece: the ring sweeps smoothly and the chart fills in after it.
- Each card has one filled button, so the main action stands out. Secondary Log and Start buttons get a soft tint.
- With no PRs pinned, Personal Records on your Profile is a small card beside Measurements.
- Switching from Plans to Coach no longer makes the page jump.
- Profile, Progress and Coach open with your data already in place, instead of flashing an empty page first.
- The rest timer grows in when it starts and shrinks into its bubble when you minimize it.
- Dragging to reorder exercises is smoother, with a small lift as you pick one up and a soft tap when you drop it. Cancel puts the old order back.
- Hold an exercise near the top or bottom of the list while dragging and the list scrolls with it, so long workouts, templates and AI plans reorder in one drag.
- Reorder in an exercise's menu replaces Move Up and Move Down. It opens Reorder with that exercise outlined and in view.
- A superset moves as one when you drag it to reorder, so dragging never splits it up.
- With VoiceOver, move exercises up or down from each row, and every icon button now says what it does.

### Bug Fixes
- A workout reminder set between 12 and 1 AM no longer fires at 9 AM.
- Creating a Distance & Time exercise from a template, a routine or an AI plan works again.
- Rank and score bars are visible in light mode, and pop-up sheets stand out in dark mode.
- Swiping back from Home no longer returns you to a finished workout's summary.
- Typing in a workout stays smooth on long workouts.
- Regenerating an AI template keeps the muscles it was built around.
- On Android, the back button in reorder mode keeps your new order instead of closing the workout.
- Days without a workout show in the Year and All Years grids in light mode.
- Saving a workout no longer closes the app when Apple Health turns the workout down; the workout still saves to Aretē.
- Editing a workout opens with your sets checked off, so Update saves them without asking.
- Restore Purchases tells you when there's nothing to restore, instead of appearing to do nothing.

## Server (2026-12-11)

Backend only; live for every app version.

### Bug Fixes
- AI workouts for the muscles you pick work those muscles directly, instead of lifts where they only help.
- AI workouts no longer come back short. The Coach picks exercises from the library, by name and equipment, so a lift it names is never dropped for lack of a match.

## Server (2026-12-01)

Backend only; the app side ships with the next app release.

### Improved: Coach
- An insight type with three or more not-helpful votes and no helpful one goes after the rest, so the cap on insights drops it first. Deload and rest are exempt, since they carry the overtraining warnings.
- The weekly review sees your recent insight votes and doesn't repeat a suggestion you marked not helpful.
- Insights and the weekly review take your smallest weight jumps (`weight_steps`) and suggest load changes in multiples of them. Jumps sent in the wrong unit are ignored.

### Improved: Email
- Password reset emails come from "Aretē", with the macron.

## Server (2026-11-18)

Backend only; the app side ships with the next app release.

### New: Supersets
- Workouts and templates can group exercises into supersets (`superset_group`, migrations `c7e2a4f19d3b` and `d3f8b1a6c2e4`). Groups are renumbered on save, need two or more exercises, and never include cardio.
- Saves from app builds without supersets keep the groups already stored instead of clearing them.
- AI-generated plans can pair exercises into supersets.
- Hevy imports keep their supersets, and the CSV export has a superset column.

### Improved: Cardio
- The previous-session data for a cardio exercise includes each bout's distance and pace, so the app can show and prefill the whole bout.

### Fixed: Custom exercises
- Creating and editing custom exercises is limited to 60 per hour, and names, equipment and muscle lists have length caps, so one request can't fill the database.
- Another user's custom exercise reads as not found, so exercise ids can't be probed.

## Server (2026-11-13)

Backend only; the app side ships with the next app release.

### New: The Coach remembers
- New tables `coach_profiles` and `insights`, and `insight_feedback.insight_id` (migrations `f2a4b8c5d0e7`, `a3b5c9d6e1f8`).
- `GET` / `PUT /api/me/coach-profile`. The insights, weekly review and alternatives routes fall back to the stored profile when a request leaves it out.
- Insights are stored per refresh and returned with an `id`; votes can name it. The insights prompt shows the Coach its suggestions from 5 to 21 days ago and accepts one `follow_up`.
- Insights carry a checkable `target`; `insights.target`, `outcome`, `checked_at` (migration `b4c6d0e7f2a9`). A target is judged once, on the week after it was written; judged targets 5 to 21 days old are shown to the Coach with the client's 90-day follow-through record.
- Insights and the weekly review take `notes`, falling back to the stored profile's.
- The privacy policy says insights are kept.
- Insights and weekly review parts with blank text are dropped.
- `/admin/coach` has a Follow-through card: targets reached by type and by week, the follow-up rate, and follow-ups' helpful rate beside other insights.

### New: Edit custom exercises
- `PUT /api/exercises/<id>` (owner only) changes a custom exercise's name, equipment, muscles and logging type; a rename carries to its logged rows.

### Fixed: Importing from Hevy and Strong
- Strong's own exercise names match the library: Reverse Fly, Triceps Extension, Triceps Pushdown (Cable - Straight Bar), Hip Abductor and Adductor, the Iso-Lateral machines, Seated Leg Press, Seated Row (Cable) and more. One import had filed about 380 logged exercises under new custom exercises instead.
- "Bench Press - Close Grip" matches Close Grip Bench Press and "Lat Pulldown (Single Arm)" matches Single Arm Lat Pulldown. Wide grip and underhand variants stay their own exercises.
- Imported workouts show their real length. They were stored in seconds and read as minutes, so a 65-minute session showed as 65 hours and counted toward the hours badges (migration `e1f3a7b4c9d6` converts the ones already imported).
- Exercise names in Cyrillic, Chinese and other scripts no longer all match one exercise.
- Estimated 1RM is left out of the import's PR count, and the preview's set count matches what's saved.
- Very large files are refused instead of tying up the server: up to 1,500 workouts and 40,000 rows.

### Fixed: Achievements
- The streak track counts from the streak you're on now; your best streak still earns badges.

### New: Average PRs per week
- The PR Dashboard's stats include `avg_prs_per_week`: every PR divided by the weeks from your first PR's week through this week, so quiet weeks count. The app shows it from its next release.

## 1.2.3 (2026-11-11)

### New: Achievements
- Earn badges for milestones, feats and a few hidden surprises. Find them all in the Trophy Hall, from Your Journey.
- Milestones climb step by step, like the plates you lift on each main lift. Tap any badge to turn it over and see when you earned it, then open that workout.
- When a workout earns a badge, it's revealed on your workout summary. Swipe through every badge it earned and share any of them as a card.
- Editing a workout that earns a badge shows it too.
- Pin up to 3 badges under your name on your profile.

### New: Import from Hevy or Strong
- Bring your history over from a Hevy or Strong CSV export, in Account Settings. You see what will come in before anything is saved.
- Exercises are matched to the library, weights follow your unit, and your PRs and badges are worked out from your whole history.
- Importing the same file again skips what's already there, and an import can be undone.

### Redesigned: Your Journey and rank frames
- Your Journey leads with how far you are from your next rank, and shows what builds your Greek Rank with a tip for where to gain the most.
- Every rank has its own frame for your profile photo, adding an ornament to the one before it. From Olympian up, a glint sweeps around the rim.
- Tap your photo to wear any frame you've unlocked.

### Improved: Workout history
- See your workout history on Profile as a list, a month, a year or all years.
- Swiping across the all-years view scrolls it instead of opening a year.

### Improved: Accessibility
- Animations follow Reduce Motion.
- Rank names, set markers and dark mode accents are easier to read.
- VoiceOver names every button on the workout screen, and small buttons there are easier to tap.

### Improved: Feel
- Switching tabs is instant.
- The minimized rest timer drags smoothly and snaps to the side of the screen.
- The progress chart stays on screen while a new range loads.

### Also New
- Export everything stored about your account from Account Settings.
- Seated Row (Machine) is in the exercise library.
- A new header image on the Premium screen.

### Bug Fixes
- Repeating the same lift or hold no longer logs a new PR every time.
- The rest timer notification arrives when your rest ends.
- A workout left open when you sign out is kept for you, and never shown to another account that signs in on the phone.
- The Strength Score screen no longer crashes before you have a score.

## Server (2026-11-10)

Backend only, no app release.

### Improved: Coach
- The Coach runs on Claude Haiku 5.5, up from Haiku 4.5. Insights repeat themselves less, so a refresh shows about 4 cards instead of 3.
- Insights and the weekly review come back in about 5 seconds, down from about 8.
- Run insights that quote a best time or distance are no longer thrown out by mistake.
- Each Coach call costs about a seventh of what it did.

## 1.2.2 (2026-10-29)

### Improved: Workout summary
- Your exercises now sit in one compact list, one line per exercise.
- Identical sets in a row are combined, so five straight sets read as "5× 8 × 185 lbs".
- Warm-up, drop and failure sets are each marked, and a failure or drop set is never folded into your working sets.

### Improved: Free accounts
- Free accounts can now keep 7 templates, up from 5.

### Bug Fixes
- Warm-up markers and other orange labels are easier to read in light mode.
- On the Strength Score, a long lift name no longer runs under its rank badge.

## 1.2.1 (2026-10-27)

### New: Rides are their own activity
- Rides get their own records: best times from 5K to 100 miles, the furthest you rode in 10 minutes up to 2 hours, Longest Ride and Most Elevation.
- Fast efforts on a ride now count. Before, a quick road ride could be thrown out as too fast for a run.
- Rides show speed everywhere a run shows pace: workout details, exercise history and charts, and the share card.
- While riding, your current speed and stats are shown large, Pause and Resume are bigger, and Stop is held down so a bump can't end your ride.
- Hide the map with the button in the corner of the stats, and your speed and stats fill the screen. Tap it again to bring the map back.
- Calories for rides account for speed and climbing, and runs and walks account for hills.

### New: Auto-Pause
- Stops at lights and crossings are left out of your moving time, so your pace, speed and calories reflect the time you were moving. It works with your phone locked.
- The workout still records your total time out, stops included.
- On by default. Turn it off with Auto-Pause in Settings.

### New: Max speed and Keep Screen On
- Each tracked activity records your max speed.
- Keep Screen On in Settings stops the screen locking while the map is open.

### Improved: Finishing a tracked activity
- Saving a run, ride, walk or hike opens its summary, with your route, climbing, best efforts and a celebration for any new records.
- Share the activity from the summary, or open its full details.

### Bug Fixes
- Standing still no longer adds distance, moving time or a top speed while GPS drifts.
- Current speed and pace respond faster and jump around less.
- Tapping a record on the PR dashboard opens the chart for the record you actually set.
- A new record is no longer listed twice when one activity has several parts.
- Standing still as your phone locks no longer counts as moving time if Aretē is closed before you save.
- Long rides no longer slow the app down while your phone is locked.
- The Stop button and its hold progress are easier to see with every accent color, and switches are easier to see in dark mode.
- Elevation shows in feet or metres to match your distance unit everywhere.

## 1.2.0 (2026-10-20)

### Redesigned: Progress and Coach tabs
- The tabs are now Home, Progress, Coach and Profile.
- Progress opens on an overview of your training, with the exercise library one tap away under Exercises.
- This week shows which days you trained, your progress toward your weekly goal and your distance goal, and a link to last week's summary.
- Your Strength and Endurance Scores sit side by side as equal rings, each with its rank and how far it moved this month.
- The chart leads with the number: tap Volume, Sets, Workouts or Distance, then any bar to see that week or month against the four before it.
- Coach holds your plans and the AI Coach. If you follow a routine, it opens on your next day: what's up next, where you are in the rotation, the first exercises with their sets and reps, and a Start button.
- Templates are laid out two to a row.

### New: The Coach's weekly read
- The Weekly Summary has a Coach's Read card: what went well, what lagged, and one change for next week.
- Everything it says is checked against your logged workouts.

### New: Tell the Coach what helps
- Each insight has a thumbs up and a thumbs down. A thumbs down asks why: already knew this, not for your goal, looks wrong, or too vague.
- The Coach uses your votes the next time it writes insights, and says so when they shaped what you see.

### New: Deeper training stats (Premium)
- The muscle volume card switches between zones, how often each muscle was trained, and where each one is trending.
- A fatigue check compares this week with last week up to the same day, and a balance bar shows your push, pull and legs split.
- Workout density shows how much you lift per minute of timed training.
- Each lift shows how fast its estimated 1RM is climbing, and the Coach flags a lift that has stopped moving.
- During a workout, each exercise suggests a target for today from your last session, and you can swap an exercise for one that works the same muscles.

### New: More ways to see your work
- Every workout shows the muscles it trained and how many sets each one got.
- Ranking up plays a celebration on your workout summary.
- Share a routine or a template as an image, with every exercise and its sets and reps.

### New: 128 more exercises
- Over 100 strength exercises and 22 cardio activities, each with a description. More of them count toward your Strength Score.
- Plank, Dead Hang, Side Plank, Wall Sit and other holds are logged by time.
- Filter exercises by Kettlebell and Other.

### New: Live workout on your lock screen (iPhone)
- While you train, your lock screen shows your workout: the timer, your current exercise, how many sets you've done, and your next set with its reps and weight.
- A progress bar fills as you check off sets.
- Resting shows a countdown, and the timers keep running while your phone is locked.
- Minimize a workout and it stays on your lock screen. Tap it to jump back in. It goes away when you save or discard.
- On iPhones with a Dynamic Island, the timer and your rest countdown show there too.
- Turn it off with Live Workout on Lock Screen in Settings. If Live Activities are off for Aretē in iOS settings, you get the live workout notification as before.

### New: Minimize a tracked activity
- Tap the down arrow on the map to minimize a run, ride, walk or hike. Tracking carries on, and a bar above the tabs shows your distance and time.
- Tap Open on the bar to go back to the map, or discard the activity from there.
- If Aretē is closed in the middle of an activity, it comes back as an unsaved activity on that bar, ready to review and save.
- Stopping an activity now asks first, since a stopped activity can't be picked back up. Use Pause for a break.

### New: Your activity on the lock screen (iPhone)
- A tracked run, ride, walk or hike shows on your lock screen: the time, your distance, your average pace (or speed on a ride) and your pace right now.
- It keeps updating while your phone is locked, and shows when you've paused.
- Tap it to go back to the map. It goes away when you save or discard.
- It follows the same Live Workout on Lock Screen setting as workouts.

### Improved: One workout or activity at a time
- While a workout is minimized, Home's button reads Resume Workout. Starting an activity tells you to finish the workout first, and starting a workout during an activity does the same.
- The minimized bar for a workout says Open instead of Resume, since your workout isn't paused.

### Improved: Tracked activities
- If Aretē closes during an activity, you can keep recording from where it stopped.
- A gap in the signal no longer draws a straight line across the map or adds distance.
- Elevation gain is realistic: GPS noise no longer adds hundreds of feet to a flat walk.
- Activities reach Apple Health and Health Connect as what they were (a ride, walk or hike, not a run) with their distance and start and end times.
- If the server refuses a save, you see why instead of an offer to save offline.

### Improved: Your workouts are never lost
- A save on a slow connection gives up after 15 seconds and keeps your workout to upload later.
- A workout is never saved twice, even if a save is retried or the app closes partway through.
- A workout the server refuses stays on Home with the reason, so you can retry or delete it.

### Improved: Easier to read in light mode
- Switches, text fields, PR gold, red warnings, the Aretē rank and the status bar are all readable in light mode.

### Improved: Faster
- Templates open faster, and the app does less work while an activity is being tracked.

### Bug Fixes
- Health sync on Android can now get permission from Health Connect, and workouts no longer reach it labelled as runs or walks.
- Durations read the same everywhere, like "45m" and "1h 5m".
- The splash screen can no longer stay on screen.
- A long exercise name is no longer squeezed by its Custom or Added tag.
- The sets and RPE in the AI preview and the template editor are no longer cut off.
- Opening a lift on its charts underlines the right tab.

## 1.1.9 (2026-10-07)

### New: Home screen widgets
- Add Aretē to your home screen with three widgets: Weekly Goal, Greek Rank and Up Next. Each comes in small and medium sizes.
- Weekly Goal shows how many workouts you've done toward your goal this week, and your distance if you've set a distance goal.
- Greek Rank shows your rank, your progress to the next one, and what's holding you back if you've earned a rank you haven't unlocked yet.
- Up Next shows the next day of your active routine with the muscles it works, and a Start button that opens the workout.
- On iPhone, Weekly Goal and Greek Rank also work on the lock screen.
- On Android, each widget can be resized, and it switches to the medium layout when it's wide enough.
- Tapping a widget opens the matching screen in the app. Widgets follow your accent color and light or dark mode.
- Widgets show what the app last saw, so open Aretē now and then to refresh them. If it's been a week, they say so.

### New: Sign in with Google
- Log in or sign up with Google on iPhone and Android.

### New: Free accounts see their own scores
- Strength Score and Endurance Score open for everyone. Without Premium you see your ring, tier and percentile, with the full breakdown shown blurred behind an Unlock button.
- Coach gives a free account one set of insights a week. The first insight is shown in full and the rest are locked until the next week.
- A PR on a lift with a Strength Score adds a "See where your Bench Press ranks" link to the workout summary.
- Templates and Routines show how many of your free slots you've used.

### Redesigned: Premium screen
- The Premium screen leads with the feature you tapped, and each feature says what it does for you.
- Annual shows how much you save and the price per month. Starting a free trial schedules a reminder two days before the first charge.
- Account Settings has a Premium section to upgrade, manage your subscription or see your renewal date.
- After you subscribe or restore a purchase, a welcome screen takes you straight to what you unlocked.
- If a purchase doesn't go through, the screen tells you why. If plans can't load, you get a Try Again button.
- Your Premium status stays current when a subscription renews, expires or is refunded, or when you sign in on another phone.

### New: Shorter onboarding
- The feature tour moved to the Welcome screen, before you sign up.
- Setup after sign-up is down to two screens: About You, then a five-question chat with the Coach.
- Onboarding is tracked per account. A second account on the same phone gets its own setup, and an account that already has workouts skips it.
- Sign-up checks your email and username as you go, and your keyboard's Return key moves between fields.

### New: Tap-to-copy and undo in workouts
- Tap the Prev value on a set to fill it from your last session.
- Swiping a set away shows an Undo bar that puts it back.
- Checking off a set gives a checkmark pop and a light haptic.
- Prev reads reps first, like "8 × 185".

### Improved: Exercise search
- Search finds exercises with the words in any order, so "incline db" and "press incline" both work.
- Gym shorthand works: DB, BB, KB, OHP, RDL and BW.
- Exercises already in your workout are tagged Added.

### Improved: Routines on Home and Coach
- A routine is a rotation. Up Next is the day after the last one you logged, so a missed day shifts your split instead of being skipped. Home and Coach now agree on which day is next.
- After 14 days without a routine day, Up Next restarts at day 1.
- Create Routine lets you set sets, reps and RPE for each exercise, and no longer saves an empty day or a day with a blank name.
- Routines, templates and AI-generated programs ask before you leave with unsaved changes.

### Improved: Personal Records
- Max Weight sorts by Heaviest, Recent or muscle.
- Lifts with a Strength Score show your percentile.
- Each lift lists every record's value, like "8 reps at 185 lbs, 6 reps at 205 lbs".
- Charts draw straight lines between records, with distances and times in the same unit as the headline.

### Improved: Exercise Detail
- Timed holds like planks have their own Overview and History, with your longest hold and each set's time.
- Cardio exercises get a Charts tab with distance and pace per session.
- Warm-up sets are marked W and numbered apart from working sets.
- Large cardio totals read in hours.

### Improved: GPS cardio
- While recording, your current pace shows beside your average.
- Rides show speed instead of pace.
- Elevation gain ignores GPS noise, so small bumps no longer count as climbs.
- Pace shows "--" for the first few meters instead of extreme numbers.

### Improved: Measurements
- Tap a measurement to see its chart.
- The bodyweight chart has a y-axis on whole, even steps.

### Improved: Settings
- Theme can be System, Light or Dark.
- Workout settings have their own screen, with your default rest timer, RPE, plate calculator and logging options.
- Switching weight units asks first and says values are rounded.
- Edit Profile saves with no height set, shows height in centimeters for kg users, and asks before you leave with unsaved changes. The birthday picker follows your theme and can be cleared.
- If you signed up with Apple or Google, Change Password becomes Set a Password, using a code sent to your email.

### Improved: Workout calendar and plate calculator
- The workout calendar reloads each time you open it, starts weeks on Monday and offers a retry when a day fails to load.
- The plate calculator remembers your plates separately for lbs and kg, adds the 25 kg plate, and loads the closest weight it can when your target can't be made exactly.

### Improved: Share cards
- Cards lead with a number you actually have, so a runner's week no longer opens with "0 Total Reps".
- Time-only cardio leads with its duration.
- Elevation shows in feet for miles users.
- Score cards say what the number means, like "Stronger than 62% of lifters".
- Share cards have no transparent corners, and a failed share tells you.

### Improved: Coach
- Coach insights show how old they are.
- If you flag several areas to avoid in your Coach profile, the AI coach now uses all of them, not just the first.
- A muscle short of its target reads "N to go" until Sunday, then "Below target".

### Improved: Android
- The app icon shows the whole logo.
- The empty "or sign up with" divider no longer shows on the log in and sign up screens.

### Bug Fixes
- Fixed kg accounts seeing pounds labeled kg for total volume on Coach, Weekly Summary, Profile, the workout summary and Personal Records.
- Fixed Most Improved Lift multiplying kg values by 2.2 on Weekly Summary and its share card.
- Fixed Weekly Summary training time counting about 0 minutes for cardio entered after the fact.
- Fixed Cardio Details showing "5.00 mi" for a 5 km run, and showing only the first bout of an interval session.
- Fixed a lifting session with a treadmill warm-up being treated as cardio on Cardio Details and when sharing.
- Fixed Perform Again resetting warm-up and drop sets to Normal.
- Fixed editing an old workout deleting the workout you had minimized.
- Fixed the PR banner celebrating records that weren't saved, like a single rep, and its exercise name being invisible in light mode.
- Fixed Check Off & Save saving blank sets as 0 × 0.
- Fixed a slow load wiping exercises you added while it was still loading.
- Fixed workout template chips ignoring the sets, reps and RPE you programmed.
- Fixed the live volume counting sets you hadn't checked off.
- Fixed Home's Cardio This Week card showing "Nothing logged since Monday" in a quiet week.
- Fixed Home restarting your routine at day 1 every Monday.
- Fixed the Weekly Goal ring looking empty at the start of a week.
- Fixed the cardio history on Home and Profile showing about 0 minutes for runs entered afterwards.
- Fixed Greek Rank percentiles reading "72th".
- Fixed Personal Records plotting distances and times in the wrong unit, a search with no match saying you have no PRs, and "This Week's PRs" covering the last 7 days.
- Fixed Edit Profile failing to save when height is empty.
- Fixed the progress photo viewer's close button, dates and notes being invisible in dark mode.
- Fixed the workout reminder still firing after you log out or switch accounts, and reminders saved as on while notifications are blocked.
- Fixed the plate calculator loading 45 kg plates after switching units.
- Fixed the rest timer draining battery and keeping the app from closing in the background.
- Fixed the Welcome and onboarding screens saying "Strive for Excellence" instead of "Pursue Excellence".

## 1.1.8 (2026-09-24)

### New: Best Efforts
- Activities you track with GPS now find your fastest 400m, 800m, 1K, mile, 5K and longer distances inside the activity, plus the farthest you went in 10, 20, 30 and 60 minutes. They show on the activity's details screen.
- Your personal records use these real times, and so does your Endurance Score for runs. A fast mile in the middle of a longer run now counts as a mile PR. Before, every distance was worked out from the whole run's average pace, which undercounted interval sessions.
- Time spent paused doesn't count toward a best effort.
- If you edit a tracked activity's distance or time by hand, its best efforts are removed, since they came from the GPS recording you corrected.
- Best efforts apply to activities tracked from this update on. Earlier ones don't have the timing data needed.

### New: Distance on the Coach tab
- The Progress chart has a Distance tab, in miles or kilometers to match your GPS distance setting.
- A new 3 month range sits between 30 days and 6 months, showing week by week.
- You can set a weekly distance goal from the Weekly Goal card. A line on the card fills as you go, and the goal shows as a line on the Distance chart. It doesn't affect your streaks.
- Type an exact goal, or use the +1 and +5 buttons.
- The chart only shows tabs for things you've logged, so a runner won't see empty Volume and Sets tabs. If you haven't logged anything yet, it asks you to start logging.

### Improved: Coach tab
- The chart's range menu now opens next to its button instead of near the top of the screen.
- Show All on your templates opens and closes smoothly.
- The muscle sets info explains that an exercise's secondary muscles count as half a set. One set of bench press counts as a full set for chest and half a set each for triceps and shoulders.

### Improved: Home
- Your profile photo sits beside your greeting, in the frame you've equipped on Greek Rank. Tap it to open your Profile.
- On the week calendar, days you trained are marked with a dot under the date.
- A minimized workout's bar at the bottom of the screen is a little taller.

### Improved: Weekly Summary
- When you pick a week, the calendar highlights every day you worked out and shades the week you're viewing. It works the same on iPhone and Android.

### New: Cardio This Week
- If you log cardio, Home shows your distance, time and number of activities since Monday. Distance follows your GPS distance setting, in miles or kilometers.
- Cardio logged as time without distance, like a bike or rower session, shows your total time instead.

### New: Apple Health and Health Connect
- Turn on Sync to Apple Health on iPhone, or Sync to Health Connect on Android, in Settings to save your workouts there.
- On iPhone, with sync on, a workout shows your average and max heart rate when an Apple Watch or another heart rate monitor recorded it to Apple Health.

### Improved: Greek Rank
- Your Greek Rank screen shows your own photo in your equipped frame.
- When your score has earned Titan or Aretē but you haven't reached the Strength or Endurance Score it needs, the screen says so and shows what unlocks it.
- Each top rank shows the percentile it needs and where you are now.
- If you don't have a Strength or Endurance Score yet, the screen explains what's missing, with a shortcut to add your age and gender or log your bodyweight.
- Your progress to the next rank now shows before you've earned your first point.
- Tap the info button for a new explanation of how Greek Rank works.
- Pull down to refresh. If your rank can't load, you'll see a message and a Try Again button instead of an empty screen.
- The Aretē frame now has a laurel wreath.

### Improved: Workouts
- Removing an exercise from a workout slides the exercises below it up smoothly, like removing a set.

### Improved: Measurements
- Measurements now show their unit: inches if you use lbs, centimeters if you use kg. Switching units converts your measurements along with your weights.
- Each measurement shows how much it has changed since your last entry and since your first.
- Tap any bodyweight or measurement entry to edit it, and pick a date to log an entry for an earlier day.
- Bodyweight shows your 7-day average on the Current card and as a line on the chart.
- Add a note when you upload a progress photo, and use Compare to see two photos side by side, with the days between them.
- The measurement form fits above the keyboard, and tapping outside a field or the arrow next to the title closes the keyboard.

### Improved: Profile
- If you log cardio, your Profile shows your total activities and distance, or total time for cardio logged without distance.

### Improved: Streak
- The streak sits at the top of Home, centered above your greeting, with a new flame that dims when your streak is at zero.
- The streak number shows straight away instead of counting up each time Home opens.

### Improved: Premium
- The Premium screen lists everything Premium includes, now with the Endurance Score, personalized training insights and muscle volume zones.
- If you're not on Premium, the Strength and Endurance Score links on the Greek Rank and Coach screens show a lock and open the Premium screen.

### Improved: Speed
- The Coach tab no longer reloads everything each time you open it.
- Greek Rank opens straight away instead of waiting on a spinner, and your Strength Score and Greek Rank load faster.

### Improved: Security
- Changing your password signs you out on your other devices and keeps you signed in on this one. Resetting a forgotten password signs out every device.
- Your sign-in is now kept in your phone's secure storage instead of regular app storage.

### Bug Fixes
- The keyboard no longer gets stuck open when logging bodyweight or measurements, and fields no longer hide behind it.
- Replacing an exercise during a workout no longer leaves the workout unresponsive until the app is restarted.
- Starting a workout from a template or routine now gives the same workout from Home, Coach, and the routine or template screen, with exercise demos and your programmed sets, reps and RPE every time.
- On Greek Rank, swiping through the rank circles now selects the one in the center, and your progress always describes the rank you hold rather than the one you tapped.
- The Use This Frame button is readable on every rank's color.
- After your first workout, going back from the Greek Rank introduction returns you to Home.
- Exercise charts no longer show a workout on the day before it happened in some time zones.
- Logging a workout the AI Coach generated no longer fails when a rep target is a single number.
- Workouts the AI Coach generates now only use the exercise library and your own custom exercises.
- On the Personal Records dashboard, the Time filter under Time Since Last PR now lists your runs and timed holds.
- Pinned progression charts on the Personal Records dashboard fit inside their card, however many PRs they show.
- Tapping a running or other cardio PR opens that activity's details, with its map, instead of the strength workout screen.
- The activity name at the top of an activity's details is readable over the map.

## 1.1.7 (2026-09-17)

### New: Endurance Score
- Runners now get an Endurance Score, the running counterpart to the Strength Score. Your best pace at each distance is ranked against pace standards for your gender, with the same tiers and rank colors as the Strength Score.
- Every run also scores the shorter distances inside it, so a 5K gives you a mile time too. Endurance distances (5K and up) count for 70 percent of the score and speed distances (400m to 1 mile) for 30 percent, and whichever tier you have no times for drops out.
- Each distance shows your finish time and the time the next rank asks for. From 5K up your pace shows too, in min/mi or min/km to match your GPS distance setting.
- The score tracks over time on its own chart, and it can be shared the same way as the Strength Score.
- Tap a distance to see where your time ranks, how much faster the next rank is, and the time every rank takes at that distance.
- Find it on the Coach tab's Progress view, under your Strength Score, or from the Greek Rank screen.

### Changed: Greek Rank
- Everyone now gets a Greek Rank, even without gender or bodyweight in their profile. Your rank is earned by training: Consistency counts for 40%, Dedication for 30% and Volume for 30%.
- The top two ranks also ask for ability. Titan needs a Strength or Endurance Score at the 50th percentile or higher, and Aretē needs the 80th. Until you reach it you stay one rank below, and the Greek Rank screen shows what unlocks the next one.
- If you were Titan or Aretē without the score for it, your rank now shows one step lower.
- The breakdown shows your Strength and Endurance scores with the higher one highlighted, and a lock or check for each top rank. Both score screens are one tap away from it.
- The Volume part of your Greek Rank now measures how much training you do, not how many workouts you log. It counts your working sets plus cardio time, where 3 minutes of cardio counts as one set. Warm-up sets don't count, and a single workout counts for at most 40.
- A short session now counts for less than a full one. If your sessions are typically full length, your rank will barely change.

### Improved: Swipe to Delete
- Swiping a set to delete it now shows a trash icon that grows as you reach the point where letting go will delete, and the delete button sits flush against the set.

### Improved: Readability
- Accent colors are easier to read in both light and dark mode, with deeper shades in light mode.
- Share cards stay bright when the app is in light mode.

### Improved: Messages
- Error messages now say what went wrong, such as "Couldn't Save Routine", instead of just "Error".
- Losing your connection shows a single message instead of an extra alert.
- Notifications, celebrations and confirmations are clearer and point to your next step.

### Improved: Workout Details
- The summary now shows total reps, and volume as an exact figure instead of a rounded shorthand. Volume and duration sit on their own row above exercises, sets and reps.

### Improved: Strength Score
- Tap a lift to see the weight every rank takes, with your current rank highlighted.
- A one-rep max you actually lifted is now labeled as your 1RM instead of an estimate.
- On the Coach tab, the Strength Score circle is labeled as your Strength Score and shows your rank above the number.
- Score charts on the Strength and Endurance Score screens fit the screen instead of scrolling sideways, however long your history.
- The score card at the top of both score screens opens and closes smoothly.

### Improved: AI Coach
- Insights name what actually improved, with before and after numbers, drawing on your recent PRs for lifts, rep records, holds and cardio.
- The Coach points out your most-trained lifts that haven't had a PR in three weeks.
- Insights are checked against your own data before they're shown, so the Coach doesn't cite numbers you never logged.
- Generated workouts, routines and insights follow Aretē's voice.

### Improved: Offline Saves
- A workout or GPS activity saved without a connection now shows a clearer message that stays up longer.
- Home shows a card while workouts are waiting to upload, explaining why they're not in your history yet, with a Try Now button.
- Editing a workout while offline shows a banner, since edits need a connection to save.

### Bug Fixes
- The Greek Rank screen now opens centered on your current rank every time.
- A minimized workout's timer no longer counts time twice, and a paused timer stays paused.
- This week's stats, streaks, the Dashboard calendar and the weekly summary now roll over at your midnight. In the Americas they had been moving to the new week on Sunday afternoon or evening.
- Your Greek Rank no longer dips at the start of each week before your first workout.
- Exercises in a saved routine or AI plan keep the order you arranged them in.
- A workout saved offline while earlier ones were uploading is no longer lost.
- If a weight unit change fails to save, the setting switches back instead of showing the wrong unit.
- Deleting a bodyweight entry, measurement or progress photo now tells you when it fails.
- The Strength and Endurance Score screens now show how long ago your score was updated correctly in every timezone, instead of always "just now" or hours off, and a late-evening point on the score chart no longer lands on the next day.
- AI Coach now refers to your actual Greek Rank. It had been working one out from your Strength Score, which could name the wrong rank.
- Changing your weight unit in Settings no longer clears the gender on your profile. That was quietly hiding your Strength Score until you re-saved your profile.
- Paces that round up to a full minute now read correctly. A 4:59.7 pace showed as "4:60" on run details, the GPS tracker, exercise stats and share cards.
- The age-adjusted badge no longer appears when the credit is too small to show, where it read "+0%".
- Tapping a day in the Dashboard calendar now shows the same workout cards as Recent Workouts, with PR counts, exercise and rep counts, and the muscles worked.
- Workout volume now converts to kilograms when that is your unit, instead of showing the pound figure with a kg label.

### Security & Privacy
- Deleting your account now also deletes your progress photos, and the final confirmation says what gets deleted.
- Your custom exercises can no longer be seen by other users.
- Google sign-in is verified more strictly, and a deleted account can no longer stay signed in.

### Changed
- The first Strength Score tier is now called Novice instead of Noobie.
- The Yellow accent has been removed. If you were using it, your accent is now Green.
- Estimated 1RM is no longer offered as a PR pin on your profile. A pin that used it now shows as an empty slot you can refill.

## 1.1.6 (2026-09-11)

### New: Swipe to Delete Sets
- Swipe a set all the way to the left and let go to delete it. A shorter swipe still reveals the Delete button, and the button grows as you pull so you can see when letting go will delete.
- Adding or removing a set now animates, with the rows below sliding into place instead of jumping.

### Improved: Templates & Routines
- A new template is only created when you tap Save Template, so backing out no longer leaves an empty template behind. Right after saving, a prompt offers to log it.
- Pick several exercises at once when adding to a template or a routine day.
- Saving a template or routine now shows a brief confirmation that disappears on its own, with no alert to dismiss.
- New routines start with Day 1 already added.
- Adding or removing days and exercises in a routine animates smoothly.
- A template's Save button now sits at the bottom, under Add Exercise.

### Improved: Active Routine Card
- The Dashboard's routine card now shows the day you're due to train next, with a Log button right there. It tracks which days you've already done this week, resets to day 1 each new week, and picks the earliest day you haven't finished if you train out of order.
- The card header shows how many days are in the routine, and expanding it marks the days you've already completed this week.
- On the Coach tab, tapping the routine card now opens the routine itself instead of expanding a list.

### Improved: Workout History & PRs
- Workout history rows on your profile now read as plain text instead of bubbles.
- PR lists on the workout details and summary screens use the same gold outline as the rest of the app, and expand and collapse smoothly.

### Improved: Set Type Picker
- The picker is now a compact grid instead of a tall list, so it takes up far less of the screen.

### Bug Fixes
- Fixed workouts failing to save with an "internal server error" when a set's rep count contained a decimal point. The workout is no longer lost, and the reps field now only accepts whole numbers.
- Fixed expandable lists collapsing in a jerky way, where the contents lingered over a card that had already shrunk.

## 1.1.5 (2026-09-03)

### New: Endurance Score
- Running now counts toward your Greek Rank. Your best times on running exercises are scored against pace standards for each distance, and the rank's performance slot takes whichever is stronger — lifting or running — so a cardio-focused athlete has a real path to Aretē.
- Runners who haven't logged a weigh-in still get an Endurance Score and a Greek Rank; only the strength percentile waits on bodyweight.

### New: Set Type Picker
- Tapping a set's type badge now opens a labeled picker — Normal, Warm-up, Drop set, Failure — instead of silently cycling through the options.

### Redesigned: Coach Tab
- New hero header: your coach profile (goal, setup, injuries) shown at a glance, with the whole card tapping through to edit it.
- Your rank is now a pill that jumps straight to the Strength Score screen.

### Redesigned: PR Banner & Share Cards
- The "New PR!" banner has a cleaner gold-outline look, and the workout, PR, and score share cards now share a consistent frame.

### Improved
- Bodyweight-exercise volume now scales by movement — push-ups, sit-ups, pull-ups and the like each count a realistic fraction of your bodyweight toward volume instead of a flat figure.
- The "Home Barbell" equipment option in your coach profile is now labeled "Home Gym".

### Bug Fixes
- Fixed the exercise 3-dot menu sticking open and blocking taps on the rest of the card.
- The live-workout notification no longer clears a workout you'd pre-filled but not yet started.
- Fixed the muscle breakdown not showing when opening an exercise's history from the Workout Log.

## 1.1.4 (2026-08-28)

### New: Drag-to-Reorder Exercises
- Reorder exercises in a workout by dragging them into place — open Reorder Mode from the Exercises section header instead of tapping Move Up/Down repeatedly.

### New: Workout Summary Highlights
- Beat your all-time workout volume or rep total? The summary screen calls it out at the top instead of the generic "Great workout!"
- See a progress bar toward your next Greek Rank right on the workout summary.

### Improved: Strength Score
- Uses your actual logged one-rep max when you have one, instead of always defaulting to the formula-estimated value — a real, achieved single now takes priority over an estimate that can overshoot it.
- Tier colors and icons are now distinct from Greek Rank, so it's clear at a glance which ranking system a badge belongs to.
- Rank-up celebrations now match the color of the rank you just reached.
- Muscle group scores use the same weighting as your overall score.
- New "lbs to next rank" stat shows exactly how close you are to ranking up.
- Score history now backfills from your past PRs, so your progress chart isn't empty on day one.

### Redesigned: Dashboard & Active Routine
- The Active Routine card now looks the same on the Dashboard and Training tab, and expands with a smooth animation.
- Cleaner greeting header — a long name now moves to its own line instead of splitting awkwardly across two.

### Bug Fixes
- Fixed a crash during long GPS-tracked activities.
- Fixed the bottom tab bar flashing when opening GPS Track Activity.
- Fixed a duplicate workout being created when minimizing in the Training tab, then resuming and saving from the Dashboard.
- Warm-up sets now count toward Personal Records, matching the "New PR!" banner that already fired for them.
- Fixed the monthly streak showing 0 even when past months already met your goal.
- Fixed a chart value label wrapping onto two lines when tapping a bar on the Progress tab's 6-month/1-year view.
- Added a confirmation before deleting an exercise from a workout.
- Fixed the PR Progression date format and a truncated "Workout" column header.

## 1.1.3 (2026-08-24)

### New: PR Dashboard
- A dedicated Personal Records dashboard — tap the gold Personal Records box on your Profile to open it.
- See your recent PRs from the past week, a streak counter, PRs this month, and how much weight/reps you've added this week at a glance.
- "Time Since Last PR" surfaces exercises you haven't set a record in for a while, broken out by Weight, Reps, Time, and Distance.
- Pin your favorite lifts to see a live progress chart right on the dashboard — pin as many PR types per exercise as you like (e.g. both Max Weight and Rep Record for the same lift).
- Tap any PR to see its full history — a chart and table of every time you've beaten it, with a picker to switch between weights and metrics.
- Filter everything by Weight, Reps, Time, or Distance.
- Share any PR as an image.

### New: Prefill Previous Sets toggle
- New workout setting — when you add an exercise, it can pre-fill the sets with your reps/weight from last time. Toggle it off if you'd rather start blank.

### Improved: AI Coach
- Add notes for the AI Coach to consider when generating a routine or template.
- Insights now factor in your experience level and goals.

### Improved: Strength Score
- Cardio-only users (no tracked strength lifts yet) now get a valid Strength Score based on consistency and volume, instead of an error.

### Bug Fixes
- Fixed "New PR!" banners re-appearing for the same exercise when it's logged in more than one block of a workout (supersets).
- Fixed the map failing to load on Android during GPS cardio tracking.

## 1.1.2 (2026-08-05)

### New: Share Your Strength Score
- Share your current Strength Score and rank as an image, right from the Strength Score screen.
- Ranking up now comes with its own shareable "Rank Up!" card.

### Improved: Performance
- Workout logging feels smoother — typing in a set no longer redraws every other exercise in the workout.
- Dashboard, Exercises, and related screens load faster by showing your cached data instantly while refreshing in the background.

### Bug Fixes
- Fixed workout volume being undercounted for bodyweight and weighted-bodyweight exercises (Pull-ups, Dips, etc.) — past workouts have been recalculated.
- Fixed a potential error when scheduling rest-timer or workout reminders with notifications disabled.

## 1.1.1 (2026-07-31)

### Redesigned: Exercise Details
- The inline Strength Score card is now colored by your rank and shows your percentile in a circle — tap it to see the same lift breakdown as the Strength Score screen, without leaving the page.
- Swipe left/right between Overview, Charts, and History instead of only tapping the tabs.
- Muscle Breakdown diagram is bigger and moved above the Primary/Secondary labels, with primary and secondary muscles shown in different shades and matching color swatches next to each label.
- Stats are now split into Lifetime Stats (Workouts, Total Sets, Total Reps) and Personal Records, instead of one mixed grid.
- 161 exercises — Bench Press, Squat, Deadlift, Pull Up, and more — now have real, hand-written "How to perform" instructions instead of generic muscle-group text.
- Added Chin Up to the exercise library.

### Improved: Progress Tab
- Progress is now the tab you land on when opening the Training tab.
- The "working sets" info icon now opens a full explanation of MEV/MAV/MRV volume zones with a per-muscle-group reference table, instead of a plain alert.
- Fixed weekly set counts sometimes displaying with the decimal (".5") wrapped onto its own line.

### New: Onboarding
- Added a Welcome screen at the start of the tutorial with the Aretē logo, pronunciation guide, and tagline, plus Start Tutorial / Skip options.
- New units and personal info steps during onboarding (height/weight units, optional age/gender/bodyweight).

### Bug Fixes
- Fixed Privacy Policy and Terms of Service pages returning a 404.
- Default distance unit is now miles app-wide, with a full audit of distance-unit handling across GPS runs, calorie estimates, and history.
- Fixed cardio calorie estimates using the wrong distance unit.
- Fixed personal records sometimes showing duplicated entries.
- Fixed "Running" not appearing when searching the exercise list.
- Fixed cardio personal record taps leading to a 404.
- Fixed a mismatch between live and saved GPS pace on runs.
- Added a "View History" option to the 3-dot menu on run workout details.
- Fixed Weekly Summary showing cardio personal records in the wrong distance unit.
- Settings now shows the correct app version instead of a stale hardcoded one.

## 1.1.0 (2026-07-27)

### New: Weekly Summary
- A new recap screen for your most recently completed week — workouts, volume, reps, training time, muscle balance (with a pie chart), and personal records, with a "Past Weeks" calendar to browse earlier weeks.
- Shows your weekly streak, progress toward your weekly workout goal, a 4-week rolling average, most-trained muscle group, average RPE, and estimated calories burned.
- Most Improved Lift and Most Improved Cardio callouts — only surfaces a lift/activity when you've hit a genuine new all-time best that week, not just a better-than-average week.
- Share your week — a shareable recap card for social/messages, including your most-improved lift.
- Tap any Personal Record to jump straight to that exercise's full stats and history.

### Redesigned: Strength Score
- Smoothed age-adjustment curve and new entrance animations.
- The score card is now collapsible — opens showing just your score and rank, tap to reveal your strongest/weakest relative lifts, age adjustment, and bodyweight freshness.
- New "More Lifts" page showing exactly which supplemental lifts are tracked vs. not yet logged, grouped by compound/isolation, with your logged 1-rep max shown where available.
- "Score Over Time" now has a 1M/3M/6M/All date range picker and always includes today's score.

### Bug Fixes
- Fixed swipe-to-delete sometimes leaving the wrong set row open.
- Fixed a sign-out bug and a bug when swiping to discard a workout.
- Exercise GIFs now display correctly in the app; added search to the GIF picker and fixed logo casing.

## 1.0.2

- (see git history prior to this file's creation)

## 1.0.1

- (see git history prior to this file's creation)
