# Learning redesign: screen spec

Read [`README.md`](./README.md) first: it says how to read the mockups and which token replaces each hex value.

Every screen keeps today's data, actions, validation and routes. The "Changes" lists say what is new in the look or layout compared with the current code. "Keep" lists behaviour that must not change.

Sample content in the mockups (titles, names, counts, dates) is illustrative.

---

## 1. Tests catalog

![Tests catalog](./screens/learning-01-catalog.png)

- Route: `/learning/tests` (the topics catalog `/learning/topics` uses the same layout, with "Topics" copy)
- Source: [`learning-01-catalog.dc.html`](./source/learning-01-catalog.dc.html)
- Code: `views/learning/ui/learning-test-catalog-page.tsx`, `views/learning/ui/learning-topic-catalog-page.tsx`, `widgets/learning/catalog/ui/*` (`learning-catalog`, `catalog-filters`, `catalog-card`, `catalog-results`), `widgets/learning/page-shell/ui/learning-list-page.tsx`

Shows:
- Eyebrow "Learning", title, description "Browse public tests, create your own, or explore tests in a topic."
- Header actions: Browse topics, My tests, Create a topic (outline) and Create a test (primary).
- Filters card: Search (`q`), English level (All levels, A1–C2, No level), Sort (Newest, Most viewed, Title).
- Card grid, `repeat(auto-fill, minmax(280px, 1fr))`, gap 16px. Card: title as a link, description, level pill (or "No level"), "N views", footer button "Open test".
- Pagination.

Changes:
- Page ground tinted, filters grouped in one card.
- Level pill colour by CEFR band: A green, B primary, C purple, "No level" neutral.
- Card footer separated by a divider.

Keep: `catalog-results` states (empty "Try another search or clear the selected filters.", "Clear filters", error "Could not load …", "The catalog changed after this page was opened." with "Go to last page").

## 2. My tests (owned library)

![My tests](./screens/learning-02-my-tests.png)

- Route: `/learning/tests/mine` (and `/learning/topics/mine`)
- Source: [`learning-02-my-tests.dc.html`](./source/learning-02-my-tests.dc.html)
- Code: `views/learning/ui/learning-owned-test-library-page.tsx`, `learning-owned-topic-library-page.tsx`, `widgets/learning/owned-library/ui/*`

Shows: title "My tests", "Manage your standalone tests. Topic exercises are listed with their topic.", actions Browse tests and Create a test. Card: title (or the untitled label), description, visibility pill, Published/Draft pill (from `publishedAt`), level pill if set, views, "Edit test".

Changes: Published is green, Draft is amber; pills as in the catalog.

Keep: signed-out state "Sign in to view and edit the tests you created.", empty state "Create a test to start building your library.", "Your … library changed after this page was opened."

## 3. Test player

![Test player](./screens/learning-03-test-player.png)

- Routes: `/learning/tests/[testId]`, `/learning/topics/[topicId]/exercises/[testId]`
- Source: [`learning-03-test-player.dc.html`](./source/learning-03-test-player.dc.html)
- Code: `features/learning/take-test/ui/*` (`learning-player-session`, `learning-player-content`, `player-content/*`), `entities/learning/ui/learning-source-attribution.tsx`

Shows:
- "Back to topic" (only when opened from a topic), label "Learning test", title, source attribution (author avatar and name), opening validity note.
- Groups: each has a title, shared instruction and shared text / material, then its questions. Question numbers run across groups.
- Question types:
  - single choice: radio cards;
  - multiple choice: checkbox cards, "Select all that apply for question N";
  - text: input "Type your answer";
  - gaps: inline fields inside the prompt; each gap is either a text input or a select ("Choose…"), and one question can mix both;
  - matching: one select per left item ("Choose a match", option "Unanswered").
- Side panel: Submit test, "Unanswered questions will be marked incorrect.", Clear answers; View latest result; guest warning and "Want to sign in?".

Changes:
- Two-column layout from about 900px: questions left, submit panel right. Stacks on narrow screens.
- Options are full-width cards; the selected one gets a primary border and `bg-primary/10`.
- Group shared text in its own bordered block.

