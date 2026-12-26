import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/http'
import {
  acceptsReceipt,
  receiptSizeError,
  reconciliationApi,
  validRunFilter,
  type CallPermit,
} from '@/features/tenant/callReconciliation'

const sample: CallPermit = {
  token: '49e61ee2-c9b7-4d5e-92b3-4d9eba6f6c75',
  tenantCode: 'alpha',
  runId: '9007199254740993',
  rootRunId: '29',
  operationId: 'model:1',
  generation: 1,
  state: 'QUARANTINED',
  status: 'PENDING',
  claimedAt: '2026-12-26T12:00:00Z',
  resourceKey: 'provider:4',
  providerId: '4',
  clientRequestId: '9bbf0785-4fb4-4523-ab36-03beaf4bc568',
  attemptId: '0e4ca510-c172-4d33-94f9-811b8a041a02',
  bodySha256: 'a'.repeat(64),
  keyId: null,
  evidenceId: null,
  outcome: null,
  inputTokens: null,
  outputTokens: null,
  operatorId: null,
  recordedAt: null,
  disputeReason: null,
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('外呼对账', () => {
  it('preserves decimal run identifiers above Number.MAX_SAFE_INTEGER', () => {
    for (const id of ['', ' 42 ', sample.runId, '9223372036854775807'])
      expect(validRunFilter(id)).toBe(true)
    for (const id of ['-1', '0', '1.5', '1e6', ' 1 2 ', '9223372036854775808'])
      expect(validRunFilter(id)).toBe(false)
  })

  it('only permits a pending quarantined call in the selected tenant', () => {
    expect(acceptsReceipt(sample, 'alpha')).toBe(true)
    expect(acceptsReceipt(sample, 'beta')).toBe(false)
    expect(acceptsReceipt({ ...sample, state: 'RELEASED' }, 'alpha')).toBe(false)
    expect(acceptsReceipt({ ...sample, token: '../other' }, 'alpha')).toBe(false)
    for (const status of ['WAITING_TERMINAL', 'LEGACY', 'DISPUTED', 'SETTLED'] as const) {
      expect(acceptsReceipt({ ...sample, status }, 'alpha')).toBe(false)
    }
  })

  it('validates file length before any network call', () => {
    const post = vi.spyOn(apiClient, 'post')
    expect(receiptSizeError(0)).toContain('为空')
    expect(receiptSizeError(8192)).toBe('')
    expect(receiptSizeError(8193)).toContain('超过')
    const file = new File([''], 'empty')
    const signal = new AbortController().signal
    expect(() => reconciliationApi.settle('alpha', sample, file, signal)).toThrow('不符合核销要求')
    expect(() => reconciliationApi.settle('beta', sample, new File(['x'], 'file'), signal)).toThrow(
      '不符合核销要求',
    )
    expect(post).not.toHaveBeenCalled()
  })

  it('sends the unmodified File with no envelope, encoding or client-side verdict', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 'SETTLED' })
    const signal = new AbortController().signal
    const file = new File([new Uint8Array(8192)], 'proof.json', { type: 'application/json' })
    await reconciliationApi.settle('alpha', sample, file, signal)
    expect(post).toHaveBeenCalledWith(
      '/agent-runtime/call-reconciliations/' + sample.token + '/settle',
      file,
      {
        headers: { 'Content-Type': 'application/octet-stream' },
        signal,
      },
    )
    expect(post.mock.calls[0]?.[1]).toBe(file)
  })

  it('rejects a mixed tenant response instead of presenting the wrong permit', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ records: [sample] })
    await expect(
      reconciliationApi.page(
        { tenantCode: 'beta', pageNum: 1, pageSize: 20 },
        new AbortController().signal,
      ),
    ).rejects.toThrow('租户不一致')
  })
})
