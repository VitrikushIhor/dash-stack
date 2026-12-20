# Learning moderation console: design spec

Design for the separate Angular app for platform staff (Spartan UI v1). The only source of truth for behaviour is [`../moderation-ui-logic-map.md`](../moderation-ui-logic-map.md); section numbers (§) below point to it. Nothing from §11 (API gaps) is drawn as a working feature: it appears only on the "Future (needs API)" artboard.

- Live canvas: <https://claude.ai/artifact/X71U6aEJLvB68YRA8anqCK> (pages "Console", "States & dialogs", "Future (needs API)")
- `screens/`: PNG of every artboard at 1:1
- `source/`: HTML of every artboard (exact spacing, sizes, copy, `aria-*`)

The PNG and HTML files are a snapshot of the canvas. Re-export both if the canvas changes.

## Tokens and themes

The mockups use CSS custom properties with the same names as the app tokens (`--background`, `--foreground`, `--card`, `--muted`, `--muted-foreground`, `--border`, `--primary`, `--primary-foreground`, `--accent`, `--ring`, `--destructive`, `--sidebar-*`). In Spartan / Tailwind use the matching classes (`bg-card`, `text-muted-foreground`, `bg-sidebar-accent`…). Load `theme.css` and `palettes.css` from the main app unchanged, so Blue, Indigo and Teal in light and dark work as in Dash Stack.

Mockup-only helper variables and their classes (same map as [`../redesign/README.md`](../redesign/README.md)):

| Variable in mockups | Class in code |
| --- | --- |
| `--ground` (page background behind cards) | `bg-muted/40` |
| `--primary-soft`, `--primary-text` | `bg-primary/10`, `text-primary` |
| `--success-soft`, `--success-text` | `bg-success/10`, `text-success-foreground` |
| `--warning-soft`, `--warning-text` | `bg-warning/20`, `text-warning-foreground` |
| `--destructive-soft`, `--destructive-text` | `bg-destructive/10`, `text-destructive` |
| `--destructive-fill` | Button `variant="destructive"` (`bg-destructive`, `dark:bg-destructive/60`) |
| `--overlay` | Dialog backdrop (`bg-black/50`) |

Artboards show Blue light, Indigo dark and Teal light. The light Blue values in the mockups (`--primary #2F66E8`, `--muted-foreground #5F6670`) are the AA-passing values shipped in #213, together with the `success-foreground` and `warning-foreground` tokens used above. The light `--destructive` shipped in #225 is `#D92A17` (4.89:1 with white text), close to the mockups' `#D92D20`; the console inherits it from the main app's `theme.css`.

## Spartan components used

Sidebar (+ Sidebar group, menu, footer), Breadcrumb, Button, Badge, Card, Alert, Alert Dialog, Dialog, Input, Textarea, Select, Checkbox, Radio group (segmented "Test / Topic"), Tabs, Accordion (topic exercises), Data Table (lineage, roles, audit), Skeleton, Sonner toast, Tooltip.

## Shell and navigation (§1, §2) — `m01`–`m03`

| Group | Item | Route | Moderator | Senior | Admin |
| --- | --- | --- | --- | --- | --- |
| Content | Find content | `/` | ✓ | ✓ | ✓ |
| Cases | Resolve case | `/cases/resolve` | | ✓ | ✓ |
| Cases | Permanent deletion | `/deletion` | | | ✓ |
| Administration | Platform roles | `/roles` | | | ✓ |
| Administration | Audit log | `/audit` | | | ✓ |

Test review, topic review and lineage block are opened from content, not from the menu; breadcrumbs show the path (`Find content › Test review › Lineage block`). Hidden items are removed, not disabled. Sidebar header: shield tile + "Dash Stack · Learning moderation". Footer: the signed-in account with a role badge (Moderator, Senior moderator, Platform administrator). Header: sidebar toggle, breadcrumb, theme and palette button. The sidebar follows [`../redesign/sidebar.md`](../redesign/sidebar.md) (tokens, active item with `bg-sidebar-accent` and a primary icon).

The console learns the role on load from `myLearningPlatformRole` (§11 G1, added in AM-B1). It never infers the role from 403 responses.

The footer account menu has "Sign out". The Access denied state offers "Sign out" next to "Back to Dash Stack".

## Sign-in

Not drawn as an artboard; build it from this description and the system (decided 2026-12-18). It is the only page without the sidebar and header.

