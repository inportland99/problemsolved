# WARP.md

This file provides guidance to WARP (warp.dev) when working with code in this repository.

## Project Overview

This is a personal website for Dr. Raj Shah, a math educator focused on making math irresistible. The site is built with **11ty (Eleventy)** static site generator and styled with **Tailwind CSS v4** and **DaisyUI** components.

## Common Commands

### Development
```bash
npm start              # Start dev server with hot reload (runs both Eleventy and Tailwind in parallel)
npm run dev            # Same as npm start
npm run dev:eleventy   # Run only Eleventy server with --serve flag
npm run dev:css        # Run only Tailwind CSS in watch mode
```

### Build
```bash
npm run build          # Build for production (runs both CSS and Eleventy builds)
npm run build:eleventy # Build only the static site
npm run build:css      # Build and minify CSS only
```

### Testing
`npm test` runs focused teacher-portal gallery tests using Node's built-in test runner.
`python3 tests/lesson-gallery-schema-test.py` checks the gallery SQL and storage RLS in an isolated temporary PostgreSQL cluster (requires `initdb`, `pg_ctl`, and `psql`).
After `npm run build`, `python3 tests/lesson-gallery-browser-test.py` exercises editor/carousel interactions in headless Google Chrome on macOS, with stubbed storage and a temporary browser profile.
There is no broader application test suite.

## Architecture

### Technology Stack
- **Static Site Generator**: 11ty (Eleventy) v3.1.2
- **Templating**: Nunjucks (.njk files)
- **Styling**: Tailwind CSS v4 with DaisyUI v5.3.10
- **Build System**: npm-run-all for parallel dev tasks
- **Deployment**: GitHub Actions to GitHub Pages

### Directory Structure

```
src/
├── _data/               # JSON data files used across templates
│   ├── site.json        # Site-wide metadata (name, description, URLs)
│   ├── math_treats.json # Video library data (YouTube/Vimeo embeds)
│   ├── services.json    # Service offerings displayed on homepage
│   ├── philosophy.json  # Philosophy pillars for homepage
│   ├── testimonials.json
│   ├── talks.json
│   └── media.json
├── _includes/
│   ├── base.njk         # Main layout template with header/footer
│   └── components/
│       └── Modal.js     # Reusable modal component (uses common-tags)
├── styles/
│   └── input.css        # Tailwind entry point with custom theme
├── images/              # Static images
├── assets/
│   ├── css/             # Page-specific CSS (24game, kenken)
│   └── js/              # Interactive JavaScript (games, puzzles)
├── *.njk                # Page templates (index, about, speaking, etc.)
└── CNAME                # Custom domain configuration

_site/                   # Build output directory (git-ignored)
```

### Key Components

#### 11ty Configuration (.eleventy.js)
- **Custom Shortcodes**:
  - `{% video platform videoId title %}` - Embed YouTube/Vimeo videos
  - `{% podcast episodeUrl title %}` - Embed Apple Podcasts episodes
  - `{% Modal id title body %}` - Bootstrap-style modal dialogs
- **Passthrough Copy**: Styles, images, assets, CNAME
- **Input/Output**: `src/` → `_site/`

#### Styling System
- **Tailwind CSS v4** with `@import "tailwindcss"` syntax
- **Custom Theme**:
  - Primary color: `#5741AC` (purple)
  - Secondary color: `#00A2FF` (blue)
  - Font: Montserrat (Google Fonts)
- **DaisyUI** for component styling with custom theme
- Custom utility: `.btn` automatically gets `rounded-full`

#### Data-Driven Content
All page content uses JSON files in `src/_data/` to separate content from presentation. This allows non-developers to update content without touching templates.

#### Interactive Features
- **KenKen Puzzle Game** (`kenken.njk`, `assets/js/kenken.js`): Daily seeded 5×5 logic puzzle with timer, undo/redo, pencil mode, and local storage persistence
- **24 Game** (`assets/js/24game.js`): Math game implementation
- Custom Modal system for help dialogs and game states

### Deployment

GitHub Actions workflow (`.github/workflows/build_and_deploy.yml`) automatically:
1. Installs dependencies with `npm ci`
2. Runs `npm run build`
3. Deploys `_site/` to GitHub Pages (gh-pages branch)

Triggered on every push to `main` branch.

### Content Management

When adding new pages:
1. Create `.njk` file in `src/` with frontmatter setting `layout: base.njk`
2. Add navigation links in `src/_includes/base.njk` header
3. For data-heavy pages, create corresponding JSON file in `src/_data/`

### Custom Shortcodes Usage

**Video embed**:
```nunjucks
{% video "youtube" "VIDEO_ID" "Optional Title" %}
```

**Podcast embed**:
```nunjucks
{% podcast "https://podcasts.apple.com/us/podcast/.../id123?i=456" "Episode Title" %}
```

**Modal dialog**:
```nunjucks
{% Modal 
  id="modalId",
  title="Modal Title", 
  body="<p>HTML content</p>" 
%}
```

## Rush Hour Daily Puzzle Game

The Rush Hour game lives at `src/games/rush-hour.njk`, `src/assets/js/rush-hour.js`, and `src/assets/css/rush-hour.css`.

### Puzzle Library

Puzzles are defined in the `PUZZLES` array near the top of `rush-hour.js`. Each puzzle is an array of vehicle objects:

```javascript
[
  { id: 'T', row: 2, col: 0, length: 2, dir: 'H', isTarget: true  },
  { id: 'A', row: 1, col: 2, length: 2, dir: 'V', isTarget: false },
  // ...
]
```

### Vehicle Object Fields

| Field | Type | Description |
|---|---|---|
| `id` | string | Unique identifier within the puzzle (e.g. `'A'`, `'B'`). Also drives color assignment. |
| `row` | int 0–5 | Top-most row the vehicle occupies (0 = top). |
| `col` | int 0–5 | Left-most column the vehicle occupies (0 = left). |
| `length` | 2 or 3 | Number of cells the vehicle spans. |
| `dir` | `'H'` or `'V'` | Horizontal (slides left/right) or Vertical (slides up/down). |
| `isTarget` | bool | `true` for exactly one vehicle per puzzle — the red car that must exit. |

