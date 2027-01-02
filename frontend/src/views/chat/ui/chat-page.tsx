import { unauthorized } from 'next/navigation'
import { getCurrentUser } from '@/entities/user/server'
import { ChatScreen } from '@/widgets/chat/chat-screen'
import { UserLoadFailed } from './user-load-failed'

const UNAUTHORIZED_STATUS = 401

/**
 * The server reads nothing about chats: the browser has to read them after it connects anyway, and
 * messages must not stay in the router cache.
 */
export async function ChatPage() {
  const { data: user, statusCode } = await getCurrentUser()
  if (statusCode === UNAUTHORIZED_STATUS) unauthorized()

  return (
    // The height of the screen without the header of 4rem and its border.
    <main className='mx-auto h-[calc(100dvh-4rem-1px)] max-w-7xl md:p-8'>
      <h1 className='sr-only'>Chats</h1>
      {user ? <ChatScreen myUserId={user.id} /> : <UserLoadFailed />}
    </main>
  )
}
