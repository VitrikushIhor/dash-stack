import { ChatConnection } from './chat-connection'

/** Placeholder: CH-F5 adds the list of chats and the open chat. */
export function ChatPage() {
  return (
    <main className='mx-auto max-w-7xl px-4 py-8 sm:px-8'>
      <h1 className='text-3xl font-bold tracking-tight'>Chats</h1>
      <ChatConnection />
    </main>
  )
}