- **Layout.** The page uses `bg-background`, with a centred `hlm-card` that is `max-w-sm` wide and has `p-6`. Above the card are the shield tile and "Dash Stack · Learning moderation", as in the sidebar header. The theme and palette button sits at the top right.
- **Card.** It contains:
  - title "Sign in" and description "For platform staff. Use your Dash Stack account.";
  - fields Email and Password (`hlmField`, label above, error under the field);
  - a full-width primary button "Sign in" (while submitting: spinner and "Signing in…");
  - a "Forgot password?" link under the password field, which opens the main app.
- **Errors.** Errors appear in an `hlm-alert` (destructive) above the button. The email is kept and the password is cleared.

| Case | Copy (title · detail) |
| --- | --- |
| Email empty or invalid | Enter a valid email address. (under the field) |
| Password empty | Enter your password. (under the field) |
| `401` from login | Wrong email or password. |
| `403` (email not verified) | Verify your email first · Open the link we sent you, then sign in again. |
| `429` | Too many attempts · Wait a minute and try again. |
| Network failure or timeout | Couldn’t reach the server · Check your connection and try again. |
| Sign-out failed | Couldn’t sign out. Try again. (toast) |

## Screens

| # | Artboard | § | What it shows |
| --- | --- | --- | --- |
| 1 | `m01` Find content · Moderator · Blue light | §3 | Link or ID field with accepted formats, Test/Topic toggle for a bare ID, optional review reason with hint and counter, Open review, "Where to find a link", Recently opened (this browser only) |
| 2 | `m02` Find content · Senior · Indigo dark | §3 | Filled exercise link recognised as a topic with the exercise highlighted; visible focus ring |
| 3 | `m03` Find content · Admin · Teal light | §3, §9 | Reason too short: "Reason must be 8 to 500 characters." |
| 4 | `m04` Test review · Admin | §4 | Title, Public / Version / Restricted badges, copy ID, audit banner, actions by role (Preview lineage block, Permanently delete), read-only test: groups with instruction and shared text, images loading / unavailable, all 5 question types with correct answers marked and explanations |
| 5 | `m05` Review states | §4, §5 | Private for Moderator or Senior, Admin needs a reason ("Review with reason"), not found or not reviewable, self-moderation |
| 6 | `m06` Topic review · Exercises · Senior · Indigo dark | §5 | Tabs Materials / Exercises (N), accordion with an expanded exercise, a Restricted exercise, "Preview lineage block" per exercise; no delete action for Senior |
| 7 | `m07` Topic review · Materials · Admin | §5 | Materials (headings, lists, quote, link, figure loading), private topic reviewed with reason, "Permanently delete topic" |
| 8 | `m08` Lineage block preview · Senior | §6 | "N tests will be blocked", "M shown · more on next pages", table Title / Test ID / Author ID / Visibility / Status, Load more, Back, "Block lineage…" (destructive, last) |
| 9 | `m09` Lineage states | §6 | All pages loaded with K hidden, empty page with more results, already blocked (Block disabled), lineage changed (Refresh), Senior required, self-owned / self-case, private anchor needs reason, loading |
| 10 | `m10` Block lineage dialog | §7 | Alert Dialog: impact text, Reason with counter, "I understand this blocks N tests" checkbox, Cancel / Block lineage (disabled until checked) |
| 11 | `m11` Block dialog states · Indigo dark | §7, §9 | Submitting (aria-busy), lineage changed (reason kept, Refresh preview), network failure with safe Retry, self-moderation, already blocked, role required |
| 12 | `m12` Block receipt | §7 | Case ID with copy and a note to keep it, affected tests, root lineage, scope revision, "Resolve this case later…", Copy details, toast |
| 13 | `m13` Resolve case | §8.1 | Form (Case ID, Reason) and the confirmation dialog |
| 14 | `m14` Resolve receipt and errors · Teal light | §8.1 | Receipt (state, closed at, evidence kept until, lifted counts) and every error code |
| 15 | `m15` Permanent deletion · Admin | §8.2 | Danger zone: Test/Topic, Target ID, Reason, "Type DELETE to confirm", destructive button disabled until typed |
| 16 | `m16` Deletion receipt and errors · Indigo dark | §8.2 | Receipt and the three blocking errors (under moderation, kept as evidence, pinned in topic), self-owned, admin required / not found |
| 17 | `m17` Platform roles | §10.1 | User ID with copy ("You" marker), role badge, Change role… / Revoke…, Assign role…, Load more |
| 18 | `m18` Roles dialogs and errors · Teal light | §10.2, §10.3 | Assign (admin warning), Change, Revoke own role (lose access warning), Revoke, receipts (changed / no change), revision conflict, last admin, target not found, invalid change |
| 19 | `m19` Audit log | §10.4 | When (time + relative), Action labels, Actor (User id / System), Target kind + id (link for TEST/TOPIC), Reason (system values in grey), Kept until, "Resolve case…" on a lineage block event, Load more |
| 20 | `m20` Global states | §8.3, §11 | Access denied, access lost banner (session kept), self-moderation, not found, network error with Retry, toasts, table and review skeletons |
| 21 | `m21` Future (needs API) | §11 | G1 role known on load, G2 open cases, G3 reports queue; each marked "Needs API" |
| 22 | `m22` 768 px | — | Sidebar closed (off-canvas), table scrolls sideways |

