import { type ReactNode } from 'react'
import {
  BookOpen,
  Calendar,
  ClipboardList,
  GraduationCap,
  MessagesSquare,
  Settings,
  UserSearch,
  UsersRound,
} from 'lucide-react'
import { ROUTES, env } from '@/shared/config'
import { type NavItem, type SidebarData } from '../types'

const SOCIAL_CHAT_ITEMS: NavItem[] = [
  { title: 'Partners', url: ROUTES.partners, icon: UserSearch },
  { title: 'Chat', url: ROUTES.chat, icon: MessagesSquare },
]

export const getSidebarData = (
  slug?: string,
  dueBadge?: ReactNode
): SidebarData => ({
  navGroups: [
    {
      title: 'Study',
      items: [
        {
          title: 'Vocabulary',
          icon: BookOpen,
          items: [
            {
              title: 'My Decks',
              badge: dueBadge,
              url: ROUTES.vocabDecks,
            },
            {
              title: 'Catalog',
              url: ROUTES.vocabCatalog,
            },
            {
              title: 'Create deck',
              url: ROUTES.vocabCreateDeck,
            },
          ],
        },
        {
          title: 'Learning',
          icon: GraduationCap,
          items: [
            {
              title: 'Tests',
              url: ROUTES.learningTests,
            },
            {
              title: 'My tests',
              url: ROUTES.learningTestsMine,
            },
            {
              title: 'Topics',
              url: ROUTES.learningTopics,
            },
            {
              title: 'My topics',
              url: ROUTES.learningTopicsMine,
            },
          ],
        },
        ...(env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED ? SOCIAL_CHAT_ITEMS : []),
      ],
    },
    {
      title: 'Workspace',
      items: [
        {
          title: 'Organizations',
          url: ROUTES.organizations,
          icon: UsersRound,
        },
        ...(slug
          ? [
              {
                title: 'Tasks',
                url: ROUTES.orgTasks(slug),
                icon: ClipboardList,
              },
              {
                title: 'Calendar',
                url: ROUTES.orgCalendar(slug),
                icon: Calendar,
              },
            ]
          : []),
      ],
    },
    {
      title: 'Account',
      items: [
        {
          title: 'Settings',
          url: ROUTES.settings,
          icon: Settings,
        },
      ],
    },
  ],
})

export const sidebarData: SidebarData = getSidebarData()
