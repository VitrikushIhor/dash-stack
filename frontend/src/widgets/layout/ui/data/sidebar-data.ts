import { type ReactNode } from 'react'
import {
  BookOpen,
  Calendar,
  ClipboardList,
  GraduationCap,
  Settings,
  UsersRound,
} from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { type SidebarData } from '../types'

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
              url: `${ROUTES.vocabDecks}?create-deck=true`,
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