Each artboard `mNN-…` has `screens/mNN-….png` and `source/mNN-….dc.html`.

## Error codes and copy

| Code | Copy (title · detail) |
| --- | --- |
| `PRIVATE_REVIEW_REQUIRES_ADMIN` | Only platform administrators can review private content. |
| `INVALID_MODERATION_REVIEW_REASON` | Reason field shown inline, "Reason must be 8 to 500 characters.", button "Review with reason" / "Preview with reason" |
| not found (review) | Not found or not reviewable · Check the link or ID. Only published content can be reviewed. |
| `SELF_MODERATION_REVIEW`, `SELF_MODERATION_TOPIC_REVIEW` | You can’t review this content · Another staff member must handle this. |
| `SENIOR_MODERATION_ROLE_REQUIRED` | Senior moderators and administrators only |
| `SELF_OWNED_LINEAGE_PREVIEW`, `SELF_CASE_LINEAGE_PREVIEW`, `SELF_OWNED_LINEAGE_BLOCK`, `SELF_CASE_LINEAGE_BLOCK` | Another staff member must handle this |
| `LINEAGE_ALREADY_BLOCKED` | Part of this lineage is already blocked. Continue in the existing moderation case. |
| `LINEAGE_BLOCK_SCOPE_CHANGED`, `LINEAGE_BLOCK_MEMBERSHIP_CHANGED` | The lineage changed. Refresh the preview and confirm again. · Your reason is kept. |
| `SENIOR_MODERATION_ROLE_REQUIRED_FOR_BLOCK` | You no longer have permission to block lineages. |
| `MODERATION_CASE_NOT_FOUND` | No case with this ID. |
| `MODERATION_CASE_NOT_OPEN` | This case is already closed. |
| `SELF_OPENED_CASE_RESOLUTION` | You opened this case. Another staff member must resolve it. |
| `SELF_OWNED_CASE_RESOLUTION` | This case covers content you wrote. Another staff member must resolve it. |
| `SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION` | Senior moderators and administrators only. |
| `MODERATION_CASE_SCOPE_UNRESOLVABLE` | This case can’t be resolved right now. |
| `CONTENT_PURGE_UNDER_MODERATION` | This content is under moderation. · Resolve the case first. |
| `CONTENT_PURGE_RETAINED_AS_EVIDENCE` | This content is kept as evidence. · Try again after the evidence period ends. |
| `CONTENT_PURGE_PINNED_IN_TOPIC` | This test is part of a published topic. |
| `SELF_OWNED_CONTENT_PURGE` | You wrote this content. Another administrator must delete it. |
| `PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE` | Platform administrators only. |
| `PLATFORM_ROLE_TARGET_NOT_FOUND` | No account with this ID. |
| `PLATFORM_ROLE_REVISION_CONFLICT` | This assignment changed. Reload the list and try again. + Reload |
| `LAST_PLATFORM_ADMIN` | The last platform administrator can’t be removed. · Assign another administrator first. |
| `INVALID_PLATFORM_ROLE_CHANGE`, `INVALID_PLATFORM_ROLE_REVOCATION`, `PLATFORM_ADMIN_REQUIRED` | This role change isn’t allowed. |
| `MODERATION_ROLE_REQUIRED`, `PLATFORM_ADMIN_REQUIRED`, `SENIOR_MODERATION_ROLE_REQUIRED*` mid-session | Banner: Your moderation access changed. Some sections are no longer available. Close the privileged screen, hide content, keep the session. |
| No role at all | Access denied · Your account doesn’t have a moderation role. Ask a platform administrator. + Back to Dash Stack + Sign out |
| Network failure | Couldn’t reach the server · Retrying is safe: nothing is applied twice. + Retry (same idempotency key) |

