import { DepRules, SheriffConfig } from '@softarc/sheriff-core'

const DOMAINS = [
  'content-review',
  'lineage-moderation',
  'moderation-cases',
  'content-deletion',
  'platform-admin',
] as const

const SHARED = 'domain:shared'
const SHELL = 'domain:shell'

const domainRules = Object.fromEntries(
  DOMAINS.map((domain) => [`domain:${domain}`, [`domain:${domain}`, SHARED, 'type:testing']])
)

const depRules: DepRules = {
  root: ['domain:*', 'type:*'],

  ...domainRules,
  [SHELL]: [SHELL, SHARED, 'type:testing', ...DOMAINS.map((domain) => `domain:${domain}`)],
  [SHARED]: [SHARED, 'type:testing'],

  'type:feature-*': [
    'type:ui',
    'type:data',
    'type:model',
    'type:shared-api',
    'type:shared-state',
    'type:shared-ui',
    'type:shared-util',
    'type:shared-generated',
    'type:testing',
  ],
  'type:shell': [
    'type:shell',
    'type:feature-*',
    'type:shared-api',
    'type:shared-state',
    'type:shared-ui',
    'type:shared-util',
    'type:shared-generated',
    'type:testing',
  ],
  'type:ui': ['type:model', 'type:shared-ui', 'type:shared-util', 'type:testing'],
  'type:data': [
    'type:model',
    'type:shared-api',
    'type:shared-state',
    'type:shared-generated',
    'type:shared-util',
    'type:testing',
  ],
  'type:model': ['type:shared-util', 'type:testing'],

  'type:shared-ui': ['type:shared-ui', 'type:shared-util', 'type:testing'],
  'type:shared-api': [
    'type:shared-api',
    'type:shared-generated',
    'type:shared-util',
    'type:testing',
  ],
  'type:shared-state': ['type:shared-state', 'type:shared-api', 'type:shared-util', 'type:testing'],
  'type:shared-util': ['type:shared-util', 'type:testing'],
  'type:shared-generated': ['type:shared-generated'],
  'type:testing': [
    'type:shared-api',
    'type:shared-state',
    'type:shared-ui',
    'type:shared-util',
    'type:shared-generated',
    'type:testing',
  ],
}

export const config: SheriffConfig = {
  entryFile: 'src/main.ts',
  modules: {
    'src/app': {
      domains: {
        '<domain>': {
          '<layer>': ['domain:<domain>', 'type:<layer>'],
        },
      },
      shell: {
        '<layer>': [SHELL, 'type:shell'],
      },
      shared: {
        '<layer>': [SHARED, 'type:shared-<layer>'],
        ui: {
          'confirm-dialog': [SHARED, 'type:shared-ui'],
          'copy-id': [SHARED, 'type:shared-ui'],
          'data-table': [SHARED, 'type:shared-ui'],
          'page-header': [SHARED, 'type:shared-ui'],
          'reason-field': [SHARED, 'type:shared-ui'],
          'receipt-card': [SHARED, 'type:shared-ui'],
          skeletons: [SHARED, 'type:shared-ui'],
          'state-panel': [SHARED, 'type:shared-ui'],
          'virtual-table': [SHARED, 'type:shared-ui'],
          helm: {
            '<component>': {
              src: [SHARED, 'type:shared-ui'],
            },
          },
        },
      },
      testing: [SHARED, 'type:testing'],
    },
  },
  depRules,
}
