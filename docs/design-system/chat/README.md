# Chat and partner search: design spec

Design for finding a conversation partner and chatting, one to one and in groups, plus the queue of chat reports in the moderation console. Nothing here is built yet. The work is split into cards in [`docs/scrum/backlog/chat.md`](../../scrum/backlog/chat.md); card IDs (`CH-…`) below point to it.

- Live canvas: <https://claude.ai/artifact/6ERMthG9Y2YiXkecSXqum7> (pages for screens, states and dialogs, report moderation, dark theme and palettes)
- `screens/`: PNG of every artboard at 1:1
- `source/`: HTML of every artboard (exact spacing, sizes, copy, `aria-*`)

The PNG and HTML files are a snapshot of the canvas. Re-export both if the canvas changes. How to read the `.dc.html` files: [`../redesign/README.md`](../redesign/README.md#how-to-read-the-source-html).

## Decisions and differences from the artboards

The product owner confirmed all rules on 2026-12-31; they are in [the backlog, §0.2](../../scrum/backlog/chat.md#02-decisions). The artboards were drawn earlier. Where they differ, follow this table.

| Artboard | Shows | Build |
| --- | --- | --- |
| `c05`, `c20` | One native language | One to three native languages |
| `c05`, `c20` | 8 interests | 20 interests, up to 8 chosen |
| `c05` | Plain selects for languages | Lists with a search, because there are 183 languages |
| `c05` | "Up to 300 characters" under a filled field | The hint while the field is empty, then a counter as in `c20` |
| `c05`, `c20` | Text of chosen interests in `text-primary` | `text-foreground` on the same tint: the contrast of `text-primary` there is below 4.5 |
| `c05` | "People you blocked" link | Comes with its page in CH-F7 |
| `c01`, `c13` | "Their level" enabled for Native speakers | Disabled for Native speakers, enabled for All |
| `c02` | "Send request" disabled until the text is long enough | The button always works. The error is shown under the field, so it is clear what is missing |
| `c03`, `c28` | "2 h ago", plain level | Date and time as in the rest of the app, and the level pill of partner search |
| `c03`, `c28` | Report, group invites | Report comes in CH-F7, group invites in CH-F10. Until then the description of the page speaks only about requests |
| `c20` | Titles of error and warning notices in the colour of the tone | `text-foreground`, only the icon has the colour: the contrast of the title on the tint is below 4.5 |
| `c20` | The notice stands in place of the closed request | The notice stands above the list. The list is read again by itself, and "Refresh the list" stays |
| `c04` | Report and Block | Come with their dialogs in CH-F7 |
| `c01`, `c13`, `c27`, `c34` | "Same level as you" on a card | Not shown: only "You can help each other" comes from the service |
| `c01`, `c13` | A plain select for the language | A list with a search, as in the profile |
| `c01`, `c04`, `c13` | Text of B1 and B2 in `text-primary` | `text-foreground` on the same tint: the contrast of `text-primary` there is below 4.5 in three of six themes. Other levels match `LearningLevelPill`. The same fix in the shared `LevelPill`, for the Learning screens, belongs to its own card |
| `c20` | In the dialog before cancelling: "You can write to James again in 30 days" | The date, `sentAt` of the request plus 30 days: the wait counts from sending, not from cancelling. After cancelling, `nextRequestAt` of the partner has the same date |
| `c06`, `c14` | Tabs All, Direct and Groups, "New group" | Come with groups in CH-F10 and CH-F11: until then every chat is one to one |
| `c06`, `c15` | Online, typing…, number in the header | Come in CH-F8. Until then only the name stands in the header of a chat |
| `c06`, `c15` | Message field | Comes in CH-F6. Until then the chat ends with the messages. Only a chat with a deleted account has its notice there |
| `c06`, `c15` | Menu of the chat | Comes with Report and Block in CH-F7 |
| `c14`, `c15` | No app header on a phone | The app header stays, as on every other page |
| `c06` | Sent and Read at my own messages | Come with sending in CH-F6. Until then only the time |
| `c06` | Time under every message | Under the last of a group: messages of one person on one day with pauses of up to 5 minutes |
| `c06`, `c29` | Time and preview of the open chat in `text-muted-foreground` | `text-foreground`: the contrast on the tint of the open chat is below 4.5 |
| `c22` | "The rules for groups are proposals" | The rules are confirmed |
| `c24` | No way to end a restriction early | "End restriction" in the case, see CH-F9 |

Search and the partner profile show activity only as a range (today, this week, earlier), as drawn. They have no online status: only people with a one to one chat see it (CH-B11).

## Tokens and themes

The mockups use CSS variables with the same names as the app tokens (`--background`, `--card`, `--muted`, `--primary`, `--ring`, `--sidebar-*`…). Values come from `frontend/src/shared/styles/theme.css` and `palettes.css`. In code use the Tailwind class, never the hex. Artboards show Blue light, Indigo dark and Teal light; every screen must work in all palettes, light and dark.

Mockup-only helper variables:

| Variable in mockups | Class in code |
| --- | --- |
| `--ground` (page background behind cards) | `bg-muted/40` |
| `--bubble` (message from another person) | `bg-muted` |
| `--tabs`, `--tab-on` | `Tabs` defaults (`bg-muted`, active `bg-background`) |
| `--primary-soft`, `--primary-text` | `bg-primary/10`, `text-primary` |
| `--success-soft`, `--success-text` | `bg-success/10`, `text-success-foreground` |
| `--warning-soft`, `--warning-text` | `bg-warning/20`, `text-warning-foreground` |
| `--destructive-soft`, `--destructive-text` | `bg-destructive/10`, `text-destructive` |
| `--destructive-fill` | `Button variant='destructive'` |
| `--level-c-soft`, `--level-c-text` | same classes as `LearningLevelPill` for C1 and C2 |
| `--av-1` … `--av-5` | `bg-chart-1/20` … `bg-chart-5/20`, background of the avatar fallback, for people without a photo |
| `--overlay` | dialog backdrop from `shared/ui/core` |

Your own message uses `bg-primary text-primary-foreground`. Radii and control height follow [`../redesign/README.md`](../redesign/README.md).

## Shell

- **Main app.** The pages use the existing `SiteHeader` with two new items, Partners and Chat. Chat shows the number of unread messages. The same two items go to the Study group of the app sidebar (`sidebar-data.ts`).
- **Moderation console.** The existing console shell gets a new sidebar group, Reports, with one item, Chat reports, and the number of open reports.

## Screens

Desktop artboards are 1440 px wide, phone artboards 390 px. Sample people and messages are invented.

| Artboard | Shows | Cards |
| --- | --- | --- |
| `c01-partners` | Partner search: Native speakers / All, language, level and interest filters, partner cards, links to my profile and to requests | CH-B4, CH-F3 |
| `c02-request-dialog` | Request with an introduction (10 to 300 characters), counter, daily limit | CH-B5, CH-F4 |
| `c03-requests` | Received and Sent tabs; chat requests and group invites in one list | CH-B5, CH-B14, CH-F4, CH-F10 |
| `c04-partner-profile` | Public profile with the main action, Report and Block | CH-F3, CH-F7 |
| `c05-my-profile` | My language profile, visibility in search, online status, link to blocked people | CH-B3, CH-F2 |
| `c06-chat` | List of chats and an open one to one chat | CH-B7, CH-F5 |
| `c07-chat-offline` | Lost connection: banner, Not sent with Retry, Sending | CH-F6 |
| `c08-report-dialog` | Report with a reason, details and "Also block" | CH-B10, CH-F7 |
| `c09-blocked-people` | People you blocked, with Unblock | CH-B10, CH-F7 |
| `c10-new-group` | New group: name, search, selected people, counter to 50 | CH-B14, CH-F10 |
| `c11-group-chat` | Group chat and the Group info panel, seen by the owner | CH-B15, CH-F11 |
| `c12-group-blocked-message` | Group with a collapsed message from a blocked person | CH-B10, CH-F7 |
| `c13-partners-mobile` | Partner search on a phone | CH-F3 |
| `c14-chat-list-mobile`, `c15-chat-mobile` | List and chat as separate phone screens | CH-F5, CH-F6 |
| `c16-new-group-mobile`, `c17-group-mobile`, `c19-group-info-mobile` | New group, group chat and Group info on a phone | CH-F10, CH-F11 |
| `c18-group-blocked-message-mobile` | Collapsed message on a phone | CH-F7 |
| `c20-partners-states` | Search, requests and profile: loading, empty, errors, limits, expired and cancelled requests, field errors | CH-F2, CH-F3, CH-F4, CH-F10 |
| `c21-chat-states` | One to one chat: message statuses, presence, connection, older messages, links, block, deleted account, warning, chat turned off | CH-F5 to CH-F8, CH-F12 |
| `c22-group-states` | Groups: name errors, limits, first messages, collapsed message, member views, leave, remove, new owner | CH-F7, CH-F10, CH-F11 |
| `c23-reports-queue` | Console: queue with status and reason filters | CH-B13, CH-F9 |
| `c24-report-review` | Console: attached messages, comments from people who reported, earlier warnings, decision form | CH-B13, CH-F9 |
| `c25-report-decision` | Console: confirmation of a decision | CH-F9 |
| `c26-reports-states` | Console: loading, empty, errors, closed by someone else, new report during review, receipts | CH-F9 |
| `c27-partners-dark`, `c28-requests-dark`, `c29-chat-dark`, `c30-group-dark` | Indigo dark, desktop | all frontend cards |
| `c31-chat-list-mobile-dark`, `c32-chat-mobile-dark`, `c33-group-mobile-dark` | Indigo dark, phone | all frontend cards |
| `c34-partners-teal`, `c35-group-teal` | Teal light | all frontend cards |
| `c36-reports-queue-dark` | Console queue, Indigo dark | CH-F9 |

Each artboard has `screens/<name>.png` and `source/<name>.dc.html`.

## Error codes and copy

Copy is English, as in the rest of the app. Names, numbers and times come from the response.

| Code or state | Where | Copy (title · detail) |
| --- | --- | --- |
| `PROFILE_REQUIRED` | Partner search | Tell us which languages you speak · We need your languages and level to find people for you. + Fill in my profile |
| Empty result | Partner search | No one matches these filters · Show everyone who speaks or learns this language, at any level. + Show all |
| Load failed | Partner search | Couldn’t load partners · Check your connection and try again. Your filters are kept. + Try again |
| `RATE_LIMITED` | Partner search | You are searching very fast · Wait 20 seconds, then we load the next results. |
| `RATE_LIMITED` | Request dialog | You have sent 10 requests today · You can send the next one tomorrow at 09:40. People you already asked can still answer. |
| `RATE_LIMITED` | Message field | You are sending messages very fast · Wait 6 seconds. Your message is saved in the field. |
| `RATE_LIMITED` | New group | You have created 5 groups today · You can create the next one tomorrow at 10:15. |
| `RATE_LIMITED` | Group invites | You have sent 30 invites today · You can invite more people tomorrow at 10:15. |
| `ALREADY_PENDING` | Request dialog | Emma has already sent you a request · You do not need to send another one. Accept it to open the chat. + Open requests |
| `NOT_ALLOWED` | Request dialog | We can’t send this request · This person can’t receive requests from you right now. |
| `NOT_ALLOWED` | Chat with a person who blocked you | You can’t send messages in this chat. (no reason is shown) |
| `NO_LONGER_ACTIVE`, expired | Received request | This request expired · Requests stay open for 14 days. You can send your own request to Sam. |
| `NO_LONGER_ACTIVE`, cancelled | Received request | Sam cancelled this request · It is no longer in your list. + Refresh the list |
| `NO_LONGER_ACTIVE`, expired | Group invite | This invite expired · Invites stay open for 14 days. Ask Marta for a new one. |
| `GROUP_FULL` | Group invite | This group is full · It already has 50 people. Ask Marta to make room, then join. Your invite stays open. |
| `CHAT_DISABLED`, for a time | Message field, requests | Your chat is turned off until 14 January, 12:00 · Reason: … You can read your chats, but you can’t write or send requests. |
| `CHAT_DISABLED`, permanent | Message field, requests | Your chat is turned off · Reason: … Decks, tests and topics still work. |
| Load failed | Chat | Couldn’t load this chat · Check your connection and try again. + Try again |
| Connection lost | Chat | No connection · We will send your message when you are back online. |
| Removed from a group | Group | You are no longer in this group · The owner removed you. You can’t see new messages. + Back to chats |
| `409` on a decision | Console | This report is already closed · Another moderator closed it at 11:20: warning. Your reason was not saved. + Refresh the report |
| `SELF_MODERATION` | Console | Another staff member must handle this · You sent this report, or it is about you. |
| `403` | Console | Access denied · Your account doesn’t have a moderation role. Ask a platform administrator. |
| Network failure | Console | Couldn’t reach the server · Retrying is safe: nothing is applied twice. + Retry |

Language profile, copy that the artboards do not have:

| Where | Copy |
| --- | --- |
| Labels and placeholders | Native languages, up to 3 · Choose languages · Choose a language · Choose your level · Search languages · No languages found. |
| Three native languages chosen | You have chosen 3 languages. Remove one to add another. |
| Missing value | Choose your native language. · Choose the language you are learning. · Choose your level. |
| Too long, too many | Use up to 80 characters. · Use up to 300 characters. · Choose up to 3 languages. · Choose up to 8 interests. |
| Characters that cannot be saved | This text has characters we can’t save. Type it again. |
| Load failed | Couldn’t load your profile · Check your connection and try again. + Try again |

Partner search and profile, copy that the artboards do not have:

| Where | Copy |
| --- | --- |
| Link to a request that waits for me | Answer the request. For screen readers: Answer the request from Emma, Open chat with Emma |
| Waiting time, `nextRequestAt` | You can send a new request from 26 January, 11:58. |
| Level filter | A1, beginner … B1, intermediate … as in the profile form |
| Nobody at all for a language | No one matches these filters · No one speaks or learns this language yet. Choose another language. (no button) |
| Next page failed | Couldn’t load more people. Check your connection and try again. + Try again |
| Hidden, unknown or own profile | This profile is not available · The person may have hidden it, or the link is wrong. |
| Load failed, profile | Couldn’t load this profile + Try again |
| Only for screen readers | Loading partners · 20 people shown. · Partner profile (heading of a page without a profile) |

Copy of chat requests (CH-F4) that is not drawn:

| Where | Copy |
| --- | --- |
| Errors under the introduction | Write a short introduction. · Write at least 10 characters. · Use up to 300 characters. · This text has characters we can’t save. Type it again. · Check this field. |
| Request sent | Request sent · The chat opens when Emma accepts. |
| `RATE_LIMITED` with a wait of up to a minute | You can’t send a request yet · Wait 34 seconds, then try again. Your text is still here. |
| Sending failed | Couldn’t send your request · Check your connection and try again. Your text is still here. |
| `ALREADY_PENDING`, my own request | You have already sent Emma a request · You do not need to send another one. It stays open for 14 days. + Open requests |
| `NOT_ALLOWED`, the chat is already open | You already have a chat with Emma · You do not need a request to write there. + Open chat |
| `NOT_ALLOWED` with `nextRequestAt` | … + You can send a new request from 31 January, 12:04. |
| `NOT_FOUND` in the dialog | This profile is not available · The person may have hidden it. |
| The text cannot be sent to this person | Your text is not saved · Copy it if you want to use it for someone else. |
| `PROFILE_REQUIRED` in the dialog | Tell us which languages you speak · You need a language profile to send a request. + Fill in my profile |
| Before cancelling | James will no longer see it. You can write to James again from 31 January, 12:04. |
| Answer or cancelling failed | Couldn’t send your answer. Check your connection and try again. · Couldn’t cancel the request. Check your connection and try again. |
| `NO_LONGER_ACTIVE`, accepted | You have already accepted this request / James accepted this request · Your chat with James is open. + Open James’s profile |
| `NO_LONGER_ACTIVE`, other states | You have already declined this request · You have already cancelled this request |
| `NOT_FOUND` of a request | This request is not available any more · It is no longer in your list. + Refresh the list |
| Accepted by the other person, live | James accepted your request + Open chat |
| Lists | Couldn’t load your requests · Check your connection and try again. + Try again · Load more requests · Couldn’t load more requests. Check your connection and try again. |
| Only for screen readers | Send a request to Emma · Accept and chat with Sam · Decline the request from Sam · Cancel request to James · New request from Sam. · Loading requests |

After a decline the request stays in the sender’s list, because the service still returns it as open. The page never tells the sender about it.

Copy of the chat screen (CH-F5) that is not drawn:

| Where | Copy |
| --- | --- |
| No chat is open, desktop | Choose a chat to read its messages. |
| Unknown chat or a chat of other people | This chat is not available · The link is wrong, or you are not in this chat. + Back to chats |
| List | Couldn’t load your chats · Check your connection and try again. + Try again · Load more chats · Couldn’t load more chats. Check your connection and try again. |
| Preview in the list | You: … · This message was deleted. · No messages yet |
| Number of unread messages from 100 | 99+ |
| Older messages failed | Couldn’t load older messages. + Try again |
| First message of a chat, which was the introduction | Emma accepted your request. This was the first message. · You accepted Emma’s request. This was the first message. |
| Link to my own message, in the dialog | It leads outside Dash Stack. |
| Group without a name | Group |
| Only for screen readers | Open chat · Messages with Emma · Messages with a deleted account · 3 unread · Loading chats · Loading messages · Emma: … · 5 new messages from Emma |

All other copy is in the `source/` files.

## Interaction rules

- A message is never lost. It appears at once as Sending, then Sent, Read or Not sent with Retry. The text stays on screen until the server saves it.
- Declining is silent: the sender is not told. Blocking and reporting are silent too.
- Reading older messages is not interrupted. New ones show as a "2 new messages" button at the bottom.
- A chat opens at the "New messages" line, or at the end when nothing is new. New messages move the screen only while the person is at the end, and never past the first new one.
- A message is read when it has been on the screen of a visible tab for 400 ms. Passing a chat does not read it. In a background tab nothing is read and nothing moves. The "New messages" line stays until the chat is opened again or the tab goes to the background.
- Days start at midnight on the device of the person.
- Links ask for confirmation before they open. Only `http://` and `https://` addresses without a user name are links. The dialog shows the address where the link really leads, with a foreign alphabet in the host as `xn--…`.
- Enter sends, Shift+Enter adds a line.
- Destructive actions (block, remove, leave, turn off chat) open a confirmation. Cancel comes first and takes initial focus.
- A moderator sees only the messages attached to the report. The screen says that the view is recorded in the audit log.

## Accessibility and layout

- On desktop the list and the chat stand side by side. On a phone they are separate screens with a back button, and Group info is its own screen.
- Status is never colour-only: Online, typing…, Sending and Not sent are words.
- New messages are announced through `aria-live="polite"`, and focus does not move. More than three at once are only counted. The list of messages itself is not live, or older messages would be read out. Errors use `role="alert"`.
- Focus is visible on every control: 2px `ring` outline.
- Fields keep visible labels, and errors appear under the field.

## Not drawn

- Age checks, corrections, push and email notifications, voice, calls, files and open topic groups. They come after the first version, see the backlog.
- The new items in the app sidebar; follow [`../redesign/sidebar.md`](../redesign/sidebar.md).
- Ending a restriction early in the console. Follow the decision form in `c24` and the confirmation in `c25`.
- Tablet widths. Use the desktop layout while two columns fit, then the phone layout.