### Board Conventions

- Grid is **6×6**, cells addressed `(row, col)` starting at `(0,0)` top-left.
- The **exit** is on the **right wall of row 2** (0-indexed, third row from top).
- The **target car** (`isTarget: true`) must be `dir: 'H'` and placed on row 2.
- **Win condition**: target car's right edge reaches column 5 (`col + length - 1 >= 5`).
- Horizontal vehicles occupy `(row, col)` through `(row, col + length - 1)`.
- Vertical vehicles occupy `(row, col)` through `(row + length - 1, col)`.

### Puzzle Validity Rules

1. **No overlapping cells** — every cell may be occupied by at most one vehicle.
2. **In bounds** — all vehicle cells must be within rows 0–5, cols 0–5.
3. **Exactly one target car** — `isTarget: true` on exactly one vehicle per puzzle.
4. **Target on exit row** — target car must be `row: 2, dir: 'H'`.
5. **Solvable** — there must exist a sequence of legal moves that brings the target car to `col >= 4`. The engine has no built-in solver, so puzzles must be verified externally before adding.

### Adding Puzzles

Append new puzzles to the `PUZZLES` array in `rush-hour.js`. The daily puzzle rotates via `puzzleNumber % PUZZLES.length`, so adding more puzzles automatically extends the cycle.

### Testing / Previewing Puzzles

Append `?puzzle=N` (0-indexed) to the URL to force a specific puzzle, bypassing the daily rotation and localStorage state:

- `/games/rush-hour/?puzzle=0` — first puzzle
- `/games/rush-hour/?puzzle=1` — second puzzle
- etc.

This does **not** affect the real daily saved state.

## Unlisted Joy Fund gift (/shefali)

- `src/shefali.njk` is a standalone static gift page, deliberately **unlisted, not private**, per the owner's instruction. Anyone with the URL can view its content, fund balance, and photos. It has no authentication, passcode, Supabase dependency, or account setup.
- Keep the page out of public navigation, collections, and sitemaps. It sets `noindex, nofollow, noarchive, noimageindex`; these request non-indexing but are not access controls. Do not add a robots.txt disallow that would prevent crawlers from seeing the noindex directive.
- Edit `src/_data/joy_fund.json` to change the invitation, recipient, signature, or fund values. `original_cents` and `remaining_cents` are integer cents; the remaining amount must be between zero and the original amount. `src/_data/joyGift.js` validates and formats the data during every build.
- **Updating the balance requires rebuilding and redeploying the site.** There is no expense/experience logging UI or live database balance in this first version.
- `src/images/joy-gift/hero.jpg` remains the hero photo. The reflection section uses four optimized, orientation-normalized `joy-*.webp` photos in a two-by-two Polaroid collage; uploaded `IMG_*.jpeg` originals are left untouched. The old `memory-one.jpg` and `memory-two.jpg` are no longer referenced by the page. Original local backups remain in the ignored `private-assets/shefali/` directory, which is not a runtime data source.
- `src/assets/css/joy-gift.css` implements the expressive lilac/coral/yellow design. `src/assets/js/joy-gift/` contains the integer-cent model, optional animation bootstrap, and count-up. The balance and all content are visible without JavaScript; scroll re-entry animates from zero each time, and reduced motion shows the final value immediately.
- Validate with `npm test`, `npm run build`, and `python3 tests/joy-gift-browser-test.py` (macOS Chrome and Node 22+). Browser checks cover direct/no-JavaScript access, real repeat-scroll animation, reduced motion, images, and narrow/tablet/desktop layouts. Optional `--screenshots /absolute/output/directory` captures full-page previews.
- The original gift authentication migration and provisioning helper were removed before deployment; no live Supabase changes are required. Other site tools' authentication must remain untouched.

## Teacher Portal (/teacherportal)

A private, authenticated teacher portal at `/teacherportal/` for managing math lessons and classroom observations. Pages live in `src/teacherportal/` and all use the `minimal.njk` layout (bare HTML shell, no site header/footer).

### Pages
- `index.njk` (`/teacherportal/`) — dashboard with links to Lessons, Observations, and (admin-only) Teachers
- `login.njk` (`/teacherportal/login/`) — email/password login form, with a "Forgot password?" link that triggers `resetPasswordForEmail`
- `reset-password.njk` (`/teacherportal/reset-password/`) — lets a user set a password after a password-recovery link (or legacy invite link)
- `lesson-index.njk` / `lesson-edit.njk` / `lesson-show.njk` — browse, create, edit, view, delete math lessons, with ordered lesson images and student-work galleries grouped by implementation
- `observation-index.njk` / `observation-edit.njk` / `observation-show.njk` — create, edit, list, and view classroom lesson observations (scored 0–5 across Planning/Launch/Problem Solving/Closing)
- `teacher-index.njk` / `teacher-edit.njk` — admin-only teacher account management (list/edit/remove; add with temporary password)

### Authentication
- Backed by **Supabase Auth** (email/password) on the **math-lessons** project (`ffwljxasdsgtzbwwvxyi`). Public sign-up is disabled; teachers are provisioned by an admin (see Teacher account management below). Auth UI is client-side; privileged account create/remove goes through the `teacherportal-admin` Edge Function.
- `src/assets/js/lessons-supabase-client.js` creates the Supabase client (project URL + publishable anon key hardcoded in the file) and exposes `getCurrentUser`, `signIn`, `signOut`, `resetPasswordForEmail`.
- `src/assets/js/teacher-portal-auth-guard.js` provides the guard used by every protected page:
  - `requireAuth()` — calls `getCurrentUser()`; if no session, redirects to `/teacherportal/login/` and throws to halt page script execution.
  - `logout()` — signs out via Supabase then redirects to `/teacherportal/login/`.
  - `isAdmin()` — **async**; calls the `is_admin()` Postgres RPC function, which checks `teachers.role = 'admin'` for the current user. This is DB-backed (not a hardcoded email), so it must be `await`-ed at every call site.
  - `renderUserBadge(elementId)` — loads `getCurrentTeacher()` and shows `Name · Role` in the navbar.