Copy marked *(proposed)* in the logic map is used as written unless shortened for space; meaning is unchanged.

## Additional copy (approved)

Strings the console needed that the artboards do not draw. Approved as written; the code (`admin-moderation/src/app/`) is the reference, and changes go to both places.

| Where | Copy | Used for |
| --- | --- | --- |
| Shell (`shell/model/navigation.model.ts`) | Skip to main content | Skip link, first focusable element |
| Copy ID button, any screen (`shared/ui/copy-id/copy-feedback.ts`) | Couldn’t copy | Error toast when the clipboard write fails (success stays "Copied") |
| Relative times (`shared/util/relative-time.ts`) | Just now | Under a minute ago, or a future time from clock skew. Shown in Recently opened and the audit log |
| Find content (`content-review/model/find-content-copy.model.ts`) | Clear | Button that empties Recently opened |
| Find content, link field errors | Enter a test or topic link, or an ID. | Field empty |
|  | This isn’t a Dash Stack test, topic or exercise link. | URL that is not a test, topic or exercise link |
|  | IDs are 1 to 128 characters, without spaces. | Bare ID too long or with spaces |
| Test review (`content-review/model/test-review-copy.model.ts`) | {n} in 1 group / {n} in {g} groups | Question count summary |
|  | Part {n} · {title} (Part {n} when the group has no title) | Question group heading |
|  | None | Accepted answers of a typed-answer question or gap when the list is empty |
| Network failure, every screen and dialog (`*-copy.model.ts`) | Retry | Button label under "Couldn’t reach the server" (reads and writes; writes keep the idempotency key) |
| Block dialog (`lineage-moderation/model/lineage-block-copy.model.ts`) | Blocking… | Confirm button while submitting |
| Resolve case (`moderation-cases/model/resolve-case-copy.model.ts`) | Resolving… | Submit button while submitting |
| Permanent deletion (`content-deletion/model/purge-content-copy.model.ts`) | Deleting… | Submit button while submitting |
| Roles (`platform-admin/model/platform-roles-copy.model.ts`) | Assigning… / Changing… / Revoking… | Confirm button while submitting |
|  | Role changed / Role revoked | Receipt titles, next to the drawn "Role assigned" |
|  | Platform administrators only. | Full-card state when the admin role is gone; detail under "This role change isn’t allowed." for `PLATFORM_ADMIN_REQUIRED` |
| Audit log (`platform-admin/model/audit-log-copy.model.ts`) | No audit events yet. | Empty table |
|  | Platform administrators only. | Full-card state when the admin role is gone |
| Shared validators (`shared/util/validators.ts`) | ID must be 1 to 128 characters. | User ID (roles), Case ID (resolve case), target ID (permanent deletion) |
|  | Tick the box to confirm you understand. | Acknowledgement checkbox in the block dialog |

## Interaction rules (§9)

- Every changing action: Reason (8–500 after trim, counter, error under the field) → Alert Dialog confirmation → submitting (spinner, `aria-busy`, form locked) → receipt or error. Destructive buttons are never the first or default action; Cancel comes first and gets initial focus.
- Retry after a network failure reuses the idempotency key; editing the form makes a new key.
- Receipts show IDs, dates and counts from the response and "Copy details". The Case ID after a block is the only way to resolve the case later (§11 G2), so it is shown large with copy and a note.
- Double submit is prevented by disabling the button while submitting.

## Accessibility and layout

- Desktop-first at 1280–1440 px. At 768 px the sidebar is off-canvas (sheet) and opens from the header toggle; tables keep their columns and scroll sideways inside their card (`m22`).
- Visible focus on every control: 2px `ring` outline with 2px offset (see `m02`).
- Real `button`, `a`, `input`, `label`, `table` with `th scope`, `caption` (visually hidden), `role="alert"` for errors, `role="status"` for receipts, toasts and loading, `aria-current="page"` in nav and breadcrumb, `aria-expanded` on accordion triggers, `aria-modal` and `aria-labelledby` on dialogs.
- Text contrast ≥ 4.5:1 in all three drawn themes; status is never colour-only (icon + word).
- IDs use a monospace face and are truncated with an ellipsis in tables; the copy button copies the full ID.

## Not drawn

Anything in §11 outside the Future page; notifications to authors (§11 G8); single-item block (§11 G7); user names or emails (§11 G5: IDs only). Sign-in has no artboard; see "Sign-in" above.
