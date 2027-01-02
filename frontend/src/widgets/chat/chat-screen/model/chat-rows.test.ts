import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conversation, History, Message } from '@/entities/conversation'
import { CHAT_ROW, type ChatRow, buildChatRows } from './chat-rows'

const ME = 'olena'
const EMMA = 'emma'

const messageOf = (
  seq: number,
  senderId: string,
  createdAt: string,
  changes: Partial<Message> = {}
): Message => ({
  id: `m${seq}`,
  conversationId: 'chat-1',
  seq,
  kind: 'TEXT',
  senderId,
  clientMessageId: `c${seq}`,
  body: `Text ${seq}`,
  createdAt,
  ...changes,
})

const CONVERSATION: Conversation = {
  id: 'chat-1',
  kind: 'DIRECT',
  title: null,
  partner: {
    userId: EMMA,
    displayName: 'Emma',
    avatarKey: null,
    about: null,
    nativeLanguages: ['en'],
    learningLanguage: 'uk',
    learningLevel: 'A2',
    interests: [],
  },
  lastMessage: null,
  updatedAt: '2027-01-02T10:00:00Z',
  unreadCount: 0,
  lastReadSeq: 0,
  partnerLastReadSeq: 0,
}

type Options = { hasOlder?: boolean; lineAfterSeq?: number | null }

function rowsOf(
  messages: Message[],
  { hasOlder = false, lineAfterSeq = null }: Options = {},
  conversation = CONVERSATION
) {
  const history: History = { messages, hasOlder, ahead: [] }

  return buildChatRows({ conversation, history, myUserId: ME, lineAfterSeq })
}

const describeRow = (row: ChatRow): string => {
  if (row.kind !== CHAT_ROW.MESSAGE) return row.kind

  return `${row.message.seq}${row.isLastOfGroup ? ' end' : ''}`
}

describe('buildChatRows', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/Kyiv')
  })

  afterEach(() => vi.unstubAllEnvs())

  it('should group messages of one author without a long pause', () => {
    const rows = rowsOf([
      messageOf(1, EMMA, '2027-01-02T10:00:00Z'),
      messageOf(2, EMMA, '2027-01-02T10:04:00Z'),
      messageOf(3, EMMA, '2027-01-02T10:10:00Z'),
      messageOf(4, ME, '2027-01-02T10:10:30Z'),
    ])

    expect(rows.map(describeRow)).toEqual([
      'DAY',
      '1',
      '2 end',
      '3 end',
      '4 end',
    ])
  })

  it('should start a day at midnight of the device', () => {
    const rows = rowsOf([
      messageOf(1, EMMA, '2027-01-01T21:59:00Z'),
      messageOf(2, EMMA, '2027-01-01T22:01:00Z'),
    ])

    expect(rows.map(describeRow)).toEqual(['DAY', '1 end', 'DAY', '2 end'])
  })

  it('should put the line before the first unread message of another person', () => {
    const rows = rowsOf(
      [
        messageOf(1, EMMA, '2027-01-02T10:00:00Z'),
        messageOf(2, ME, '2027-01-02T10:01:00Z'),
        messageOf(3, EMMA, '2027-01-02T10:02:00Z'),
        messageOf(4, EMMA, '2027-01-02T10:03:00Z'),
      ],
      { lineAfterSeq: 1 }
    )

    expect(rows.map(describeRow)).toEqual([
      'DAY',
      '1 end',
      '2 end',
      'UNREAD',
      '3',
      '4 end',
    ])
  })

  it('should not show the line for my own messages', () => {
    const rows = rowsOf([messageOf(1, ME, '2027-01-02T10:00:00Z')], {
      lineAfterSeq: 0,
    })

    expect(rows.map(describeRow)).toEqual(['DAY', '1 end'])
  })

  it('should not change the loaded rows when older messages come', () => {
    const older = messageOf(1, EMMA, '2027-01-02T10:00:00Z')
    const loaded = [
      messageOf(2, EMMA, '2027-01-02T10:01:00Z'),
      messageOf(3, ME, '2027-01-02T10:02:00Z'),
    ]

    const before = rowsOf(loaded, { hasOlder: true })
    const after = rowsOf([older, ...loaded])

    expect(before.map(describeRow)).toEqual(['2 end', '3 end'])
    expect(after.slice(-before.length)).toEqual(before)
  })

  it.each([
    [EMMA, 'You accepted Emma’s request. This was the first message.'],
    [ME, 'Emma accepted your request. This was the first message.'],
  ])('should tell whose request opened the chat: %s', (senderId, text) => {
    const [first] = rowsOf([
      messageOf(1, senderId, '2027-01-02T10:00:00Z', { clientMessageId: null }),
    ])

    expect(first).toEqual({ kind: CHAT_ROW.START, key: 'start', text })
  })

  it('should not tell it for a chat without an introduction or a partner', () => {
    const message = messageOf(1, EMMA, '2027-01-02T10:00:00Z')
    const introduction = { ...message, clientMessageId: null }

    expect(rowsOf([message]).map(({ kind }) => kind)).not.toContain('START')
    expect(
      rowsOf([introduction], {}, { ...CONVERSATION, partner: null }).map(
        ({ kind }) => kind
      )
    ).not.toContain('START')
  })
})