- Each protected page's `<script type="module">` block calls `await requireAuth()` (or manually checks `getCurrentUser()` on `index.njk`) before rendering content, and wires the `#logout-btn` to `logout()`.
- `login.njk` redirects already-authenticated users straight to `/teacherportal/` and calls `signIn(email, password)` on submit.
- This is **client-side route protection only** (content briefly exists in the DOM/JS bundle); real data security relies on Supabase Row Level Security policies, not on anything in this repo.

### Authorization Model (Districts, Roles, Ownership)
- `teachers.role` is one of `teacher`, `district_admin` (reserved for future use), or `admin`. `teachers.district_id` (nullable) ties a teacher to one row in the `districts` table (currently just `'Reynoldsburg'`).
- **Lessons** (`math_lessons.district_id`, nullable): `NULL` means visible to every teacher; a set value scopes visibility to that district plus admin. Teachers can only publish/edit lessons in their own district; only admin can set/move a lesson to "All Districts". `math_lessons.created_by` records the authenticated author (distinct from the free-text `author` display name) so that only the author or admin can delete a lesson.
- **Observations** (`observations.observed_teacher_id`, FK to `teachers.id`): identifies who was observed, distinct from `created_by` (who wrote it). Visibility is restricted to the observed teacher and admin only. Only admin can delete an observation.
- All of this is enforced in Postgres RLS policies using security-definer helper functions (`is_admin()`, `current_teacher_district()`, `is_district_admin()`), not just in the UI — see `supabase-teacherportal-districts-rls-upgrade.sql`.

### Teacher account management (manual create, no invite email)
Teachers are **not** onboarded via invite email. An admin sets credentials directly and shares them out of band.

**Add teacher** (`/teacherportal/teacher-edit/`):
1. Admin enters name, email, temporary password (confirmed), district, and role.
2. Browser calls `supabase.functions.invoke('teacherportal-admin', { body: { action: 'create', email, password } })`.
3. Edge Function (admin-only) uses the service role to run `auth.admin.createUser({ email, password, email_confirm: true })` — **no email is sent**; the account is confirmed and can log in immediately.
4. On success, the page inserts the `teachers` row via `createTeacherRow({ authId, name, email, districtId, role })`.
5. Share the email + temporary password with the teacher; they use `/teacherportal/login/`.

**Edit teacher**: name, district, and role only. Login email is not editable in the UI; password fields are hidden in edit mode.

**Remove teacher** (`teacher-index.njk`):
1. Delete the `teachers` row first (`deleteTeacherRow`) — `auth_id` has no ON DELETE cascade, so the auth user cannot be removed while the row still references it.
2. Then call `teacherportal-admin` with `{ action: 'remove', authId }` to revoke the login. Admins cannot remove their own account.

There is **no Resend Invite** control in the UI. Password recovery for existing users still goes through login → "Forgot password?" → `reset-password.njk`.

**`teacherportal-admin` Edge Function** (`supabase/functions/teacherportal-admin/index.ts`):
- Verifies the caller's JWT, then `rpc('is_admin')`; non-admins get 403.
- Actions:
  - `create` — `{ email, password }` → confirmed auth user, returns `{ success, authId }` (primary path; no email).
  - `remove` — `{ authId }` → `auth.admin.deleteUser`.
  - `invite` / `resend` — legacy; still implemented (Resend + `generateLink`) but **unused by the UI**.

**Deploying the Edge Function** (static site deploy does **not** ship this):
```bash
# CLI may be linked to a different project (e.g. personal); always target math-lessons:
supabase functions deploy teacherportal-admin --project-ref ffwljxasdsgtzbwwvxyi
```
Redeploy whenever `supabase/functions/teacherportal-admin/index.ts` changes. The site UI ships via the normal GitHub Actions → GitHub Pages path on push to `main`.

### Observation Math Content (single taxonomy tag + optional lesson link)
Observations carry **at most one** Math Content tag and may optionally point at a portal lesson:
- Columns (see `supabase-teacherportal-observation-taxonomy-upgrade.sql`): `observations.taxonomy_id` (FK → `taxonomy`, ON DELETE SET NULL) and `observations.math_lesson_id` (FK → `math_lessons`, ON DELETE SET NULL).
- **`taxonomy_id` is the source of truth** for filters/display. Linking a lesson does **not** re-resolve tags live later — when the observer picks a portal lesson, the UI copies that lesson's **primary** Math Content (else first tag) into the observation's picker once; the observer can override.
- Free-text `lesson` title stays for “what we called it in class.” The old free-text `grade_course` dropdown was removed from the form; new saves denormalize `grade_course` from the selected taxonomy grade name for backward-compatible cards/exports. Historical rows may still only have `grade_course`.
- UI: `observation-edit.njk` uses optional portal-lesson select (`getAllLessons`) + `renderTaxonomyPicker(..., { singleSelect: true })`. Show/index prefer `mathContentLabel` from the joined taxonomy row and link to `lesson-show` when `math_lesson_id` is set.

### Data Layer
- `src/assets/js/lessons-db.js` — CRUD for the `math_lessons` table plus `uploadLessonImage()` to the `lesson-images` Supabase Storage bucket. `createLesson()` stamps `created_by` with the current user's id. Also persists `questions` (jsonb array of `{ type, text }`, type is `extension`/`probing`/`connecting`). `getAllLessons`/`getLessonById` nested-select each lesson's `lesson_math_topics` rows and flatten them into `lesson.mathContent` (see Math Content Taxonomy below); `createLesson`/`updateLesson` accept an optional `mathContentSelection` and persist it via `setLessonMathTopics()`.
- `src/assets/js/observations-db.js` — CRUD for `observations`; persists `created_by`, `observed_teacher_id`, optional `math_lesson_id` / `taxonomy_id`. Reads nest taxonomy + lesson and expose `mathContent` / `mathContentLabel` / `linkedLessonTitle` via `withObservationTaxonomy()`.
- `src/assets/js/teachers-db.js` — `getTeacherRoster()` (observation form picker), `getCurrentTeacher()`, plus admin CRUD helpers `getAllTeachers` / `createTeacherRow` / `updateTeacherRow` / `deleteTeacherRow`.
- `supabase/functions/teacherportal-admin/index.ts` — see Teacher account management above.
- `src/assets/js/districts-db.js` — `getAllDistricts()`, used by the lesson form's District control.

