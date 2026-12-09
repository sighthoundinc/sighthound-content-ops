---
name: "app-craft-audit"
description: "Audit an app or web UI for tells that it was vibe coded (default AI look, broken behavior off the happy path) and prescribe named craft fixes, ranked by severity. Use for audits, pre-ship checks, or as build rules."
---

# App Craft Audit

One idea runs this whole skill: **vibe-coded apps are built for a single screenshot, not for a person using them over time.** One device, one theme, one font size, one tap, data already present, nothing going wrong. Every tell below is a place where the app breaks or looks generic once you leave that screenshot.

This is a behavior-first audit. Visual taste matters, but a beautiful page that double-charges on a double tap is worse than an ugly one that doesn't. Always rank by severity, never by how visible a problem is.

## Modes

Pick the mode from the request. If it's unclear, default to **Audit**.

- **Audit** — review existing code, a live URL, or screenshots. Output findings plus fixes.
- **Pre-ship** — blockers and majors only, pass/fail verdict. Use when someone says "can we ship this".
- **Build guard** — the user is about to build. Output the applicable rules as a short brief to follow while generating code. No findings.
- **Fix** — apply the fixes from a previous audit directly to the code, blockers first.

## Step 1 — Establish context (ask once, or infer)

Before checking anything, settle four things. Infer from the code or request where you can; ask only what you can't infer, in one message.

1. **Platform:** web desktop, mobile web, iOS, Android, cross-platform (React Native, Flutter), desktop app.
2. **App type:** marketing site, dashboard/tool, consumer app, transactional (payments, orders, bookings), content app.
3. **Stack:** framework, styling system, data-fetching library.
4. **Evidence available:** code, running app, URL, screenshots only.

Context decides which checks apply. Skip checks that can't apply (no keyboard checks on a static marketing page, no predictive back on web). Mark any check you could not verify from the evidence as **Unverified**, never as Pass.

## Step 2 — Severity tiers

| Tier | Meaning | Ship rule |
|---|---|---|
| **Blocker** | Causes data loss, duplicate actions, money errors, leaks, or makes a core flow unusable | Do not ship |
| **Major** | Hurts usability or accessibility for a real share of users | Fix before or right after launch |
| **Polish** | Makes the app feel slow, unfinished or unresponsive | Fix in the next pass |
| **Taste** | Reads as AI default or template | Fix when there's time; never ahead of the tiers above |

If the app is transactional, raise text scaling and focus states to Major and anything touching duplicate actions to Blocker even if it looks minor.

## Step 3 — Run the tells

Each tell has an ID so audits can be compared over time. Check only those that apply to the context.

### Blocker

| ID | Tell | How to check | Fix |
|---|---|---|---|
| B1 | Tapping twice does the action twice | Rapid-tap every submit/create/pay button. In code: mutation handlers with no pending guard, buttons not disabled while submitting, POST endpoints with no dedupe | Disable while pending + **idempotency keys** on the server. Client guard alone is not enough |
| B2 | Raw error text shown to users | Force failures (offline, 500, bad input). In code: `error.message`, `String(err)`, `JSON.stringify(error)` rendered in JSX/templates | Map errors to plain-language messages with a next step (retry, contact, go back). Log the raw error, never show it |
| B3 | User preferences wiped on update | Look for persisted storage (localStorage, AsyncStorage, MMKV, SharedPreferences, UserDefaults) with no schema version or migration. Check whether settings reset when the stored shape changes | Version the stored schema and write migrations. Never clear storage on version change |
| B4 | Keyboard covers input fields | On a real device or emulator, focus every input in the lower half of the screen. In code: forms with no keyboard avoidance, fixed-position footers, `100vh` layouts on mobile web | Keyboard avoidance + **safe area insets**; use `dvh`/`svh` on mobile web; scroll the focused field into view |
| B5 | Secrets in client code | Grep for API keys, tokens, service-role keys in frontend bundles and env vars exposed to the client (`NEXT_PUBLIC_`, `VITE_`, `EXPO_PUBLIC_`) | Move to the server, rotate the exposed key |
| B6 | Destructive action with no recovery | Delete/archive/remove with no confirm and no undo | **Undo toast** for reversible actions; confirm only for truly irreversible ones |

### Major

