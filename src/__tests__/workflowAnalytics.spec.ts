import { describe, it, expect } from 'vitest'
import { ratio, duration } from '@/features/operations/analytics'
import { hasAccess, APP_PERMISSION, APP_ROLE } from '@/features/auth/authorization'
describe('workflow analytics', () => {
  it('distinguishes a measured zero from no observations', () => {
    expect(ratio(0, 0)).toBe('—')
    expect(ratio(0, 3)).toBe('0.0% (0/3)')
    expect(ratio(2, 3)).toBe('66.7% (2/3)')
    expect(duration(0)).toBe('0 ms')
    expect(duration(null)).toBe('—')
  })
  it('requires all data scopes or the platform administrator role', () => {
    const scopes = [
      APP_PERMISSION.workflowAuditRead,
      APP_PERMISSION.agentRunRead,
      APP_PERMISSION.instanceRead,
    ]
    const policy = {
      requiredAllPermissions: scopes,
      requiredAnyRoles: [APP_ROLE.platformAdministrator],
    }
    for (const missing of scopes) {
      expect(
        hasAccess({ roles: [], permissions: scopes.filter((s) => s !== missing) }, policy),
      ).toBe(false)
    }
    expect(hasAccess({ roles: [], permissions: scopes }, policy)).toBe(true)
    expect(hasAccess({ roles: [APP_ROLE.platformAdministrator], permissions: [] }, policy)).toBe(
      true,
    )
  })
})