### Math Content Taxonomy (Grade/Course, Domain, Math Topic)
A lesson's Math Content is a many-to-many relationship to specific, valid (Grade/Course, Domain, Math Topic) combinations — not three independent tag sets — with at most one combination per lesson marked primary.
- Tables (see `supabase-teacherportal-math-taxonomy-v2-upgrade.sql`): `grades_courses`, `domains`, and `math_topics` are reference tables; `taxonomy` holds the ~192 valid (grade_course_id, domain_id, math_topic_id) combinations (a topic name like "Volume" can appear twice under different domains, so uniqueness is per-combination, not per-topic-name); `lesson_math_topics` is the lesson↔taxonomy junction (`is_primary` boolean, with a partial unique index enforcing at most one primary row per lesson). RLS on `lesson_math_topics` mirrors `math_lessons`' district-scoped policies.
- Seed data (`supabase-teacherportal-math-taxonomy-seed.sql`) is generated by `tools/generate-math-taxonomy-seed.py` from `tools/taxonomy-sources/math_taxonomy.json` (a one-time generation input, alongside the source `.xlsx` spreadsheets — not runtime template data). Re-run the generator and the resulting SQL file if the taxonomy changes.
- `src/assets/js/taxonomy-db.js` — `getTaxonomy()` fetches all ~192 active taxonomy rows joined to their names in one query (cheap enough to fetch once per page and filter/group client-side); `flattenLessonMathTopics()` normalizes a lesson's nested `lesson_math_topics` select result; `setLessonMathTopics(lessonId, { taxonomyIds, primaryTaxonomyId })` replaces a lesson's tags via delete-then-reinsert.
- `src/assets/js/math-taxonomy-picker.js` — `renderTaxonomyPicker(container, taxonomy, initialSelection, options?)`, used on `lesson-edit.njk` (multi-select) and `observation-edit.njk` (`{ singleSelect: true }`). Renders Grade/Course and Domain filter chips (filter-only), a Grade/Domain-grouped Math Topic checklist, topic search, and a removable selected list. Multi-select exposes ★/☆ primary; single-select uses radios, hides stars, and caps selection at one. Returns `{ getSelection, setSelection }`. `lesson-index.njk` and `lesson-show.njk` also call `getTaxonomy()`/read `lesson.mathContent` directly for filtering and display, without using the picker UI.
- `src/_data/grades.json` — legacy grade/course list (KG through Calculus). No longer used by the observation form (taxonomy supplies Grade/Course); kept only if other pages still reference it.

### Lesson Images and Student Work
- Apply `supabase-teacherportal-image-galleries-upgrade.sql` to the **math-lessons** project (`ffwljxasdsgtzbwwvxyi`) **before deploying the gallery UI**. The upgrade requires the existing districts/RLS upgrade and `lesson-images` bucket. It adds/backfills gallery JSONB columns and creates the private bucket/policies; it is safe to rerun. No Edge Function change is required.
- `math_lessons.lesson_images`: ordered array of `{ id, path }` (new public `lesson-images` uploads) or `{ id, url }` (legacy public diagrams). Old `diagram_url` values are backfilled as the first image. The gallery is the source of truth; an explicitly empty array must not fall back to `diagram_url`. Saves also update `diagram_url` to the first image URL for compatibility.
- `math_lessons.student_work`: ordered implementation groups `{ id, date, label, images: [{ id, path, caption }] }`. Date and label are individually optional; at least one is required per group. Captions are optional and only supported for student work.
- `src/assets/js/lesson-gallery-model.mjs` holds metadata normalization, validation, ordering, serialization, and upload orchestration. `lesson-gallery-storage.mjs` handles upload, public URL resolution, signed private URLs, and cleanup. `lesson-gallery-ui.mjs` provides multi-file editors, implementation groups, independent carousels, and the shared lightbox.
- Lesson images remain in the **public** `lesson-images` bucket. Student work goes only to **private** `student-work-images`; read access requires an authenticated session and follows the lesson's district visibility. Upload/removal follows lesson-edit rights, not uploader-only ownership. New object paths are `uploader-auth-id/lesson-id/image-id.extension`.
- Signed student-work URLs last 10 minutes and are refreshed whenever an image is selected/viewed. A signed URL is a temporary bearer link: anyone holding it can use it until expiry. The UI warns against uploading identifying student information.
- Both upload controls accept JPEG, PNG, WebP, GIF, and AVIF images, up to 5 MB each. The upgrade applies matching limits to the buckets. Phone HEIC images must be exported as JPEG/PNG first.
- Images upload on lesson save. The two gallery metadata fields are saved with the lesson row; taxonomy saves remain a separate pre-existing operation. A failed upload/save retains the draft for retry; a fixed UUID prevents duplicate lessons on retry. Do not delete referenced files on an uncertain save.
- Removing/reordering images in the editor does not immediately delete storage files. After a confirmed save, removed new-format objects are cleaned up; legacy URL-only diagrams are deliberately left alone. Restrictive private-bucket policies guard against overly broad older storage policies and prevent deletion while an object is still referenced.
- Cancelled/abandoned drafts, uncertain network failures, and deleting a whole lesson can leave unreferenced objects. There is no automatic orphan sweep; future cleanup must check references and age before deleting anything. Existing public-bucket policies are not replaced by this upgrade.
- After applying SQL and deploying, manually verify legacy diagrams, zero/one/multiple lesson images, library thumbnail order, multiple implementation groups and captions, editing/removal, and same-district/other-district/admin/unauthenticated storage access against the actual Supabase project.