| ID | Tell | How to check | Fix |
|---|---|---|---|
| M1 | Tap targets too small | Measure interactive elements. Minimum 44×44pt iOS, 48×48dp Android, 24×24px absolute floor on web (WCAG 2.2), 44px recommended | Increase size or add **hit slop** / padding to the hit area without changing the visual |
| M2 | Text too small | Body text under 16px on mobile, secondary text under 13px, low contrast gray-on-white | 16px body on mobile; check contrast at 4.5:1 for body text |
| M3 | Text scaling breaks the UI | Set system font size to largest (iOS Dynamic Type, Android font scale, browser zoom 200%). In code: fixed heights on text containers, `maxFontSizeMultiplier` set very low, px-locked line heights | Let containers grow, use rem/scalable units, allow wrapping, test at max size |
| M4 | Dark/light switch breaks the UI | Toggle theme on every screen. In code: hardcoded hex colors outside a token file, images/icons with no dark variant, white backgrounds set inline | Color tokens for every surface, text and border; theme from tokens only |
| M5 | No caching | Navigate away and back; does everything refetch with a spinner? In code: raw `fetch` in effects with no query library or cache | **Stale-while-revalidate** (React Query, SWR, RTK Query, or platform equivalent) |
| M6 | No focus states / keyboard unusable (web) | Tab through the page. In code: `outline: none` with no replacement | Visible `:focus-visible` styles; logical tab order |
| M7 | Form validation only on submit, or form wipes on error | Submit a form with one bad field | Validate on blur, keep entered values, point to the exact field |
| M8 | Back navigation loses state | Fill a form or scroll a list, go to a detail screen, go back | Preserve state and scroll position; restore on back |
| M9 | Unbounded lists | Lists that render every row at once | Pagination or virtualization |

### Polish

| ID | Tell | How to check | Fix |
|---|---|---|---|
| P1 | Loading spinners everywhere | Count full-screen or section spinners on first load and navigation | **Skeleton loaders** matching the final layout; **optimistic updates** for user actions; **pre-rendering** for static routes |
| P2 | No feedback on tap | Tap buttons and cards; is there a pressed state within ~100ms? | Pressed/active state on every interactive element |
| P3 | New users land on an empty screen | Use a fresh account with zero data | Designed empty states with one clear first action; sample data where it helps |
| P4 | Layout jumps while images load | Watch images load on a slow connection | Reserve dimensions; **blurhash** placeholders |
| P5 | Animations can't be interrupted | Tap or swipe mid-animation | **Interruptible animations** (spring-based, gesture-driven) |
| P6 | Screens cut instead of transition | Navigate between list and detail | **View transitions** / shared element transitions where an element persists |

### Taste — presence checks

These are flagged when they appear at all, unless there's a clear design reason.

| ID | Tell | Fix |
|---|---|---|
| T1 | Purple / purple-to-blue gradients as the main accent | One anchor hue chosen for the brand, tinted neutrals |
| T2 | Emojis used as icons or inside buttons | One consistent icon set |
| T3 | Default cursor-follow glow/spotlight hover on cards | Hover that explains the interaction: lift or preview for cards that open, press for buttons |
| T4 | Default framework look (stock Tailwind palette, default shadcn with no changes, Inter everywhere with no scale) | Brand tokens and a deliberate type pairing |

### Taste — density checks

The element is fine; the frequency is the tell. **A tell is a good element used at default frequency.** Count, don't ban.

| ID | Tell | Threshold to flag | Fix |
|---|---|---|---|
| D1 | Eyebrow labels above headers | More than about 1 in 3 section headings has one | Keep only eyebrows that carry information a heading can't (step number, category, date) |
| D2 | Subtext under everything | Most headings have a gray supporting line that restates them | Let headings stand alone; keep subtext only where it answers a real question |
| D3 | Too much text | Sections where copy outweighs visuals and no line would be missed if cut | Word budget per section; make visuals carry part of the load |
| D4 | Excess padding, cards inside cards, shadows on everything | Nested bordered containers 2+ deep; every surface elevated | Flatten; reserve elevation for things that float (menus, sheets, dialogs) |

Thresholds are judgment aids, not hard rules. Say what you counted.

## Step 4 — Craft signals (the upgrade path)

