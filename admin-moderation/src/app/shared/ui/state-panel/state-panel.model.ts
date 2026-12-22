export type StatePanelKind = 'denied' | 'not-found' | 'self-moderation' | 'network-error'

export type KindStyle = { icon: string; iconClass: string; role: 'alert' | 'status' }

export const KIND_STYLES: Record<StatePanelKind, KindStyle> = {
  denied: { icon: 'lucideLock', iconClass: 'text-muted-foreground', role: 'status' },
  'not-found': { icon: 'lucideSearch', iconClass: 'text-muted-foreground', role: 'status' },
  'self-moderation': { icon: 'lucideUser', iconClass: 'text-warning-foreground', role: 'status' },
  'network-error': { icon: 'lucideWifiOff', iconClass: 'text-destructive', role: 'alert' },
}