### Deferred Teacher Portal Backlog
Retain these findings from the November 2026 source review. The owner explicitly deferred them; do not silently expand gallery work to fix unrelated items. Live configuration has not been verified.
- Discovery/reporting: no lesson title/body search, observation filters, pagination, teacher progress charts, or aggregate reporting.
- Form safety/scoring: no autosave, drafts, or unsaved-changes warning; observation scores default to zero, without a distinct "not observed" state or rubric guidance.
- Lesson display: required learning goals are saved but have no dedicated display section.
- Permission-aware controls: Edit is shown for all visible lessons, including all-district lessons regular teachers cannot edit; observed teachers see observation Edit even if they did not create the observation.
- Peer observations: authenticated users may insert observations about another teacher, but cannot read them afterward unless admin; the insert's returned-row request conflicts with that read policy.
- Existing partial operations: lesson fields and taxonomy save separately, tags use delete-then-reinsert, and teacher Auth/record creation/removal have no rollback.
- Error handling/output safety: detail-page load errors are inside hidden containers; observation cards interpolate database text into HTML without escaping.
- Privacy: the existing all-district lesson SELECT policy lacks an explicit authentication condition; legacy diagrams/public URLs are not protected by portal login. Verify intended access and live RLS/storage configuration.
- Account administration remains basic: login email changes and a dedicated profile/settings UI are absent; `district_admin` has no distinct management workflow.

## Vestaboard Tool (/personal/vestaboard)

A private, authenticated tool at `/personal/vestaboard/` for creating, scheduling, and sending quotes/designs to a physical Vestaboard. Uses the `minimal.njk` layout with the same Supabase auth-guard pattern as the other `/personal/` tools (see `src/personal/pizza-dashboard.njk`).

### Pages and modules
- `src/personal/vestaboard.njk` — the page itself: item card grid, a text/grid item editor modal, and a per-item schedule manager modal.
- `src/assets/js/vestaboard-db.js` — CRUD for `vestaboard_items` and `vestaboard_schedules`, plus `sendItemNow(itemId)` which invokes the `vestaboard-send` Edge Function.
- `src/assets/js/vestaboard-encode.js` — Vestaboard character-code table (letters, digits, punctuation, colors), a best-effort local preview of text centering/wrapping, and the grid-tile HTML renderer used by both the card previews and the grid editor.
- `supabase/functions/vestaboard-send/index.ts` — Edge Function that actually talks to the Vestaboard API (see Sending below).
- `supabase-vestaboard-setup.sql` — schema, RLS, and cron registration (see Deployment below).

### Data model
- `vestaboard_items`: `id`, `user_id`, `name`, `mode` (`text` or `grid`), `text_content`, `grid_content` (6x22 int array), timestamps. RLS restricts all access to `auth.uid() = user_id`.
- `vestaboard_schedules`: `id`, `user_id`, `item_id` (FK to `vestaboard_items`, cascades on delete), `days_of_week` (int array, 0=Sun..6=Sat), `time_of_day`, `timezone` (IANA name, default `America/New_York`), `enabled`, `last_sent_at` (internal guard against double-sends within the same minute — not surfaced in the UI).

### Sending
- **Manual ("Send Now")**: the browser calls `supabase.functions.invoke('vestaboard-send', { body: { action: 'send-now', itemId } })`. The function verifies the caller's Supabase JWT, loads the item, and posts it to the Vestaboard Cloud API (`https://cloud.vestaboard.com/`, `X-Vestaboard-Token` header) using the `VESTABOARD_API_KEY` secret.
- **Scheduled**: a `pg_cron` job (`vestaboard-schedule-check`, runs every minute) calls the same function with `{ action: 'run-schedule' }` via `pg_net`, authenticated with a shared `X-Cron-Secret` header (checked against the `VESTABOARD_CRON_SECRET` secret) since there is no user session in that context. The function then uses the Supabase **service role** key to find schedules matching the current day/time in their timezone and sends the associated item.

### Deployment steps
The static site build does **not** deploy SQL or Edge Functions. Boggle requires the updated backend even for ordinary sends, so coordinate this deployment:
1. Verify the **personal** project against `src/assets/js/supabase-client.js` and the Supabase Dashboard; do not deploy to the separate teacher-portal project. The previous scheduler targeted `skgqvheszlquwflignze`; verify rather than trusting a CLI link.
2. For a fresh installation, apply `supabase-vestaboard-setup.sql` once to create the original item/schedule tables and enable `pg_cron`/`pg_net`. That original file's policies are **not** rerunnable. Existing installations should not reapply it.
3. Confirm sub-minute cron support (Supabase Postgres 15.1.1.61 or later), that `pg_cron`/`pg_net` are enabled, and that Vault is available.
4. Generate a new random cron credential into a protected environment/secret manager, without printing it or putting it in shell history. Store the **same value** in Edge Function secret `VESTABOARD_CRON_SECRET` and Vault secret `vestaboard_cron_secret`; store the project's HTTPS URL as Vault secret `vestaboard_project_url`. Use secure dashboard/parameterized secret-management entry, not committed SQL literals. Preserve the existing `VESTABOARD_API_KEY`. The previous SQL embedded a cron credential: rotate it when deploying; removal from the working tree does not remove it from Git history.
5. Run `supabase-vestaboard-boggle-upgrade.sql` in the verified project's SQL Editor. It is rerunnable and re-registers the existing quote cron using Vault, plus a five-second **database check** that only invokes the game Edge Function when needed. It also cleans up this tool's cron history after seven days.
6. Deploy `vestaboard-send` explicitly to the verified project from this repository root. `supabase/config.toml` disables the gateway JWT requirement because cron uses a shared header; the handler independently verifies user JWTs for browser actions and the cron secret for worker actions. Include `handler.mjs`, `finish.mjs`, their imported `src/assets/js/vestaboard-boggle/game.mjs` dependency, and `src/assets/data/boggle/scowl-35.json` in the bundle. The old temporary key-debug action has been removed.
   - For the framed 16-tile design, also apply `supabase-vestaboard-boggle-design-upgrade.sql` **after the original Boggle upgrade**, while the board is idle. Coordinate this SQL and the worker deployment in one maintenance window; do not launch games between them. The design upgrade is rerunnable, changes the running cadence to 22.5 seconds, preserves existing round data, and refuses to run during a round or active write lease. Do not reapply the original Boggle upgrade alone afterward, since it restores the old 20-second timing functions.
