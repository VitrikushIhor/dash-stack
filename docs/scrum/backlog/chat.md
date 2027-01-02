# Backlog: Chat and partner search

Implementation backlog for finding a conversation partner, one to one chats, group chats and moderation of chat reports. The work is split into **epics → features (`[FEAT]`) and tech tasks (`[TECH]`)**, following [`templates/`](../templates) and the [card guide](../card-guide.md).

- **Audience:** the implementing agent and the reviewer.
- **Status:** approved on 2026-12-31, in progress. Take the epics in order.
- **Estimates:** story points are first estimates, to be confirmed at sprint planning.

---

## 0. Read before taking any card

### 0.1 Sources of truth

| What | Where |
|---|---|
| Look, copy, error texts, interaction and a11y rules | [`design-system/chat/README.md`](../../design-system/chat/README.md), `chat/screens/cNN-*.png`, `chat/source/cNN-*.dc.html` |
| Data model and API contract | §0.5 and §0.6 below |
| Architecture and rules of the .NET service | [`docs/social-chat/ARCHITECTURE.md`](../../social-chat/ARCHITECTURE.md) |
| Moderation console architecture | [`docs/admin-moderation/ARCHITECTURE.md`](../../admin-moderation/ARCHITECTURE.md) |
| Moderation console design | [`design-system/moderation/README.md`](../../design-system/moderation/README.md) |
| Session protocol of the main app | [ADR-0001](../../adr/0001-auth-session-protocol.md) |
| Main app look, tokens and header | [`design-system/redesign/README.md`](../../design-system/redesign/README.md) |

### 0.2 Decisions

Confirmed by the product owner on 2026-12-25:

| Question | Decision | Cards |
|---|---|---|
| Can you write to anyone? | No. First a request; the chat opens after the other person accepts | CH-B5, CH-F4 |
| What is in the first version? | Text chats, one to one and in groups. Voice, calls and corrections come later | all |
| Is there an age check or age separation? | Not in the first version. Planned for later, see L1 | L1 |
| How do people find each other? | A "Native speakers / All" filter and a separate language filter. "All" shows native speakers and people who learn the language | CH-B4, CH-F3 |

Confirmed by the product owner on 2026-12-31:

| Question | Decision | Cards |
|---|---|---|
| Which stack? | A separate .NET service. The owner wants to work with .NET; a NestJS module was considered and rejected | CH-B1, CH-B2 |
| Who can join a group? | Groups are private and not in search. Only the owner invites, and only people they already have a one to one chat with. The invited person accepts or declines | CH-B14, CH-F10 |
| How big is a group, and what does a new member see? | Up to 50 people. A new member sees messages from the moment they join | CH-B14, CH-B15 |
| What happens when the owner leaves? | The member who has been in the group longest becomes the owner | CH-B14, CH-F11 |
| What about a blocked person in a shared group? | Nobody is removed. Their messages are collapsed for the person who blocked them | CH-B10, CH-F7 |
| What happens to messages when an account is deleted? | The text is erased and "Deleted account" stays. Evidence in reports stays until the case is closed | CH-B12 |
| Who handles chat reports? | Every moderation role: Moderator, Senior, Admin | CH-B13, CH-F9 |
| How long can chat be turned off? | 1, 7, 14 or 30 days, or permanently | CH-B13, CH-F9, CH-F12 |
| How are reports grouped? | One open case per reported person. New reports from anyone join it | CH-B10, CH-B13 |
| What can a person with chat turned off still do? | Read, decline, leave, block and report. Not write, send or accept requests, create groups or accept invites | CH-B13, CH-F12 |
| Can a moderator end a restriction early? | Yes, also a permanent one, with a reason. Every moderation role can do it | CH-B13, CH-F9, CH-F12 |
| How many languages are in a profile? | One to three native languages and one language to learn | CH-B3, CH-F2 |
| How many interests are there? | A fixed list of 20 (§0.5), a person chooses up to 8 | CH-B3, CH-F2 |
| What does the level filter mean? | The level of learners in the selected language. It works only in "All"; for native speakers it is disabled | CH-B4, CH-F3 |

### 0.3 What the code has today

Checked on `dev` at `48ac6deb`. There is no chat, friends, .NET, Redis or Kafka in the repository.

| Today | What it means for chat |
|---|---|
| The access JWT is signed with a shared HS256 secret and lives in an HttpOnly cookie | The browser cannot pass it to SignalR, and giving the secret to a second service is unsafe. A separate short token with an asymmetric signature is needed (CH-B2) |
| Every request checks that the session is active (ADR-0001) | `social-chat` does not read the session table. After sign-out, chat access ends within 5 minutes, not at once. A new ADR records this |
| An account has a name, avatar, bio and date of birth | Languages, levels and interests do not exist. They live in `social-chat` (CH-B3) |
| Account deletion runs in one transaction in the core database | It cannot reach another database, so an outbox is needed (CH-B12) |
| There is an Angular moderation console with roles | Chat reports go there; no new admin app (CH-F9) |
| There is a `/api/proxy` route handler, `SiteHeader`, themes and design tokens | The chat frontend lives in the same Next.js app and reuses them |

### 0.4 Architecture rules