Keep: submit button labels and states (`Submitting…`, `Waiting for connection…`, `Retry same submission`), disabled rules, `role='alert'` messages (opening expired, recovery window expired, open error) with their buttons, skeleton "Loading learning test…". These are drawn on screen 8.

## 4. Attempt result

![Attempt result](./screens/learning-04-result.png)

- Route: `/learning/results/[attemptId]`, and the inline result after submit
- Source: [`learning-04-result.dc.html`](./source/learning-04-result.dc.html)
- Code: `features/learning/view-result/ui/learning-result-content.tsx`, `entities/learning/ui/learning-test-result.tsx`, `entities/learning/ui/test-result/*`

Shows:
- "Your result", score as points "earned / max points" plus percentage (`score.earnedPoints`, `score.maxPoints`, `score.percentage`), "Available until …".
- Actions: Take the test again, Back to topic.
- Questions grouped like the player (group title, instruction, material).
- Per question: a points pill; answer lines "Your answer: … · Correct/Incorrect", "Correct answer(s): …", "Accepted answers: …", "No answer"; for gaps and matching, one line per gap or pair; "Explanation: …" when present.

Changes:
- Score shown as a ring with the percentage.
- Points pill per question: green for full, amber for partial, red for zero.

Keep: points-based scoring (gaps and matching score per gap and per pair). Do not show "x of y correct". Keep "Result unavailable" and the result skeleton.

## 5. Topic

![Topic](./screens/learning-05-topic.png)

- Route: `/learning/topics/[topicId]`
- Source: [`learning-05-topic.dc.html`](./source/learning-05-topic.dc.html)
- Code: `features/learning/study-topic/ui/learning-topic-page.tsx`, `entities/learning/ui/learning-topic-materials.tsx`, `learning-topic-figure.tsx`

Shows:
- Level pill, "Learning topic", title, description, "Edit topic" (author only).
- Tabs "Exercises" and "Materials" (`aria-label='Topic sections'`).
- Exercise card: title (or "Exercise N"), description; "Start exercise" when AVAILABLE, disabled "Temporarily unavailable" when RESTRICTED.
- Materials: headings level 1–3, paragraphs with bold, italic, underline and links, bulleted and numbered lists (nested), quotes, figures with caption.

Changes: tabs as a segmented control; materials in a readable card (`max-w-prose`-like line length).

Keep: there is no per-learner progress on exercises in the API, so show none. Keep the empty texts "There are no exercises for this topic yet." and "There are no materials for this topic yet.".

## 6. Test editor

![Test editor](./screens/learning-06-test-editor.png)

- Routes: `/learning/tests/new`, `/learning/tests/[testId]/edit`
- Source: [`learning-06-test-editor.dc.html`](./source/learning-06-test-editor.dc.html)
- Code: `features/learning/edit-test/ui/*` (`learning-editor-form`, `learning-metadata-fields`, `learning-groups-editor`, `learning-question-editor`, `learning-question-editor-fields/*`), `entities/learning/ui/learning-visibility-control.tsx`

Shows:
- "Learning test · draft", "Edit test", Save draft.
- Test details: Title, Description. A test has no level or visibility field here.
- Group card: header with group counter and Move group up/down, Duplicate group, Remove group; Group title; Shared instruction; Shared text / material.
- Question block: number, type select (Single choice, Multiple choice, Text answer, Fill in the gaps, Matching pairs); Move up/down, Duplicate, Remove question; Question prompt; type-specific fields; "Explanation after submission".
  - Single / multiple choice: "Answer options. Select the radio button for the correct answer." or "Select every correct answer."; options with move up/down/remove; Add option.
  - Text: Accepted answers and "Add accepted answer".
  - Gaps: prompt with gap chips, "Insert gap"; per gap a mode toggle "Type an answer" / "Choose an option"; accepted answers, or options with the correct one.
  - Matching: Left items, Right items, Correct pairs (one select per left item, "Unassigned").
- Add question, Add group.
- Side panel "Publish and access": "Complete these items before publishing" list, "Publishing uses the last saved version.", "Publish saved version", visibility select with "Set visibility".