7. Deploy the static site through the normal process. Do not let it point at an old function/schema. During credential rotation, old schedule requests can fail until the migration and updated secret are both installed; use a quiet deployment window.
8. With permission to touch the physical board, verify manual Send Now, a scheduled quote, game launch followed by phone lock, progress updates, final all-black timer/sound, cancellation, and normal sends afterward. Do not infer physical delivery solely from an API success.

Redeploy the function whenever its handler or imported game logic changes. Never paste real credentials into SQL, source, logs, screenshots, or chat.

### Vestaboard Boggle (/personal/vestaboard/boggle/)
- `src/personal/vestaboard-boggle.njk`, `src/assets/css/vestaboard-boggle.css`, and `src/assets/js/vestaboard-boggle/{api,controller,game}.mjs` implement the phone controller, previews, dice, and pure trie solver.
- Each round rolls the supplied 16 dice once and shuffles their positions. Q displays as Q but represents QU (two letters, one cell). Standard eight-direction adjacency, no cell reuse, minimum three letters.
- The default physical design matches the supplied orange-frame reference: a 6×6 frame occupies columns 17–22 (1-indexed), including rows 1 and 6; the compact 4×4 letters sit inside at rows 2–5, columns 18–21. The frame stays orange throughout the round. The upper-left text panel is exactly 16 columns wide and five rows tall.
- During play, the five centered text lines are `PLAY BOGGLE`, `FIND WORDS`, `3+ LETTERS`, `VERT HORIZ DIAG`, and `NO TILE REUSE`. The 16-tile progress bar occupies row 6, columns 1–16, directly below the text panel. One green tile at each end turns red approximately every 22.5 seconds. Eight stages retain the three-minute target; the final frame turns **all 16 tiles black** with no separate all-red frame.
- The natural finish update clears the rules and centers `DID YOU FIND?` plus up to three words in the left panel, preserving the orange frame and letters. “Hardest” means longest first with alphabetical ties, using the same SCOWL dictionary and solver as the phone. Only words that fit the 16-column panel are selected; longer dictionary entries remain available in the full phone suggestions, never truncated. Fewer words are shown if fewer are available. Cancellation clears the rules and turns the bar black without revealing words.
- `supabase/functions/vestaboard-send/finish.mjs` bundles the pinned JSON dictionary and lazily caches a trie. Final-word selection has no external network dependency and shares pure ranking/rendering helpers with the browser. Redeploy the Edge Function when its dictionary, finish module, or game helpers change. This 16-tile design **also requires** the design-upgrade SQL for its new cadence.
- Running frame IDs are 0–7 for the eight 22.5-second stages. Terminal frame ID 9 is intentionally retained for compatibility with saved rounds; no data is rewritten and the existing completion/cancellation protocol is unchanged. Frame ID 8 is not emitted by the new scheduler; the renderer tolerates old frame 8 by holding two green tiles until terminal frame 9.
- `vestaboard_rounds` persists owner, board, status, server timing, last accepted frame, cancellation request, and delivery failures. Browser access is owner-scoped SELECT only. Privileged service-only RPCs drive transitions.
- `vestaboard_control` coordinates **one physical board**, across users, manual sends, quote schedules, and worker invocations. Only one round is active. Other manual sends return a conflict; scheduled quotes encountered during the round are stamped as skipped for that day, not replayed. A global 20-second cooldown also applies to ordinary sends; simultaneous quotes may be skipped by the cooldown. External Vestaboard apps are not controlled by this lock.
- Worker calls are short-lived: claim a 90-second fenced lease, send with an eight-second HTTP timeout, then acknowledge. Timer frames derive from server timestamps and skip outdated steps after delays. Six consecutive delivery failures or a ten-minute abandoned round release ownership as failed. The app reports failures rather than pretending the board finished. Cloud/network/mechanical timing is approximate.
- A successful HTTP response does not have to contain `status: "ok"`; empty, text, or alternate JSON success bodies are accepted unless they explicitly report an error. HTTP 409 is acknowledged only after a GET readback exactly matches the requested layout (or exact text when available). POST and readback share one eight-second deadline. Do not restore the old strict status-field check: it left physically delivered initial grids stuck in the launching state.
- After the initial launch is saved, the phone may lock/close. The page reloads the owner's latest round when reopened and refreshes when visible; it does not drive the game clock. Cancellation waits for the next permitted black-frame send before releasing ownership.
- The phone's main 4×4 grid is also right-aligned with zero CSS gaps, square tiles, and an orange border. Its 16-tile bar and physical-board preview mirror the rules, orange frame, and centered natural-finish title/words, including after reopening a completed round. The full suggestion list still runs locally in the browser after the round (not a spoiler-security boundary), grouped by length, with numbered path highlights that never write to the board.
- Local Eleventy pages still use the hosted personal Supabase backend. Refreshing/rebuilding localhost updates the controls and previews, **not** the physical-board renderer: deploy `vestaboard-send` separately for game layout/timer/reveal changes to reach the hardware.
- The static dictionary is **39,045 words**, SCOWL 2020.12.07 American/English `words` categories through size 35, filtered to lowercase alphabetic 3–17-letter entries and excluding source-listed offensive/profane entries. This is neither exhaustive nor guaranteed family-safe. Keep `src/assets/data/boggle/SCOWL-LICENSE.txt` with the asset.
- Regenerate the pinned/checksummed dictionary with `python3 tools/build-boggle-dictionary.py` (or pass an existing official release archive as its argument). Downloading data does not execute upstream code.
- Validation: `node --test tests/vestaboard-boggle.test.mjs`; `npm run build`; `python3 tests/vestaboard-boggle-schema-test.py` (disposable Postgres, fake Vault/cron/net; applies the original and design upgrades, verifies all 22.5-second boundaries, historical compatibility, and the idle guard); `python3 tests/vestaboard-boggle-browser-test.py` (after build, headless Chrome, fake backend, narrow phone-width container). No lint/typecheck command is configured. Local tests do not verify live Supabase configuration, Deno deployment, or physical flip timing.