1. **Separate service.** `social-chat` is ASP.NET Core on .NET 10 with SignalR. It has its own database `social_chat` on the same PostgreSQL server and no access to the core database.
2. **`seq` orders messages.** Every message has a number inside its conversation. The client sees a gap and reads the missing messages through REST, so a lost connection loses nothing.
3. **Sending twice is safe.** The client creates `clientMessageId`; the same ID never makes two messages.
4. **WebSocket only, without negotiation**, so several instances [do not need sticky sessions](https://learn.microsoft.com/aspnet/core/signalr/scale).
5. **Token in the query string.** A browser [cannot set a header for a WebSocket](https://learn.microsoft.com/aspnet/core/signalr/authn-and-authz). The token therefore lives 5 minutes, and `access_token` is removed from logs.
6. **Redis from CH5, Kafka later.** One instance does not need Redis. One deletion event needs only an outbox and HTTP.

### 0.5 Data model (`social_chat`)

| Table | Main fields | Constraints |
|---|---|---|
| `profiles` | `user_id`, `display_name`, `avatar_key`, `about`, `time_zone`, `is_discoverable`, `shows_presence`, `last_active_at` | PK `user_id`; name up to 80 characters, `about` up to 300, `avatar_key` is a storage key |
| `profile_languages` | `user_id`, `language`, `kind` (NATIVE, LEARNING), `position`, `level` (A1–C2) | PK `user_id, language`; `level` only for LEARNING; unique `user_id, kind, position` with positions 1 to 3 for NATIVE and only 1 for LEARNING |
| `profile_interests` | `user_id`, `interest`, `position` | PK `user_id, interest`; unique `user_id, position` with positions 1 to 8; from a fixed list |
| `chat_requests` | `id`, `sender_id`, `recipient_id`, `user_low_id`, `user_high_id`, `intro`, `status` (PENDING, ACCEPTED, DECLINED, CANCELLED, EXPIRED), `created_at`, `expires_at`, `conversation_id` | One PENDING per pair of people, in either direction; `intro` 10 to 300 characters; `expires_at` is 14 days after `created_at`; `conversation_id` is unique and only for ACCEPTED; deleted with the profile of either person |
| `conversations` | `id`, `kind` (DIRECT, GROUP), `title`, `user_low_id`, `user_high_id`, `last_seq`, `last_message_at`, `created_at` | DIRECT: unique pair with the smaller ID first, no `title`. GROUP: the opposite, with a `title` of 3 to 60 characters. `last_message_at` is null exactly when `last_seq` is 0 |
| `conversation_members` | `conversation_id`, `user_id`, `kind`, `role` (OWNER, MEMBER), `joined_seq`, `joined_at`, `last_read_seq` | PK `conversation_id, user_id`; at most one OWNER per conversation, only MEMBER in DIRECT. `kind` is a copy from the conversation for this check. The code makes sure that a group has an owner and that DIRECT has exactly its two people |
| `group_invites` | `id`, `conversation_id`, `inviter_id`, `invitee_id`, `status` (as in `chat_requests`), `created_at`, `expires_at` | One PENDING per person and group; `expires_at` is 14 days after `created_at`; deleted with the group and with the profile of the invited person |
| `group_actions` | `id`, `user_id`, `action` (CREATE, INVITE), `created_at` | What the daily limits of groups count |
| `messages` | `id`, `conversation_id`, `seq`, `kind` (TEXT, SYSTEM), `sender_id`, `client_message_id`, `body`, `event` (CREATED, JOINED, LEFT, REMOVED, RENAMED, OWNER_CHANGED), `subject_id`, `created_at` | Unique `conversation_id, seq` and `conversation_id, sender_id, client_message_id`; `seq` from 1; `body` 1 to 2000 characters; `sender_id` always for TEXT, `client_message_id` (a UUID) never for SYSTEM. `event` only for SYSTEM, then with `sender_id`, and with a `body` only for RENAMED; `subject_id` exactly for REMOVED and OWNER_CHANGED, never equal to `sender_id` |
| `blocks` | `blocker_id`, `blocked_id`, `created_at` | PK `blocker_id, blocked_id` |
| `report_cases` | `id`, `target_user_id`, `status` (NEW, IN_REVIEW, CLOSED), `decision`, `decision_reason`, `closed_by`, `closed_at`, `decision_key`, `version` | One case that is not CLOSED per `target_user_id` |
| `reports` | `id`, `case_id`, `reporter_id`, `reason`, `source` (PROFILE, REQUEST, CHAT, GROUP_MESSAGE), `details`, `evidence` | `evidence` is a copy of the messages at the time of the report |
| `chat_restrictions` | `id`, `user_id`, `case_id`, `kind` (WARNING, TIMED, PERMANENT), `reason`, `ends_at`, `acknowledged_at`, `lifted_at`, `lifted_by`, `lift_reason` | `ends_at` only for TIMED; the `lifted_*` fields are set together, never for WARNING |
| `moderation_audit` | `id`, `actor_id`, `case_id`, `action`, `created_at` | Append only |
| `data_protection_keys` | `id`, `friendly_name`, `xml` | Written by ASP.NET Core: the keys that encrypt search cursors, the same for every instance |

Interests: ANIMALS, ART, BOOKS, COOKING, CULTURE, FAMILY, FASHION, FILMS, GAMES, HEALTH, HISTORY, MUSIC, NATURE, PHOTOGRAPHY, SCIENCE, SPORT, TECHNOLOGY, THEATRE, TRAVEL, WORK. Languages are the 183 current ISO 639-1 codes. The client shows the English names.

- `avatar_key` is the storage key of an image in core-api, such as `images/123.webp`, not an address: other people's browsers load it. The client builds the address like for the avatar of an account. An account created with Google can have an external address instead of a key; it is not accepted, so the client sends no avatar.
- Texts are saved without spaces around them. A character is one Unicode code point, the same in the service, in PostgreSQL and in OpenAPI: `[...text].length` in JavaScript, not `text.length`. A composed emoji, such as a family, counts as several.
- A name cannot have hidden characters, line breaks or characters that turn the direction of the text. `about` can have line breaks. Text that looks empty counts as empty.
- `last_active_at` moves when a person saves their profile, or when they read it or search for partners more than an hour after the last activity. It is never in a response: other people see a range.
- The range counts calendar days in UTC: `TODAY`, `THIS_WEEK` (the 6 days before today) or `EARLIER`. With "the last 24 hours" the moment of the change would give away the exact time.
- A request is over at `expires_at`, without a background job: a PENDING row after that moment counts as EXPIRED everywhere. The row itself becomes EXPIRED when the next request of the pair is sent.
- Everything that changes the requests or the chat of two people takes one PostgreSQL advisory lock for the pair, so parallel calls follow one another. Sending a request first takes a lock for the sender, because the daily limit is about requests to different people. The two kinds of locks have separate number spaces in PostgreSQL, and the order is always the same, so there is no deadlock.
- The daily limit counts the rows of `chat_requests` by `sender_id` and `created_at`, in any state. A request that disappears with a deleted profile does not count any more.
- The first message of a DIRECT chat is `intro` of the ACCEPTED request: from its sender, `seq` 1, without `client_message_id`, with `created_at` of the conversation as its time. Accepting saves it in the same transaction. A chat that is older than CH-B7 and whose request is already deleted has no messages.
- `last_seq` and `last_message_at` belong to the newest message. Who adds a message moves both in the same transaction and takes the next `seq` while the row of the conversation is locked. So `seq` has no gaps, and nobody can read a message before the one in front of it is saved.
- `last_read_seq` is the last message that a member has read. It only grows and never passes `last_seq`. A new DIRECT chat starts with 1 for both: one person wrote the introduction, and the other read it to accept. Sending does not move the mark of the sender, because a message that arrived just before can still be unseen.
- Unread are the TEXT messages of other people after both `last_read_seq` and `joined_seq`. My own and SYSTEM messages never count, also between unread ones. A message with an erased text counts like any other.
- `created_at` of a message is never before the one in front of it: when the clock of an instance is behind, the message gets the time of the last one. So `last_message_at` never goes back.
- `body` is null when the text was erased with the account of the sender (CH-B12); `sender_id` stays.
- `joined_seq` is `last_seq` at the moment of joining, and `joined_at` grows with every new member of a group, also when the clock of an instance is behind. Both are set while the row of the conversation is locked. The member with the earliest `joined_at` has been in the group longest, so there are never two. Who leaves and joins again is the last in line.
- A group invite is over at `expires_at`, like a request: the row becomes EXPIRED when the person is invited again. A DECLINED row keeps its place in the group until then. CANCELLED is not used yet: withdrawing an invite has no path in §0.6.
- `group_actions` has one row for a new group and one for every invite, also for those sent with a new group. It does not name the group, so deleting a group, a decline or anything else gives no attempt back. Rows older than 24 hours are deleted when the same person creates or invites again.
- A SYSTEM message says what happened in a group: `event`, `sender_id` (who did it) and `subject_id` (the other person: who was REMOVED, or the new owner for OWNER_CHANGED, where `sender_id` is the old owner who left). It has IDs and never names of people, because an account can be deleted.
- RENAMED keeps the new name of the group in `body`, because the design shows it and a later name must not change an old message. A person wrote it, so it follows the rules of a text: never in logs, and erased with the texts of its `sender_id` (CH-B12).
- A SYSTEM message is saved in the same transaction as the change, while the row of the conversation is locked, and moves `last_seq` and `last_message_at` like a text. A change that did not happen has none: the same name again, a repeat, an error. An invite and a decline have none either, because members do not learn about them.
- CREATED is the first message of a new group. Groups that are older than CH-B15 do not have it. JOINED comes after joining, so the new member sees it as their first message: its `seq` is `joined_seq` + 1. When the owner leaves, LEFT comes first and OWNER_CHANGED after it. When the last member leaves, the group is deleted and nothing is said.
- A SYSTEM message without `event` can exist only when the migration of CH-B15 was taken back and applied again. The places stay, so `seq` has no gaps, but nobody knows what the messages said.

### 0.6 API contract

The browser calls these paths through `/api/social/*` in Next.js. Lists use cursor pagination.

| Method and path | Purpose |
|---|---|
| `GET`, `PUT /v1/me/profile` | My language profile |
| `GET /v1/me/counters` | Unread messages, open requests, open group invites |
| `GET /v1/me/restriction`, `POST /v1/me/restriction/acknowledge` | Warning or turned off chat; "I understand" |
| `GET /v1/partners` | Search with `speakers`, `language`, `level`, `interest`, `cursor` |
| `GET /v1/partners/{userId}` | One partner from the search: public profile, activity, mutual match |
| `POST /v1/requests` | Send a request |
| `GET /v1/requests?box=incoming\|outgoing` | Received or sent requests |
| `POST /v1/requests/{id}/accept`, `/decline`, `/cancel` | Answer or cancel |
| `GET /v1/conversations?kind=` | Chats with the last message and unread count (from CH-B9); optional DIRECT or GROUP |
| `GET /v1/conversations/{id}` | One chat, the same as in the list |
| `GET /v1/conversations/{id}/messages` | History: `beforeSeq` for older, `afterSeq` for missed |
| `POST /v1/groups`, `PATCH /v1/groups/{id}` | Create a group or rename it |
| `GET /v1/groups/{id}/members` | Members and roles |
| `DELETE /v1/groups/{id}/members/{userId}` | Remove a member; with your own ID, leave |
| `GET`, `POST /v1/groups/{id}/invites` | Open invites (owner only); invite partners |
| `GET /v1/group-invites` | My invites to groups |
| `POST /v1/group-invites/{id}/accept`, `/decline` | Join or decline |
| `GET /v1/blocks`, `PUT`, `DELETE /v1/blocks/{userId}` | People I blocked; block; unblock |
| `POST /v1/reports` | Report a profile, request, chat or group message |
| `GET /v1/moderation/cases?status=&reason=` | Queue of report cases |
| `GET /v1/moderation/cases/{id}` | Case with evidence, comments and earlier restrictions |
| `POST /v1/moderation/cases/{id}/decision` | Close a case with a decision and a reason. Needs an `Idempotency-Key` header |
| `GET /v1/moderation/counters` | Number of open cases (NEW and IN_REVIEW) for the sidebar |
| `POST /v1/moderation/restrictions/{id}/lift` | End a restriction early, with a reason |

Hub `/hubs/chat`:

| Direction | Name | Data |
|---|---|---|
| Client → server | `Ping` | `text`; returns `text`, `userId` and `platformRole` (or null). For checking the connection |
| Client → server | `SendMessage` | One object `{ conversationId, clientMessageId, body }`; returns `{ message, error }`, see "Sending messages" below |
| Client → server | `MarkRead` | One object `{ conversationId, seq }`; returns `{ lastReadSeq, error }`, see "Read state" below |
| Client → server | `SetTyping` | `conversationId`, `isTyping` |
| Server → client | `MessageCreated` | Message with `seq` |
| Server → client | `ReadUpdated` | `conversationId`, `userId`, `seq` |
| Server → client | `ReadCountsUpdated` | `conversationId`, `readCounts`; only to the author of the messages, see "Read state" below |
| Server → client | `RequestReceived`, `RequestAccepted` | Request; an accepted one also has `conversationId` |
| Server → client | `GroupInviteReceived` | Invite, the same as in `GET /v1/group-invites` |
| Server → client | `GroupUpdated`, `GroupMembershipChanged` | The new name, or who came or went, see "Groups" below |
| Server → client | `PresenceChanged`, `TypingChanged` | `userId` and the new state |
| Server → client | `RestrictionChanged` | Warning, turned off chat, or its end |

Error codes: `UNAUTHENTICATED` (`401`, no valid token), `VALIDATION_FAILED`, `PROFILE_REQUIRED`, `NOT_FOUND`, `NOT_ALLOWED`, `ALREADY_PENDING`, `NO_LONGER_ACTIVE`, `RATE_LIMITED`, `GROUP_FULL`, `CHAT_DISABLED`, `SELF_MODERATION`, `CASE_CLOSED`, `INTERNAL_ERROR`. The design README maps them to copy, except `UNAUTHENTICATED`: there the client gets a new token.

- `VALIDATION_FAILED` (`400`) names every wrong field once: `"errors": [{ "field": "learningLanguage", "reason": "SAME_AS_NATIVE" }]`. `field` is the property name in the request. `reason` is `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `TOO_MANY`, `DUPLICATE`, `NOT_SUPPORTED` or `SAME_AS_NATIVE`; a card adds a reason when it needs one. `errors` is empty when the request cannot be read: not JSON, a value of the wrong JSON type, more than 64 KB (`413`), or another content type or charset than UTF-8 (`415`). That is an error in the client, not in the form.
- `PROFILE_REQUIRED` (`404`) means that I have no language profile yet. `GET /v1/me/profile` also returns it, so the client can tell it from a wrong path or method (`NOT_FOUND`, `404` or `405`).
- `INTERNAL_ERROR` (`500`) is every unexpected error.
- `NOT_ALLOWED` is `403`; `ALREADY_PENDING`, `NO_LONGER_ACTIVE` and `GROUP_FULL` are `409`.
- `RATE_LIMITED` (`429`) has `nextAttemptAt`: the time in UTC when the same call works again, rounded up to a millisecond. The header `Retry-After` has the same in seconds, rounded up, so a retry after it is never too early. For a daily limit of groups it also has `limitedAction`: `CREATE` or `INVITE`.

Limits, each for one person. The values are the defaults of the settings in [`social-chat/README.md`](../../../social-chat/README.md#limits):

| What | Limit | Counted |
|---|---|---|
| New requests | 10 in any 24 hours | In the database, so a restart or another instance changes nothing. Cancelled, declined and expired requests count, failed attempts do not |
| Calls of `POST /v1/requests` | 15 in any minute | In memory |
| Calls of `GET /v1/partners` | 60 in any minute; every page is one search | In memory |
| Calls of `PUT /v1/me/profile` | 10 in any minute | In memory |
| Calls of `SendMessage` | 20 in any 10 seconds | In memory |
| New groups | 5 in any 24 hours | In the database, also groups that are deleted |
| Invites to groups | 30 in any 24 hours | In the database, whatever happened to them later |
| Calls that create or rename a group, invite, remove or leave | 15 in any minute together | In memory |

- A limit of a minute counts every call, also one that fails or reaches the daily limit, but not the calls that it rejects itself and not a body with a wrong content type (`415`). It is checked right after sign-in, before every other error, so such a call does not use the database.
- No person reaches the limits of a minute for sending and saving by hand. They stop a script from taking the whole connection pool: parallel calls of one person wait for the same lock, each with its own connection, and each limit is below the 20 connections. 60 searches at once can still fill the pool for a moment; making them cheaper is CH-B16. So can 20 messages at once to one chat, until each of them is saved.
- "In memory" means per instance. One instance is planned until CH5; with more, a person gets the limit on each of them. A restart starts from zero.

Requests:

- A request in a list, in the answer to sending (`201`) and in hub events is `{ id, box, partner, intro, sentAt, expiresAt }`. `partner` is the public profile of the other person, `box` is `INCOMING` or `OUTGOING` from my side. `RequestAccepted` also has `conversationId`.
- Lists have only open requests, the newest first, in pages of 20: `{ items, nextCursor, totalCount }`. `totalCount` is for the tabs. Without a profile the lists are empty and the counters are 0.
- `POST /v1/requests` has `recipientId` and `intro`. My own ID is `NOT_SUPPORTED`, a short text is `TOO_SHORT`. Errors in this order: `VALIDATION_FAILED`, `PROFILE_REQUIRED`, `NOT_FOUND`, `NOT_ALLOWED` for a chat that exists, `ALREADY_PENDING`, `NOT_ALLOWED` during the wait, `RATE_LIMITED` for the daily limit. The daily limit is last, so at the limit every other answer stays the same, and only a request that would be created gets `RATE_LIMITED`.
- `ALREADY_PENDING` has `box`: `INCOMING` when the other person asked first (the copy in `c20`), `OUTGOING` when I already asked. The service never accepts by itself.
- `NOT_ALLOWED` on sending means that we already have a chat, or that I sent this person a request less than 30 days ago. The client reads the partner again: with a `conversationId` it opens the chat, otherwise `nextRequestAt` says when I can ask again.
- `NO_LONGER_ACTIVE` has `state`: `ACCEPTED`, `DECLINED`, `CANCELLED` or `EXPIRED`. Only the person who declined can get `DECLINED`.
- Accepting returns `{ conversationId }`, declining and cancelling return `204`. The same answer twice is fine. The wrong side of a request (the sender accepts or declines, the recipient cancels) gets `NOT_ALLOWED`. Anyone else gets `NOT_FOUND`, also a person without a profile.
- The sender never learns about a decline. For them the request stays open, can be cancelled and expires after 14 days, and the wait of 30 days counts from sending, whatever the answer was. Only one thing can hint at it: the person who declined may send their own request while mine still looks open. Then I see both.
- A request makes the two people visible to each other for 30 days after it was sent, in any state, also with a hidden profile. So hiding cannot show a decline, and the recipient of an expired request can open the profile of the sender. A chat does it for good.
- `GET /v1/me/counters` is `{ openRequests, unreadMessages, openGroupInvites }`: received requests that wait for my answer, the total in "Read state" below, and invites to groups that wait for my answer.
- `RequestReceived` goes to the recipient, `RequestAccepted` to the sender, to every open tab, after the change is saved. An event can get lost; the lists are the truth.

Conversations:

- A chat is `{ id, kind, title, partner, group, lastMessage, updatedAt, unreadCount, lastReadSeq, partnerLastReadSeq }`. `partner` is the public profile of the other person of a DIRECT chat, also a hidden one; null means "Deleted account". A GROUP has `title`, no `partner`, and `group` with `{ memberCount, role, lastMessagePeople }`, where `role` is mine and `lastMessagePeople` are the people in `lastMessage`, as `people` in the history; `group` is null for DIRECT. The last three fields are in "Read state" below.
- A message is `{ id, conversationId, seq, kind, senderId, clientMessageId, body, createdAt, event, subjectId }`, the same in the list, in the history and in `MessageCreated`. `event` and `subjectId` are null for a TEXT, see "Messages in a group" below. `lastMessage` has the whole text, the client shortens it. It is null in a chat without messages. `clientMessageId` lets the sender find a message that was saved although the answer got lost; it is null for the introduction. `body` is null for a deleted text.
- The list has pages of 20: `{ items, nextCursor }`. Order: `updatedAt`, the later first, then the greater ID. `updatedAt` is the time of the last message, or of the creation without one. The cursor works only for the same person and the same `kind`.
- A chat that gets a message while I read the pages moves to the first page. So it is never in two pages, no other chat gets lost, and the client finds it by the event or by reading the first page again.
- `GET /v1/conversations/{id}` is for a direct link and for an event about a chat that is not loaded yet.
- History is `{ items, hasMore, people, readCounts }` in pages of 50, always the oldest message first. `beforeSeq` gives the messages just before it, `afterSeq` the ones just after it, and without both I get the newest ones. `hasMore` is about the direction of reading: newer messages with `afterSeq`, older ones otherwise. `people` and `readCounts` are for a GROUP and empty for DIRECT.
- To catch up, send the greatest `seq` that I have as `afterSeq` and repeat with the last one of the page while `hasMore` is true. `afterSeq=0` starts at the first message. An empty page is not an error.
- Both parameters together are `NOT_SUPPORTED` for both fields, and so is a value that is not a whole number from 0. An empty parameter counts as missing. Wrong parameters are reported before `NOT_FOUND`.
- A person who is not a member, an unknown ID and a malformed ID get the same `NOT_FOUND`. A member never gets messages up to their `joined_seq`, also not as `lastMessage`.

Sending messages:

- `SendMessage` returns `{ message, error }`, and one of them is null. `message` is the saved message as above. `error` is `{ code, errors, nextAttemptAt }` with the codes of REST: `errors` is the list of `VALIDATION_FAILED` (otherwise empty), `nextAttemptAt` is only for `RATE_LIMITED` (otherwise null). It is an answer and not an exception, because SignalR hides the text of exceptions.
- When the call itself fails (`invoke` rejects), the client does not know whether the message was saved: the connection was lost, the service had an unexpected error, or the argument could not be read. It sends the message again with the same `clientMessageId`, only a few times by itself and then when the person asks.
- A text with half of a surrogate pair, such as a cut emoji (`\ud800`), is an argument that cannot be read, so sending it again never works. The client checks `isWellFormed()` or uses `toWellFormed()` before it sends.
- `clientMessageId` is a new UUID for every message, written with hyphens. A repeat in the same chat returns the first message and sends no event, also when the text is different: the first text stays. To send another text, take a new ID. The same ID in another chat or from another person is another message. When the saved message is older than my `joined_seq`, because I left the group and joined again, the answer is `VALIDATION_FAILED` with `clientMessageId` `DUPLICATE`: take a new ID.
- `body` has 1 to 2000 characters after trimming, with the rules for `about`. It is plain text: the service changes nothing else and the client never shows it as HTML.
- A call can have 32 KB. The longest text fits; a larger call closes the connection, so the client checks the length first.
- Errors in this order: `VALIDATION_FAILED`, `RATE_LIMITED`, `NOT_FOUND`. `NOT_FOUND` is the same for a person who is not a member and for an unknown, malformed or missing `conversationId`.
- The limit counts every call with a correct text, also a repeat and a `NOT_FOUND`. Above it, a repeat of a saved message still returns the message, at most 20 times in 10 seconds. So a client that lost an answer gets it, and a repeat is no way around the limit.
- `MessageCreated` goes to every open tab of every member after the message is saved, also to the tab that sent it, there before or after the answer. The client puts messages together by `id` and finds its own unsent one by `clientMessageId`.
- Events can come in another order than `seq`, and an event can get lost. The client sorts by `seq` and reads a gap with `afterSeq`. Until CH-B11 an event reaches only the tabs on the instance that saved the message.
- A lost event of the last message leaves no gap to notice, and the repeat of its sender sends no event. So the client reads `afterSeq` of the last `seq` that it has after every connect, also the one after the token expires, and when the tab becomes visible again. It connects first and reads second: then a message that arrives in between comes as an event.
- A message is saved also when the tab closes before the answer.

Read state:

- `lastReadSeq` is my mark. The "New messages" line stands before the first TEXT message of another person after it. Keep the value from the moment when the chat was opened, because marking moves it.
- `partnerLastReadSeq` is the mark of the other person in a DIRECT chat: my message is Read when its `seq` is not greater, otherwise Sent. It is null for a GROUP, which has `readCounts` instead, and in a DIRECT chat whose partner is not a member.
- `unreadCount` stops at 100, so nobody reads a whole chat. 100 means 100 or more, and the client shows "99+" from 100.
- `unreadMessages` in the counters is the sum of `unreadCount` of all my chats, also those on other pages of the list. The header shows it, also as "99+" from 100. The client does not calculate it. It reads the counters when the page loads, after every connect, when the tab becomes visible, and after a `MessageCreated` of another person or its own `ReadUpdated`, at most once a second.
- `MarkRead` marks everything up to `seq` as read. A `seq` after the last message counts as the last one, and a mark that is already further stays. `lastReadSeq` in the answer is the mark after the call, so it can differ from `seq`.
- Errors in this order: `VALIDATION_FAILED` for a missing `seq` (`REQUIRED`) or one below 0 (`NOT_SUPPORTED`), then `NOT_FOUND`, the same as for `SendMessage`. A `seq` that is not a whole number is an argument that cannot be read.
- The client sends the greatest `seq` that was on the screen while the tab was visible, only when it is greater than `lastReadSeq`, and at most once a second for a chat, with the last value at the end.
- A call can get lost with the connection, and there may be no next one when the last message is already on the screen. So the client never treats its own value as saved. After every connect it reads the chat, and when the greatest `seq` on the screen is greater than the returned `lastReadSeq`, it sends `MarkRead` again.
- `MarkRead` has no limit. Only a call that moves the mark writes and sends an event, so a person never causes more of them than the chat has messages, and `SendMessage` has a limit. Any other call is two short reads.
- `ReadUpdated` is `{ conversationId, userId, seq }`. It goes out after the mark is saved and only when it moved: to all my tabs, also the one that called, and in a DIRECT chat to all tabs of the partner. In a GROUP it goes only to my tabs, and the authors get `ReadCountsUpdated`. With my own `userId` the client reads the chat and the counters again; with the other one it moves `partnerLastReadSeq`.
- `readCounts` in the history of a GROUP is `{ seq, count }` for each of my own texts on the page, also with 0. `count` is the number of people who are in the group now, joined before the message and have read it, without me. So it can go down when a person leaves. It never says who has read.
- `ReadCountsUpdated` is `{ conversationId, readCounts }` and goes only to all tabs of the author, when another member reads their texts. The numbers are the new ones and not a difference, so the client takes the greater of two when events come in another order. When a person leaves, the smaller number comes with the next history, and after every connect the client reads the newest page again.
- When the service cannot count the readers after it saved a mark, `MarkRead` still succeeds and the authors get no event. They see the right numbers with the next history.
- One step of a mark tells authors about texts among the last 50 messages before the mark. Older ones have the right number in the history. So a text costs at most one `ReadCountsUpdated` for each reader: when 49 people read one text of a group of 50, the author gets 49 events. Telling all members would take 2,450.
- Events can come in another order, so the client keeps the greatest `seq`. A lost event corrects itself: after every connect the client reads the list, the open chat and the counters again.

Groups:

- `POST /v1/groups` has `title` and `inviteeIds`, returns `201` with `{ conversationId }`, and is all or nothing. When one of the people is not allowed, nothing is saved or counted. Errors in this order: `VALIDATION_FAILED`, `PROFILE_REQUIRED`, `NOT_ALLOWED`, `RATE_LIMITED`.
- `inviteeIds` has 1 to 30 people, because more than a day allows never works; a greater number is `TOO_MANY`. A group of 50 takes two days. My own ID is `NOT_SUPPORTED`, the same ID twice is `DUPLICATE`.
- `NOT_ALLOWED` for a person I have no one to one chat with is the same for a stranger, a person I asked, a hidden profile, an unknown ID and a deleted account. It does not say which of the people it is about.
- `POST /v1/groups/{id}/invites` has `inviteeIds` and returns all open invites, as `GET` does. Members and people with an open invite are left out and do not count, so a repeat after a lost answer is fine. Errors in this order: `VALIDATION_FAILED`, `NOT_FOUND`, `NOT_ALLOWED`, `GROUP_FULL`, `RATE_LIMITED`.
- The 50 people are members and open invites together. An open invite has a place, so joining gets `GROUP_FULL` only when the setting became smaller since. The invite stays open then.
- Nobody but the invited person learns about a decline. For the owner the invite stays open until it expires and keeps its place in the group, because a free place would tell. Inviting this person again during that time changes nothing and sends no event, the same as for a person who is silent. After 14 days both can be invited again.
- An open invite for the owner is `{ id, person, sentAt, expiresAt }`, in `{ items }`, the oldest first. A member who is not the owner gets `NOT_ALLOWED`.
- My invite is `{ id, title, inviter, members, sentAt, expiresAt }`, in pages of 20 as `{ items, nextCursor, totalCount }`, the newest first. `inviter` can have left the group since.
- A member is `{ userId, role, person }`, in `{ items }`, the one who joined first is first. So the next owner is the first of the others. `person` is null for a deleted account.
- `person` and `inviter` are `{ userId, displayName, avatarKey, nativeLanguages }`, also for a hidden profile: people in a group must know who is there, and whoever joins sees this before. Everything else about a person follows the rules of `GET /v1/partners/{userId}`, so a group makes no profile visible.
- Accepting returns `{ conversationId }`, declining `204`. Accepting again returns the same while I am a member. After I left or was removed, the old invite is `NO_LONGER_ACTIVE` with `ACCEPTED`, and I need a new one. An invite of another person, an unknown one and one of a deleted group are `NOT_FOUND`.
- Renaming, removing and leaving return `204`. Removing a person who is not a member is `NOT_FOUND`, so the second of two equal calls gets it.
- When the owner leaves, the longest-standing member becomes the owner. Open invites stay with their place and their `inviter`, and the new owner sees them. When the last member leaves, the group is deleted with its messages and invites. Nobody is told about that: the invite is not in the list any more, and accepting it is `NOT_FOUND`.
- `GroupUpdated` is `{ conversationId, title }` and goes to the members. The same name again changes nothing and sends nothing.
- `GroupMembershipChanged` is `{ conversationId, userId, kind, ownerId, memberCount }`, with `kind` `JOINED`, `LEFT` or `REMOVED`, and the owner and the number after the change. It goes to all members, also the new one. A person who left or was removed gets it too, as their last event about the group: then the client closes the group. A message that was sent before the removal can still arrive a moment later.
- Events about groups have no version and can come in another order than the changes, also `JOINED` after the `REMOVED` of the same person. So they are only a signal: the client reads the chat (`GET /v1/conversations/{id}`) and the members again, and does not calculate from `title`, `ownerId` and `memberCount` of the event. It does the same after every connect, because an event can get lost.
- Creating a group sends only `MessageCreated` with CREATED, to the tabs of the owner. Sending invites sends nothing to them, and a decline sends nothing to anyone.

Messages in a group:

- `SendMessage`, `MarkRead`, `seq`, `clientMessageId` and the history are the same as in a DIRECT chat. Groups have no method of their own.
- A SYSTEM message has `event` and no `clientMessageId`. `senderId` is who did it. `subjectId` is the other person: who was REMOVED, or the new owner for OWNER_CHANGED. `body` is the new name for RENAMED, or null when it was erased, and null for every other event.
- The client writes the sentence, such as "Marta left the group" or "You are the owner now". It skips a SYSTEM message with an unknown `event` or with null, but counts its `seq`.
- SYSTEM messages go out as `MessageCreated` after the commit, to the members after the change. So the new member gets their own JOINED, and who left or was removed gets only `GroupMembershipChanged`. They never count as unread and have no number of readers.
- `people` in the history has everyone whom the messages of this page name in `senderId` or `subjectId`, each one once: `{ userId, person }`, with the same `person` as in the list of members. It has people who left too. `person` is null for a deleted account. Only a member gets it, and only for messages they can see.
- `MessageCreated` has no names, because it is the same for everyone. When it names a person whom the client does not know, the client reads the history with `afterSeq` = `seq` - 1: this page has the message and the people.

Partner search:

- A partner is `{ profile, activity, isMutualMatch, request, conversationId, nextRequestAt }`, a page is `{ items, nextCursor }`. `nextCursor` is null on the last page.
- `request` is the open request between us, `{ id, box, sentAt, expiresAt }`, or null. When both of us have one, it is the one that I can answer. `conversationId` is our chat or null; in a search it is always null, because people I have a chat with are left out.
- `nextRequestAt` is the moment when I can send this person a request again: 30 days after I sent the last one. It is null when I do not have to wait, while my own request is open, and when we have a chat. It depends only on what I sent, so it is the same after a decline and after silence.
- `speakers` is `native` (the default) or `all`. `language` is required. An empty parameter counts as missing, and each one can appear only once (`TOO_MANY`). `level` with native speakers is `NOT_SUPPORTED`.
- Order: mutual matches, then the number of shared interests, then `last_active_at`, then the user ID. So the order tells which of two people was active later.
- The cursor is encrypted, because it has the exact time of a visit. It works only for the same person and the same filters; any other cursor is `NOT_SUPPORTED`.
- Both paths need a profile of my own (`PROFILE_REQUIRED`), because a mutual match is about two profiles. Wrong parameters are reported first.
- `GET /v1/partners/{userId}` answers the same `NOT_FOUND` for a hidden profile, a person without one, an unknown ID and my own ID. A hidden profile is shown when a request or a chat makes it visible. Opening a partner does not count as activity.

### 0.7 Global rules (apply to every card)

1. **Backend tests.** Unit tests plus integration tests on a real PostgreSQL. CI is green.
2. **Ownership.** Every card checks the owner. A resource of another person returns `404`.
3. **Frontend tokens.** Use design tokens and existing parts only: `Button`, `Card`, `Tabs`, `EmptyState`, `WidgetErrorState`, `SiteHeader`. Never copy hex values. Every screen works in Blue, Indigo and Teal, light and dark.
4. **Frontend states.** Every screen works on a phone and with a keyboard, and has loading, empty and error states from the artboards.
5. **FSD.** Respect `app → views → widgets → features → entities → shared` and import through the public `index.ts` / `server.ts`.
6. **Copy** is English and comes from the design.
7. **One card = one PR into `dev`** with a Conventional Commits title. Attach screenshots next to the artboards for UI cards.
8. **Contract changes go first.** If a card needs another field, path or code, change §0.5 or §0.6 in the same PR and say so in its description.
9. **Chat stays hidden until CH5 is done.** In the main app, every page, navigation item, request and connection of partner search and chat is behind `NEXT_PUBLIC_SOCIAL_CHAT_ENABLED` (`frontend/.env.example`), off by default. When it is off, there are no navigation items, `/partners`, `/chat` and `/api/social` answer `404`, and no connection opens.

### 0.8 Working on a card in a parallel session

1. Work in your own worktree from fresh `origin/dev`: `git worktree add .claude/worktrees/<card-id> -b <type>/<card-id>-<name> origin/dev`. Do not switch branches in the main folder.
2. Agent rules in `.agents/` and `.claude/` are not in Git, so a worktree does not have them. Read them from the main folder.
3. Read §0, the card, its artboards (PNG and HTML) and the rules of the package you change.
4. Stay inside the card. Report other problems, do not fix them.
5. Open the PR into `dev`, wait for CI and fix failures. Do not merge: the coordinating session reviews and merges.
6. Finish with a short report: PR link, how each acceptance criterion was checked, what is not done, open questions.

---

## Epic overview and order

| Epic | Result | Cards | Points |
|---|---|---|---|
| CH1 Foundation and profile | A person fills in a language profile, saved in the new service | CH-B1, CH-B2, CH-B3, CH-F1, CH-F2 | 15 |
| CH2 Search and requests | A person finds a partner and sends a request, the other accepts | CH-B4, CH-B5, CH-B6, CH-F3, CH-F4 | 20 |
| CH3 One to one chat | Two people write in real time, messages are not lost | CH-B7, CH-B8, CH-B9, CH-F5, CH-F6 | 20 |
| CH4 Group chats | A person creates a private group and invites partners | CH-B14, CH-B15, CH-F10, CH-F11 | 16 |
| CH5 Safety and launch | Blocking, reports, moderation, data deletion, presence | CH-B10 to CH-B13, CH-B16, CH-F7, CH-F8, CH-F9, CH-F12 | 30 |

28 cards, 101 points. CH-B1 and the core-api part of CH-B2 are independent and can start in parallel. **Do not open chat to real users before CH5 is done.** The data model supports groups from CH-B7, so CH4 needs no rework.

---

# Epic CH1 — Foundation and profile

**Card title:** `[EPIC] Set Up social-chat and the Language Profile`
**Labels:** `🏔️ Epic`, `🛠️ Backend`, `🎨 Frontend`

### 🏔️ Epic Overview & Business Goal
Create the service and check the riskiest part first: signing in to a .NET service with a NestJS session, including a WebSocket. The language profile is the first real feature on top.

## `[TECH] CH-B1 Scaffold the social-chat Service (3SP)`
**Labels:** `⚙️ Tech Task`, `🛠️ Backend`

### ⚙️ Technical Goal & Context
An empty service runs locally and in CI, so later cards add only logic.

### 📌 Prerequisites
- [ ] None

### 📋 Acceptance Criteria
- [ ] `social-chat/` stands next to `backend/`: ASP.NET Core on .NET 10 with the layers Domain, Application, Infrastructure, Api.
- [ ] An architecture test fails when Domain references Infrastructure or Api.
- [ ] EF Core migrations target a separate database, `social_chat`. The service has no access to the core database.
- [ ] `docker compose` starts the service with the rest; `/health/live` and `/health/ready` work.
- [ ] A separate CI job builds, checks formatting and runs tests, only when `social-chat/` changes.
- [ ] Structured logs contain no message text and no tokens.
- [ ] ADR-0014 explains why the service is separate and why it is .NET.
- [ ] The layout and rules follow [`docs/social-chat/ARCHITECTURE.md`](../../social-chat/ARCHITECTURE.md).

---

## `[TECH] CH-B2 Issue a Short-Lived Token for social-chat (3SP)`
**Labels:** `⚙️ Tech Task`, `🛠️ Backend`

### ⚙️ Technical Goal & Context
The browser and Next.js sign in to the new service without sharing the core secret.

### 📌 Prerequisites
- [ ] CH-B1 for the .NET side

This card is two PRs: first core-api (token and JWKS), then social-chat (checking the token, `Ping`). The first can go in parallel with CH-B1. The token format is in [ARCHITECTURE.md §5](../../social-chat/ARCHITECTURE.md#5-sign-in).

### 📋 Acceptance Criteria
- [ ] `POST /api/auth/service-token` in core-api needs an active session and returns a token valid for 5 minutes.
- [ ] The token is signed with ES256 and has a `kid`; public keys are in a JWKS. Key rotation without downtime is documented.
- [ ] The token has `aud: dash-stack-social`, `sessionId` and the platform moderation role, if any. core-api does not accept it as an access JWT.
- [ ] A test method `Ping` in `/hubs/chat` answers the browser over WebSocket. A foreign `Origin`, an expired token and another `aud` are rejected.
- [ ] The connection closes when the token expires (`CloseOnAuthenticationExpiration`).
- [ ] ADR-0015 records that chat access ends within 5 minutes after sign-out.

---

## `[FEAT] CH-B3 Store the Language Profile (3SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **learner**, I want to **enter my languages, level and interests**, so that **the right people find me**.

### 📌 Prerequisites
- [ ] CH-B1, CH-B2

### 📋 Acceptance Criteria
- [ ] `PUT /v1/me/profile` creates or updates the profile in one transaction.
- [ ] Required: name, one to three native languages, and one language to learn with a CEFR level.
- [ ] One language cannot be both native and learned. "About me" has up to 300 characters, interests up to 8 from the list in §0.5.
- [ ] The public profile has no email, date of birth or exact time of the last visit.
- [ ] With `is_discoverable = false` the profile leaves search, and existing chats keep working.
- [ ] `shows_presence` is stored here; CH-B11 applies it.

---

## `[TECH] CH-F1 Add the Social Proxy and SignalR Client (3SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### 📌 Prerequisites
- [ ] CH-B1, CH-B2

### 📋 Acceptance Criteria
- [ ] The route handler `/api/social/[...path]` gets the service token on the server and adds it to the request. The existing `Origin` checks and session error handling are kept.
- [ ] The browser gets a token only for the hub and keeps it in memory.
- [ ] One connection per tab, opened only on chat pages and for the header counter.
- [ ] Reconnects with growing pauses and a new token. Sign-out closes the connection in every tab.
- [ ] `/partners` and `/chat` are added to the protected paths in `route-access.ts`.
- [ ] Partners and Chat are added to the `SiteHeader` navigation and to the Study group in `sidebar-data.ts`.

---

## `[FEAT] CH-F2 Build the Language Profile Form (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **new user**, I want to **fill in my profile quickly**, so that **I can start searching**.

### 📌 Prerequisites
- [ ] CH-B3, CH-F1
- [ ] Artboards: `c05`, `c20`

### 📋 Acceptance Criteria
- [ ] Without a profile, `/partners` leads to the form and returns after saving.
- [ ] Name and avatar are filled in from the account. Fields: languages, level, interests, about me, visibility in search, online status.
- [ ] Errors stand at the fields and focus moves to the first one.
- [ ] The client always sends the current time zone of the browser, not the stored one. On an error at `timeZone` it saves again without it, because the form does not show this field.
- [ ] Several native languages can be chosen, up to three. All 20 interests are shown.
- [ ] After 8 interests the others are disabled, with an explanation.
- [ ] Saving, saved (visible or hidden in search) and failed states match `c20`. Entered values survive a failure.

---

# Epic CH2 — Search and requests

**Card title:** `[EPIC] Find a Partner and Send a Request`
**Labels:** `🏔️ Epic`, `🛠️ Backend`, `🎨 Frontend`

## `[FEAT] CH-B4 Search for Conversation Partners (5SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **learner**, I want to **filter people by language, level and interests**, so that **I find someone to practise with**.

### 📌 Prerequisites
- [ ] CH-B3

### 📋 Acceptance Criteria
- [ ] `language` is required. `speakers=native` returns people whose native language it is; `speakers=all` adds people who learn it.
- [ ] `level` leaves only people who learn the selected language at that level. With `speakers=native` it returns `VALIDATION_FAILED`.
- [ ] Order: mutual matches first (each speaks what the other learns), then shared interests, then recent activity. The response marks mutual matches.
- [ ] Results leave out me and hidden profiles. CH-B5 removes people I already have a one to one chat with, CH-B10 removes blocked people.
- [ ] Cursor pages of 20 have no duplicates while the order does not change.
- [ ] Activity is a range: today, this week, earlier.
- [ ] With 50,000 test profiles p95 is under 200 ms; the query plan is in the PR.

---

## `[FEAT] CH-B5 Send and Answer Chat Requests (5SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **learner**, I want to **get a request first and decide**, so that **strangers cannot write to me**.

### 📌 Prerequisites
- [ ] CH-B3, CH-B4

### 📋 Acceptance Criteria
- [ ] A request has an introduction of 10 to 300 characters. States: PENDING, ACCEPTED, DECLINED, CANCELLED, EXPIRED after 14 days.
- [ ] Accepting changes the state and creates one conversation in one transaction. After CH-B7 the introduction becomes its first message.
- [ ] When two people send requests to each other at the same time, one request appears. The second person gets `ALREADY_PENDING`, also when the first request came earlier, and accepting it creates one conversation.
- [ ] Accepting again returns the same conversation. Only the recipient accepts, only the sender cancels.
- [ ] Answering a cancelled or expired request returns `NO_LONGER_ACTIVE` with the state.
- [ ] The sender does not see a decline: the request stays unanswered. A new request to the same person is possible 30 days after sending the last one, also after cancelling. The person who declined can send their own request at once.
- [ ] `GET /v1/me/counters` returns the number of open received requests.
- [ ] Partner search leaves out people I already have a one to one chat with.
- [ ] Each search result and `GET /v1/partners/{userId}` have the state of a request between us, so the card can show it.
- [ ] `GET /v1/partners/{userId}` also shows a hidden profile to a person who has a request or a chat with its owner.

---

## `[TECH] CH-B6 Limit Requests and Searches (2SP)`
**Labels:** `⚙️ Tech Task`, `🛠️ Backend`

### 📌 Prerequisites
- [ ] CH-B5

### 📋 Acceptance Criteria
- [ ] 10 new requests a day, 60 searches a minute. Values are in configuration. The limit for messages is in CH-B8, the limits for groups are in CH-B14.
- [ ] Saving the profile and trying to send a request also have a limit per minute that no person reaches by hand (§0.6).
- [ ] The daily limit is counted in the database, so a restart does not reset it.
- [ ] Over the limit returns `RATE_LIMITED` and the time of the next attempt.
- [ ] Requests sent to different people at the same time cannot go over the daily limit. This needs a lock for the sender, because the lock of CH-B5 is for a pair. It is always taken before the pair lock, so two requests cannot block each other for good.

For comparison: free Tandem allows [10 new conversations a day](https://tandem.net/blog/tandem-app-overview).

---

## `[FEAT] CH-F3 Build Partner Search and the Partner Profile (5SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **learner**, I want to **look through people and filters**, so that **I choose who to write to**.

### 📌 Prerequisites
- [ ] CH-B4, CH-B5, CH-F2
- [ ] Artboards: `c01`, `c04`, `c13`, `c20`, `c27`, `c34`

### 📋 Acceptance Criteria
- [ ] "Native speakers / All" switch and filters for language, level and interest. At first: the language I learn, native speakers. For native speakers the level filter is disabled; switching to them clears it.
- [ ] Filters are in the URL. The first page renders on the server through TanStack Query hydration.
- [ ] A card shows languages, level, interests, activity, "You can help each other" and the state of a request.
- [ ] The card opens the partner profile. Its main action follows the state: send a request, answer a request, or open the chat. With `nextRequestAt`, sending is not available and the text says from which date it is. The button that sends a request comes with its dialog in CH-F4.
- [ ] Grid and card repeat the Learning catalog: filters in one card, columns from 280px, action in the footer. Level colours match `LearningLevelPill`; the shared part moves to `shared/ui`, so chat does not import the Learning domain.
- [ ] An empty result has "Show all": it turns on All and clears level and interest, the language stays.

---

## `[FEAT] CH-F4 Build Requests (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **learner**, I want to **send requests and answer them**, so that **I start chats only with people I choose**.

### 📌 Prerequisites
- [ ] CH-B5, CH-B6, CH-F3
- [ ] Artboards: `c02`, `c03`, `c20`, `c28`

### 📋 Acceptance Criteria
- [ ] The dialog has an introduction, a character counter and a hint about what to write.
- [ ] The Requests page has Received and Sent tabs with counts, and the actions accept, decline and cancel. Cancelling asks for confirmation.
- [ ] Accepting opens the chat. A new request appears without a reload.
- [ ] For the daily limit the dialog says when the next request is possible.
- [ ] The dialog that asks before cancelling shows the date of the next request, `sentAt` plus 30 days, not "in 30 days": the wait counts from sending. After that the date comes from `nextRequestAt` of the partner.
- [ ] `ALREADY_PENDING`, `NOT_ALLOWED` and `NO_LONGER_ACTIVE` show the copy from `c20`, not a general error.

---

# Epic CH3 — One to one chat

**Card title:** `[EPIC] One to One Chat in Real Time`
**Labels:** `🏔️ Epic`, `🛠️ Backend`, `🎨 Frontend`

## `[FEAT] CH-B7 Serve Conversations and History (3SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **chat member**, I want to **see my chats and their history**, so that **I can come back to a conversation**.

### 📌 Prerequisites
- [ ] CH-B5

### 📋 Acceptance Criteria
- [ ] The list is sorted by the last message. A row has the partner, a preview and the time. `kind` filters it.
- [ ] History comes in pages of 50 by `beforeSeq` or `afterSeq`. Both together return `400`.
- [ ] A person who is not a member gets `404`, also with a guessed ID.
- [ ] The list runs a constant number of SQL queries, whatever the number of conversations.
- [ ] `conversation_members` has an index that starts with `user_id`. The primary key starts with `conversation_id`, so it does not help to find my chats.
- [ ] Conversations have `kind`, member roles and system messages from the start, although only DIRECT is created before CH-B14.

---

## `[FEAT] CH-B8 Send Messages in Real Time (5SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **chat member**, I want **messages to appear at once and never get lost**, so that **I can rely on the chat**.

### 📌 Prerequisites
- [ ] CH-B2, CH-B7

### 📋 Acceptance Criteria
- [ ] `SendMessage` checks membership, saves the message and only then broadcasts it.
- [ ] `seq` grows without gaps, also with 50 parallel sends to one conversation.
- [ ] A repeat with the same `clientMessageId` returns the first message and creates no second one.
- [ ] Every tab of every member gets the event, including the sender's other tabs.
- [ ] Text has 1 to 2000 characters after trimming and is stored as plain text.
- [ ] If the broadcast fails after saving, the message is in the history through `afterSeq`.
- [ ] 20 messages in 10 seconds per person, with the value in configuration. Over the limit `SendMessage` returns `RATE_LIMITED` and the time of the next attempt.

---

## `[FEAT] CH-B9 Track Read State and Counters (2SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **chat member**, I want to **see unread chats and whether my message was read**, so that **I know what needs an answer**.

### 📌 Prerequisites
- [ ] CH-B8

### 📋 Acceptance Criteria
- [ ] `MarkRead` moves the mark only forward and not past the last message.
- [ ] My own messages do not count as unread.
- [ ] `GET /v1/me/counters` also returns the total of unread messages, the same in every tab.

---

## `[FEAT] CH-F5 Build the Chat Screen (5SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **chat member**, I want to **see all my chats and read the history**, so that **I can follow every conversation**.

### 📌 Prerequisites
- [ ] CH-B7, CH-F1
- [ ] Artboards: `c06`, `c14`, `c15`, `c21`, `c29`, `c31`, `c32`

### 📋 Acceptance Criteria
- [ ] On desktop the list and the chat stand side by side, on a phone they are separate screens with a back button.
- [ ] Older messages load upwards without a scroll jump; a long list is virtualised.
- [ ] Messages are grouped by day and author. Times are in the user's time zone. A "New messages" line marks the first unread one.
- [ ] Text is rendered without HTML. Links open after a confirmation.
- [ ] A screen reader announces new messages through `aria-live`, and focus does not move.
- [ ] A chat with a deleted account shows "Deleted account" and has no message field.

---

## `[FEAT] CH-F6 Send Messages and Handle a Lost Connection (5SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **chat member**, I want to **see what happened to each message**, so that **nothing is lost when the internet drops**.

### 📌 Prerequisites
- [ ] CH-B8, CH-B9, CH-F5
- [ ] Artboards: `c06`, `c07`, `c21`

### 📋 Acceptance Criteria
- [ ] A message appears at once as Sending, then Sent, Read or Not sent with Retry.
- [ ] Retry uses the same `clientMessageId`; there are no duplicates.
- [ ] A banner shows a lost connection. After it returns, the client reads missed messages by `afterSeq`.
- [ ] While the user reads older messages the scroll stays, and a button shows the number of new messages.
- [ ] Enter sends, Shift+Enter adds a line, and typing with an IME does not send early.
- [ ] The counter appears near the 2000 character limit. For `RATE_LIMITED` the text stays in the field.
- [ ] An E2E test with two browsers covers sending, a lost connection and recovery.

---

# Epic CH4 — Group chats

**Card title:** `[EPIC] Private Group Chats`
**Labels:** `🏔️ Epic`, `🛠️ Backend`, `🎨 Frontend`

## `[FEAT] CH-B14 Create Groups and Invite Partners (5SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **learner**, I want to **bring my partners into one group**, so that **we practise together**.

### 📌 Prerequisites
- [ ] CH-B5, CH-B7

### 📋 Acceptance Criteria
- [ ] A group has a name of 3 to 60 characters and up to 50 people, invited people included. The creator becomes the owner and invites at least one person.
- [ ] Only the owner invites, and only people they have a one to one chat with. Otherwise `NOT_ALLOWED`.
- [ ] The invited person sees the name, the owner and the members before accepting. An invite is valid for 14 days; after that it returns `NO_LONGER_ACTIVE`.
- [ ] The owner sees open invites and the days left. A decline is not shown to the owner.
- [ ] Parallel joins do not pass the limit: the extra person gets `GROUP_FULL`, and their invite stays open. Accepting again creates no second member.
- [ ] The owner renames the group and removes people. When the owner leaves, the longest-standing member becomes the owner; an empty group is deleted.
- [ ] A removed person loses access at once: REST returns `404`, and an open connection gets no more group events.
- [ ] A person who left and joined again does not get a message with `seq` up to their `joined_seq` from a repeat of `SendMessage`. Since CH-B8 the repeat returns their own old message.
- [ ] `GET /v1/me/counters` also returns the number of open group invites.
- [ ] 5 new groups and 30 invites a day, counted in the database like the requests of CH-B6. Over the limit returns `RATE_LIMITED` and the time of the next attempt.

---

## `[FEAT] CH-B15 Send Messages in a Group (3SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **group member**, I want to **write to everyone at once**, so that **we have one conversation**.

### 📌 Prerequisites
- [ ] CH-B8, CH-B9, CH-B14

### 📋 Acceptance Criteria
- [ ] `SendMessage`, `seq` and `clientMessageId` work as in a one to one chat. There is no separate method for groups.
- [ ] A member sees only messages after `joined_seq`. No history parameter returns older ones.
- [ ] Joining, leaving, renaming and a new owner become system messages with their own `seq`. They do not count as unread.
- [ ] My own message shows how many people read it.
- [ ] Load test: in a group of 50, p95 from sending to receiving is under 300 ms.

---

## `[FEAT] CH-F10 Create a Group and Answer Invites (5SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **learner**, I want to **create a group and answer invites**, so that **I practise with several people**.

### 📌 Prerequisites
- [ ] CH-B14, CH-F4, CH-F5
- [ ] Artboards: `c03`, `c10`, `c16`, `c20`, `c22`

### 📋 Acceptance Criteria
- [ ] "New group" in the chat list opens a dialog with a name, a search among my partners, selected people and a counter to 50.
- [ ] Without any one to one chat the dialog explains who can be invited and links to partner search.
- [ ] Group invites are on the Requests page next to chat requests. They show the name, the owner, the members, and Join and Decline.
- [ ] `GROUP_FULL`, an expired invite and the daily limits show the copy from `c20` and `c22`.

---

## `[FEAT] CH-F11 Build the Group Screen (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **group member**, I want to **see who writes and who is in the group**, so that **I can follow the conversation**.

### 📌 Prerequisites
- [ ] CH-B15, CH-F6, CH-F10
- [ ] Artboards: `c11`, `c17`, `c19`, `c22`, `c30`, `c33`, `c35`

### 📋 Acceptance Criteria
- [ ] Groups are in the common chat list, and the preview has the author's name. "All / Direct / Groups" filters the list.
- [ ] Messages of other people have a name and avatar; several in a row from one person are grouped. System messages are centred.
- [ ] Group info shows members and roles. On a phone it is a separate screen.
- [ ] The owner sees open invites, rename, invite and remove. Other members see only Leave group. Leaving and removing ask for confirmation.
- [ ] A new owner is told so. The last person who leaves is warned that the group will be deleted.
- [ ] If a person is removed while the group is open, the message field disappears and an explanation is shown.

---

# Epic CH5 — Safety and launch

**Card title:** `[EPIC] Chat Safety, Moderation and Launch`
**Labels:** `🏔️ Epic`, `🛠️ Backend`, `🎨 Frontend`, `🔥 High Priority`

### 🏔️ Epic Overview & Business Goal
Give people a way to stop unwanted contact, give moderators a way to act, and handle account deletion. Real users get chat only after this epic.

## `[FEAT] CH-B10 Block and Report People (3SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **chat member**, I want to **stop unwanted contact and report it**, so that **I feel safe**.

### 📌 Prerequisites
- [ ] CH-B8, CH-B15

### 📋 Acceptance Criteria
- [ ] A block works at once: messages, requests, presence and search are closed in both directions.
- [ ] The blocked person gets a general `NOT_ALLOWED` and does not learn the reason.
- [ ] `GET /v1/blocks` lists the people I blocked with the date. Unblocking opens the existing chat again.
- [ ] In a group a block removes nobody. Messages of the blocked person are marked, so the client can collapse them. The one to one chat is closed.
- [ ] A person invited to a group with someone they blocked is warned before joining. The owner does not learn about it.
- [ ] A report has a reason from a list, details up to 1000 characters and a copy of up to 20 last messages.
- [ ] You can report a profile, a request, a chat or a message in a group, also after blocking.
- [ ] For a group message the evidence is up to 20 messages around it, and only those the reporter could see.
- [ ] One case is open per reported person. Every new report, from the same or another person, joins it.

---

## `[FEAT] CH-B11 Show Presence and Typing, Scale With Redis (3SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **chat member**, I want to **see whether my partner is online**, so that **I know when to expect an answer**. As the service owner, I want to run several instances.

### 📌 Prerequisites
- [ ] CH-B8

### 📋 Acceptance Criteria
- [ ] A person is online while at least one connection is open. After a server crash the state goes away within 60 seconds.
- [ ] Only people with a one to one chat see presence, and it can be turned off in the profile.
- [ ] Typing goes away after 5 seconds and is not stored.
- [ ] In a group typing shows the name. Presence of people without a one to one chat is not visible.
- [ ] With the Redis backplane, two people on different instances get each other's messages; an integration test covers it.
- [ ] When Redis is down, sending still saves the message and clients read it through REST.

---

## `[FEAT] CH-B12 Delete Chat Data With the Account (5SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **user**, I want **account deletion to erase my chat data too**, so that **nothing personal stays behind**.

### 📌 Prerequisites
- [ ] CH-B8, CH-B10

### 📋 Acceptance Criteria
- [ ] core-api writes `user.deleted` to an outbox in the same transaction as the deletion.
- [ ] A worker delivers it to a private endpoint of `social-chat` and retries with growing pauses.
- [ ] A repeated delivery breaks nothing.
- [ ] Profile, requests and message texts are erased; the partner sees "Deleted account".
- [ ] A request to a person whose profile is deleted at that moment gets `NOT_FOUND`. Since CH-B5 it is a `500` (`fk_chat_requests_profiles_recipient_id`), because the recipient is not read again after the lock.
- [ ] If the deleted person owned a group, the longest-standing member becomes the owner.
- [ ] Open connections close. Evidence in a report is deleted after the case is closed.
- [ ] An event that is not delivered for 24 hours gives a warning in the logs.

---

## `[FEAT] CH-B13 Review Report Cases and Restrict Chat (5SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story
As a **moderator**, I want to **review reports and restrict people who break the rules**, so that **chat stays safe**.

### 📌 Prerequisites
- [ ] CH-B10

### 📋 Acceptance Criteria
- [ ] The queue filters by status and reason. A row has the reported user ID, reason, source, number of people who reported and status. New cases come first.
- [ ] A case has the evidence and comments of each report and earlier restrictions of the person. The rest of the chat is not available.
- [ ] The first time a moderator opens a NEW case, it becomes IN_REVIEW.
- [ ] Decisions: dismiss, warn, turn off chat for 1, 7, 14 or 30 days, turn off permanently. A reason of 8 to 500 characters is required.
- [ ] A person with chat turned off can read, decline, leave, block and report. Sending messages, sending or accepting requests, creating groups and accepting invites return `CHAT_DISABLED` with the reason and the end date. The limit ends by itself.
- [ ] `GET /v1/me/restriction` returns an unread warning or an active restriction. `RestrictionChanged` reaches open tabs.
- [ ] The role comes in the token from core-api. Without a role the answer is `403`.
- [ ] A moderator who sent a report in the case or is the reported person gets `SELF_MODERATION`.
- [ ] Every view and decision goes to an append-only audit.
- [ ] Two moderators cannot close one case: the second gets `409` `CASE_CLOSED` with the decision and its time. If a new report joined after the case was loaded, the decision is refused until the case is read again (`version`).
- [ ] Repeating a decision with the same `Idempotency-Key` returns the saved result, not `409`.
- [ ] A moderator can end an active timed or permanent restriction with a reason of 8 to 500 characters. The person can write again at once, `RestrictionChanged` is sent, and the action is in the audit. `SELF_MODERATION` applies here too; lifting again changes nothing.
- [ ] `GET /v1/moderation/counters` returns the number of open cases.

---

## `[TECH] CH-B16 Speed Up Partner Search (2SP)`
**Labels:** `⚙️ Tech Task`, `🛠️ Backend`

### ⚙️ Technical Goal & Context
Partner search needs much processor time, because it counts the shared interests of every candidate. With 50,000 profiles one search is fast enough. From about 20 searches at the same time p95 was 629 ms, and other endpoints waited for a connection: p95 of `GET /v1/me/profile` was 170 ms. Required before launch.

### 📌 Prerequisites
- [ ] CH-B4, CH-B5

### 📋 Acceptance Criteria
- [ ] With 50,000 profiles and 20 searches at the same time, p95 of search is under 200 ms.
- [ ] `GET /v1/me/profile` does not wait for a connection meanwhile; its p95 is in the PR, before and after.
- [ ] Shared interests are counted without reading `profile_interests` for every candidate, for example with a bit mask in `profiles`. In a trial the mask cut the median of the query from 56 to 19 ms.
- [ ] The mask cannot differ from the saved interests, and the migration fills it for existing profiles.
- [ ] Waiting for the lock of a pair has a limit (`lock_timeout`). Without it, one holder that stops can take all 20 connections, because every other request of the pair waits with its own.
- [ ] The limits for `MarkRead`, the list of chats and the counters are decided together. None of them has one. In a trial one person with 10 connections made about 11,000 calls of `MarkRead` without a move in 5 seconds, each with two queries, on the pool of 20 connections.
- [ ] `ix_profile_interests_interest_user_id` is removed if no query needs it any more.
- [ ] The order and the pages of CH-B4 stay the same.

---

## `[FEAT] CH-F7 Add Blocking and Reporting to the UI (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **chat member**, I want to **protect myself right from the chat**, so that **I do not have to look for help elsewhere**.

### 📌 Prerequisites
- [ ] CH-B10, CH-F5, CH-F11
- [ ] Artboards: `c04`, `c08`, `c09`, `c12`, `c18`, `c21`, `c22`

### 📋 Acceptance Criteria
- [ ] The actions are available in a chat, a profile, a request and a group.
- [ ] The report dialog has a reason, details, an explanation of what the moderator will see and an "Also block" checkbox.
- [ ] After a block the message field is closed and Unblock is offered. The other person sees only "You can't send messages in this chat."
- [ ] The list of blocked people is in user settings and is linked from the language profile.
- [ ] In a group a message of a blocked person is a line "Message from someone you blocked" with Show and Hide.
- [ ] Receipts match `c21`: sent, added to an open report, failed with the text kept.

---

## `[FEAT] CH-F8 Show Presence and the Header Counter (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **chat member**, I want to **see who is online and how many messages wait for me**, so that **I notice them on any page**.

### 📌 Prerequisites
- [ ] CH-B9, CH-B11, CH-F5
- [ ] Artboards: `c06`, `c07`, `c21`

### 📋 Acceptance Criteria
- [ ] Online, Offline and typing… are words, not only colour. Without a connection the header says "Last known: online".
- [ ] The unread counter in the header is the same in every tab.

---

## `[FEAT] CH-F9 Build the Chat Reports Queue in the Console (5SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **moderator**, I want to **review chat reports where I review content**, so that **I use one tool**.

### 📌 Prerequisites
- [ ] CH-B13
- [ ] Artboards: `c23`, `c24`, `c25`, `c26`, `c36`

### 📋 Acceptance Criteria
- [ ] A new domain in `admin-moderation` follows ARCHITECTURE.md: Sheriff rules, SignalStore, lazy routes, Spartan components.
- [ ] Unlike other domains it uses the REST API of `social-chat` with the service token from CH-B2. The dev proxy forwards `/api/social`. ARCHITECTURE.md is updated.
- [ ] The sidebar has a Reports group with Chat reports and the number of open cases, for every moderation role.
- [ ] The queue has status and reason filters and Load more. The case shows evidence, comments and earlier restrictions.
- [ ] A decision needs a reason and a confirmation dialog; Cancel comes first. A retry after a network failure uses the same `Idempotency-Key` and applies nothing twice.
- [ ] An active restriction in the case has "End restriction" with a reason and a confirmation. It is not drawn: follow the decision form and `c25`, and show the screen to the owner in the PR.
- [ ] `409` shows that the case is already closed, when and with which decision, and refreshes it. A new report during review shows "Show new messages".
- [ ] `SELF_MODERATION`, `403`, loading, empty and error states match `c26`.

This covers chat only. A queue of reports about tests and topics stays a gap of the Learning API (G3 in [`moderation-ui-logic-map.md`](../../design-system/moderation-ui-logic-map.md) §11).

---

## `[FEAT] CH-F12 Show Warnings and Turned Off Chat (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story
As a **person who got a moderator's decision**, I want to **see what happened, why and for how long**, so that **I know what I can still do**.

### 📌 Prerequisites
- [ ] CH-B13, CH-F6
- [ ] Artboards: `c21`

### 📋 Acceptance Criteria
- [ ] A warning shows the reason once and closes with "I understand".
- [ ] When chat is turned off for a time, a banner has the end date in the user's time zone and the reason. The message field is closed; history stays readable.
- [ ] A permanent restriction says that decks, tests and topics still work.
- [ ] Sending a request, creating a group and accepting an invite are not offered while chat is turned off.
- [ ] The state changes in open tabs without a reload, also when the period ends or a moderator ends it early.

---

## After the first version

- **L1. Minors.** The first version does not check age. This card adds a check by date of birth from the account (token in CH-B2, screen in CH-F2), rules for search between age groups, parental consent and a separate report queue. It must be done **before** chat opens to people under 18.
- **Corrections.** A partner suggests a correction to a sentence, as in [Tandem](https://tandem.net/blog/tandem-app-overview). The most useful of these for learning, so proposed first.
- **Email or push notifications** when a person is offline.
- **Voice messages, calls and files.**
- **Open topic groups** that can be found in search. They need joining rules, more roles and more active moderation.
- **Recommendations by AI** from interests, when there are enough profiles.