Tells are what to remove. Craft signals are what to add. Only recommend signals that fit the platform and app type.

| Signal | Fits | Why it matters |
|---|---|---|
| Idempotency keys | Any app with writes, essential for transactional | Kills duplicate orders and charges (B1) |
| Undo toasts | Any app with delete/archive | Recovery without confirm-dialog friction (B6) |
| Safe area insets | Mobile, notched devices | Content clear of notch, home bar, keyboard (B4) |
| Hit slop | Mobile | Bigger tap area, same visual (M1) |
| Stale-while-revalidate | Any data-driven app | Instant screens, quiet refresh (M5, P1) |
| Skeleton loaders | Data-driven screens | Perceived speed (P1) |
| Optimistic updates | User-initiated actions | UI responds instantly (P1, P2) |
| Pre-rendering | Web, static or semi-static routes | Fast first load (P1) |
| Blurhash placeholders | Image-heavy apps | No blank boxes or layout jumps (P4) |
| Interruptible animations | Apps with motion | UI never feels locked (P5) |
| View transitions | Multi-screen apps | Spatial continuity (P6) |
| Swipe-to-dismiss sheets | Mobile | Native-feeling modals |
| Predictive back | Android | Back gesture previews its destination |
| One-time code autofill | Apps with SMS/email codes | Removes a whole step from sign-in (`autocomplete="one-time-code"`, `textContentType=.oneTimeCode`) |
| Command menu (Cmd/Ctrl+K) | Dashboards, tools, power-user apps | Fast navigation and actions. Not for marketing sites |
| Shortcut hints | Desktop web and desktop apps | Teaches shortcuts in context |
| Amazon safe triangle (menu aim) | Desktop nested dropdowns | Submenus don't close on diagonal mouse movement |
| Tabular numbers | Tables, prices, counters, timers | Digits don't jitter (`font-variant-numeric: tabular-nums`) |
| Balanced headlines | Any text-heavy UI | No orphan words (`text-wrap: balance`; `pretty` for body) |
| Continuous corners | Apple-adjacent or premium UI | Smooth squircle corners instead of plain radii |
| Friendly error states | Every app | Closes B2 |
| Storage migrations | Any app persisting settings | Closes B3 |
| Designed empty states | Every app with user data | Closes P3 |
| Color tokens | Any app with themes | Closes M4 |

## Step 5 — Output

Keep it scannable. Lead with the verdict.

**Audit / Pre-ship format:**

1. **Verdict** — one line: Ship / Ship after blockers / Not ready. Plus counts per tier.
2. **Context** — platform, app type, stack, evidence used. One line.
3. **Findings**, grouped by tier (Blocker → Taste), each as:
   - `ID — Tell` — where (file:line, screen, or URL section)
   - What happens, in one sentence, from the user's point of view
   - Fix — the named craft signal and the concrete change
4. **Unverified** — checks that need a device, a running app or data you didn't have, with how to test each one.
5. **Top 3 upgrades** — the craft signals that would most change how the app feels, for this app type.

Pre-ship mode outputs only items 1, 2, Blocker and Major findings, and Unverified.

**Build guard format:** a short checklist the builder follows while generating code, limited to rules that apply to the stated platform and app type. Blocker and Major rules first. No more than ~20 lines.

## Working rules

- **Severity beats visibility.** Never lead with a gradient when there's a double-submit bug.
- **Evidence or Unverified.** Don't mark Pass for anything you couldn't actually check. Screenshots can't prove tap behavior, caching or migrations.
- **Point to the spot.** Every finding names a file, component, screen or section. No generic advice.
- **Name the fix.** Every finding ends with a specific change, ideally a named craft signal.
- **Context filters everything.** Don't recommend a command menu for a landing page or predictive back for a web app.
- **Count density tells, don't ban elements.** Say what you counted.
- **Taste is delegable.** If a dedicated visual design skill is installed (for example Hallmark for anti-default design, Hue for brand design systems, a typography skill for type scales), run only the quick T and D checks here and point to that skill for deep visual fixes. This skill owns behavior.
- **Code grep is a lead, not a verdict.** A pattern match means "look here". Confirm before reporting.
- **Re-audits keep IDs.** When re-auditing, mark each prior finding Fixed, Still open, or Regressed.