## Wavelength Party Game (/personal/wavelength)

A big-screen party game (a personal take on Wavelength) with a laptop/TV board and a phone view for the clue giver. See `WAVELENGTH.md` for the player-facing README.

### Deliberately backend-free

There is **no Supabase, no API, no persistence, and no realtime sync** in this feature, and that is intentional — do not add any. The board keeps the current round in memory; the round is handed to the phone entirely inside the QR code's URL hash:

```text
/personal/wavelength/clue/#3,Worthless,Priceless,0.4213
                           ^ round     ^ labels   ^ target (0.0-1.0)
```

The board redraws the QR on every next-round (`N`), reroll (`R`), and category change (`C`), so re-scanning always yields the current round. The phone never updates on its own. A page refresh on the board simply starts a new game. Labels are percent-encoded in the hash so a literal `,` in a prompt cannot break parsing. The delimiter is a comma rather than a pipe (`|`): `|` is not a legal URL character, and some phone camera/QR apps percent-encode it to `%7C` before opening the link, which broke decoding on real devices.

### Pages and modules

- `src/personal/wavelength.njk` → `/personal/wavelength/` — the board (laptop/TV)
- `src/personal/wavelength-clue.njk` → `permalink: /personal/wavelength/clue/index.html` — the phone view
- Both use `minimal.njk` with `pageCss: /assets/css/wavelength.css`, and contain only markup plus a small `<script type="module">` bootstrap.
- `src/assets/js/wavelength/scoring.js` — pure, DOM-free: `BANDS`, `calculateScore()`, `bandRanges()`, `randomTarget()`, `clampPosition()`
- `src/assets/js/wavelength/prompts.js` — **the only file to edit to add spectrum prompts**; `PROMPTS` array plus `pickPrompt(excludeIndex)`
- `src/assets/js/wavelength/round.js` — `newRound()`, `rerollTarget()`, `rerollCategory()`, `encodeRound()`, `decodeRound()`, `clueUrlForRound()`
- `src/assets/js/wavelength/gauge.js` — SVG semicircle geometry (`GAUGE` constants, `pointOnArc()`, `bandArcPath()`)
- `src/assets/js/wavelength/board.js` — board controller
- `src/assets/js/wavelength/clue.js` — phone controller
- `src/assets/js/wavelength/qr.js` — wraps `qrcode-generator` loaded from jsDelivr as ESM, with a plain-URL fallback if the CDN is unreachable

### Geometry and scoring

All positions are normalized `0.0`–`1.0` (`0.0` = far left, `1.0` = far right). Never store or score in pixels. The dial converts a position to an angle with `angle = -90 + position * 180`, drawn in a fixed `0 0 1000 660` SVG user space (pivot at `500,500`, radii 330–460; the extra height below the pivot is what keeps the big spectrum labels clear of the arc ends).

Scoring bands are half-widths measured from the target center — 4 pts ≤ 0.02, 3 pts ≤ 0.06, 2 pts ≤ 0.12, else 0 — giving the classic `2 | 3 | 4 | 3 | 2` strip 24% of the spectrum wide (deliberately narrower than a standard Wavelength board). `randomTarget()` is constrained to `[0.12, 0.88]` so the whole scoring area always stays on the dial. There is no running score total by design.

### Board controls and game-loop phases

`Left`/`Right` move (0.01 per tap, continuous glide while held); `Shift+Left`/`Shift+Right` fine-move (0.002); `PageUp`/`PageDown` mirror left/right for presentation clickers; `R` reroll target; `C` change category (`rerollCategory()` — new prompt plus a fresh target, round number unchanged); `F` fullscreen; `Q` enlarge the QR. `R` and `C` (like `moveNeedle()`/`startHold()`) only act during `aiming`.

`board.js` drives a `state.phase` state machine instead of a single reveal flag: `'aiming' -> 'confirming' -> 'awaiting-call' -> 'revealed'`. `Space`/`Enter` (`handlePrimaryAction()`) advances through it: in `aiming` it opens a confirmation modal (`openConfirm()`); in `confirming` it locks the needle and opens the steal-call UI (`confirmLock()`); in `awaiting-call` it performs the actual reveal (`doReveal()`). `Escape` cancels the confirmation modal back to `aiming`. `moveNeedle()`/`startHold()`/`reroll()` only act during `aiming`. `N` (`nextRound()`) resets to `aiming` and flips `state.activeTeamIndex`. `root.dataset.phase` and `root.dataset.revealed` (kept for the existing `[data-revealed='true']` CSS hook) mirror the phase for styling.

During `awaiting-call`, the opposing team (`opposingTeamIndex()`) calls left/right of the locked needle via on-screen buttons or the `,`/`.` keys (`S` to skip) — see Steal mechanic below. Keydown handling ignores events whose `target.isContentEditable` is true, so typing into a scoreboard team-name field never triggers a shortcut.

The needle uses a rAF loop that eases a rendered position toward the true position, so taps and holds both look smooth. Rotation is applied as a CSS `transform` on the SVG group; see the layout note below for why `transform-origin` isn't used for the pivot.

### Steal mechanic