Changes:
- Group header tinted; each question separated by a divider inside the group card.
- Publish panel sticks to the right on wide screens.

Keep: limits (2–10 options, 1–20 gaps, 2–20 pairs, 20 groups, 100 questions), the type change confirmation texts, "This draft changed elsewhere" with "Load latest draft", "Draft access unavailable" with "Check access and reload", "Draft unavailable · Only the test author can change its draft.". The issue text drawn in the mockup is a sample; the real list comes from `validate-learning-publication.ts`.

## 7. Topic editor

![Topic editor](./screens/learning-07-topic-editor.png)

- Routes: `/learning/topics/new`, `/learning/topics/[topicId]/edit`
- Source: [`learning-07-topic-editor.dc.html`](./source/learning-07-topic-editor.dc.html)
- Code: `widgets/learning/topic-editor/ui/learning-topic-editor-form.tsx`, `features/learning/edit-topic/ui/*`, `features/learning/delete-topic/ui/*`

Shows:
- Banner "This draft changed elsewhere" with "Load latest draft".
- "Learning topic · draft", "Edit topic", Save draft.
- Topic details: Title, Description, English level (Not specified, A1–C2).
- Learning materials: block list with heading level select, paragraph, lists, quote, image (upload, caption, replace; at most 50 images); inline formatting bold, italic, underline, link; "Add heading", "Add paragraph", "Add bulleted list", "Add numbered list", "Add quote", "Add image".
- Exercises: "Add exercise" (opens the picker on screen 8), pending copy notice "Copying exercise…" / "Retry pending copy".
- Exercise rows: move up/down, title, status pill and actions:
  - Available, published: Edit exercise, Remove from draft;
  - Available, never-published copy: Edit exercise, Keep private, Delete copy;
  - Pending removal: Restore to draft;
  - Restricted copy: Delete restricted test;
  - Deleted: no actions.
- Side: Publish topic, visibility select with "Set visibility", "Delete topic…".

Keep: statuses and labels from `learning-topic-exercise.ts` (`Available`, `Restricted`, `Deleted`, `Pending removal`, `Pending removal · Restricted`), the confirmation copy for each removal, "Retry removal", "Draft access unavailable", "Checking access…".

## 8. States and dialogs

![States and dialogs](./screens/learning-08-states-and-dialogs.png)

- Source: [`learning-08-states-and-dialogs.dc.html`](./source/learning-08-states-and-dialogs.dc.html)

Shows:
- Signed-out library state.
- Submit button states: default, Submitting…, Waiting for connection… (with "The submission will continue when the connection returns."), Retry same submission.
- Attempt alerts: "This opening expired after 24 hours." and "The result recovery window expired." with "Open a new attempt"; an open error with "Retry opening".
- "This result has expired" with "Take the test again".
- "Draft access unavailable" with "Check access and reload".
- Empty library with Create a test / Browse tests.
- Skeleton card.
- Dialog "Delete this topic?": radio choice "Keep exercises private in my library" / "Delete the topic exercises too", "Unsaved changes to this topic will be discarded.", Cancel / Delete topic.
- Dialog "Remove exercise from the draft?" with its description.
- Page states: Session unavailable; Test unavailable / Topic unavailable; catalog changed with "Go to last page" and "Clear filters".
- Picker "Add an exercise": Search tests (placeholder "Title or description"), English level, Sort by; rows with title, description (or "No description"), summary "Your test · Current draft · B1" / "Public test · Published version · No level", button "Add exercise", pending state "Copying exercise…".

Code: `features/learning/delete-topic/ui/*`, `features/learning/edit-topic/ui/copy-source/*`, `widgets/learning/page-shell/ui/*`, `entities/learning/ui/learning-sign-in-state.tsx`, `learning-confirmation-dialog.tsx`.

---

## Not drawn

- Moderation and platform roles (block lineage, moderation cases, role management, audit): the backend has them, the frontend has no UI.
- Topics catalog and My topics: same layout as screens 1 and 2.
- Dark mode and the Indigo / Teal palettes: they come from tokens; see the sidebar mockups for how the same component looks in each.
