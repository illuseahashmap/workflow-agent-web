import 'vue-router'
import type { AppPermission, AppRole } from '@/features/auth'

export type NavigationIcon =
  | 'definitions'
  | 'instances'
  | 'assignments'
  | 'agents'
  | 'tools'
  | 'access'
  | 'tenants'
  | 'audit'
  | 'analysis'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    public?: boolean
    immersive?: boolean
    requiredAnyRoles?: readonly AppRole[]
    requiredAnyPermissions?: readonly AppPermission[]
    requiredAllPermissions?: readonly AppPermission[]
    navigation?: {
      label: string
      icon: NavigationIcon
      order: number
    }
  }
}