After the active team's needle is locked (`awaiting-call`) and before the reveal, the opposing team calls which side of the needle the real target is on. `scoring.js`'s `stealCorrect(needlePosition, targetPosition, call)` is a pure left/right comparison. In `doReveal()`, the opposing team gets +1 if `state.steal.called` is set, `stealCorrect(...)` is true, AND the active team's score for the round is not the top 4-point band (nailing the center always blocks the steal, regardless of the call).

### Scoreboard and teams

`state.teams` is a fixed 2-element array (`{ name, score }`), rendered in a `.wl-scoreboard` bar in the board's top bar. Team names are plain inline-editable (`contenteditable`) spans, defaulting to "Team 1"/"Team 2"; there is no persistence, matching the rest of this feature's backend-free design — refreshing the page resets scores and names along with the round. `state.activeTeamIndex` marks which team is guessing (`.is-active`) this round; `nextRound()` flips it via `opposingTeamIndex()` so teams alternate automatically.

### Layout

The two spectrum labels render in a `.wl-label-row` above the dial (`.wl-stage` is a column flex container), not beside it, so widening the labels never competes with the dial's own width (`.wl-gauge-wrap` at `width: 92%`).

## Mah Jongg Reference (/personal/mahjong)

A phone-first American Mah Jongg (NMJL) reference card at `/personal/mahjong/`. Uses `minimal.njk` with `pageCss: /assets/css/mahjong.css`.

### Access model: public read, owner-only write

Unlike the other `/personal/` tools, this page does **not** require login to view — by deliberate choice of the site owner, since the hand list is only meaningful (and only shared) with people who already own the physical card. `mahjong_hands` has a `select` policy open to `anon, authenticated` (`using (true)`), while `insert`/`update`/`delete` remain scoped to `auth.uid() = user_id`. `getHands()`/`getCardYears()` in `mahjong-db.js` do not require a session; `createHand`/`updateHand`/`deleteHand`/`bulkCreateHands`/`deleteCardYear` do.

The page calls `getCurrentUser()` on load to compute `isOwner` (used only client-side to show/hide edit affordances — the header's Log in/Log out button, the floating add button, and click-to-edit on hand rows). This is a UX convenience, not the security boundary; the RLS write policies are what actually prevent visitors from modifying data. The NMJL hand list is still **copyrighted**; keep it in the database rather than a committed JSON file or any statically-rendered content, since Eleventy bakes template data into the built HTML at deploy time. The general rules content (Charleston, joker rules, payouts, tile counts) is *not* NMJL IP and is hardcoded in the template.

### Pages and modules
- `src/personal/mahjong.njk` — the page: sticky header with a card-year selector, a search box, hands grouped into collapsible sections, static rules accordions, and a bottom-sheet hand editor modal.
- `src/assets/js/mahjong-db.js` — CRUD for `mahjong_hands` (`getHands`, `getCardYears`, `createHand`, `updateHand`, `deleteHand`, `bulkCreateHands`, `deleteCardYear`) plus the pattern helpers `parsePatternBlocks()` and `blocksToText()`.
- `src/assets/css/mahjong.css` — monospace pattern rendering, the `.mj-g0`–`.mj-g2` ink-color classes, and the `.mj-or` alternate-pattern separator.
- `supabase-mahjong-setup.sql` — schema + RLS. Idempotent; run it once in the Supabase SQL Editor.

### Data model
`mahjong_hands`: `id`, `user_id`, `card_year`, `category` (printed section heading, e.g. `2468`), `category_note`, `category_order`, `sort_order`, `pattern_blocks` (jsonb), `alt_pattern_blocks` (jsonb, nullable), `pattern_text` (denormalized, for search), `value`, `concealed`, `notes`, timestamps.

### Pattern representation
A hand is stored as an ordered array of blocks rather than a single string, because the printed card uses **color** to indicate which suit each block belongs to:

```json
[{ "text": "FF", "group": 0 }, { "text": "2222", "group": 1 }, { "text": "4444", "group": 2 }]
```

The card prints in exactly three ink colors, so there are three groups (`GROUP_COUNT` in `mahjong-db.js`): `0` is black, which does double duty as both neutral tiles (flowers, winds, dragons) and the card's third suit; `1` is green and `2` is red. `pattern_text` is kept in sync by `mahjong-db.js` on every write — never set it by hand.

Many card lines print **two ways to build the same hand**, joined by `-or-`. Both live on one row: the first in `pattern_blocks`, the second in `alt_pattern_blocks` (null when the line has no alternate). The page renders them on one line separated by a `.mj-or` label, and the editor exposes a second "Alternate pattern" input.

In the editor you type the pattern as space-separated blocks (`FF 2222 4444 6666`) and tap each block to cycle its color group. `parsePatternBlocks(text, previousBlocks)` re-splits the string while inheriting existing colors positionally, so retyping a block does not reset the colors of its neighbors.

### Transcribing a card
`import-mahjong-card-2026.js` (repo root) is the 2026 transcription: paste it into the browser console on `/personal/mahjong/` while logged in and it clears and re-imports that year via `deleteCardYear()` + `bulkCreateHands()`. It uses a compact `TEXT.GROUP` notation (`FF.0 2222.1 4444.2`) that is far less error-prone to proofread than raw block JSON.

**Always validate a transcription by tile count**: every American Mah Jongg hand is exactly 14 tiles, and each character in a block is one tile (`1D` = 2, `2026` = 4, `NEWS` = 4), so the characters across all blocks in a pattern must sum to 14. This catches most misreadings mechanically. Lines flagged `// VERIFY:` are ones where the source photo was ambiguous and the reading was inferred — check those against the physical card.

Entering hands through the UI works too; `category_order`/`sort_order` control display order and the UI assigns them automatically in the order sections and hands are first added.

## Development Notes

- The build process runs Tailwind CLI separately from Eleventy
- Custom CSS lives in `src/styles/input.css` and outputs to `_site/styles/output.css`
- Modal component uses `common-tags` library for template literals
- No TypeScript, linting, or formatting tools configured
- Site uses ConvertKit email capture script (conditionally loaded, excluded on feedback pages)
