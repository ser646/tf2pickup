import { describe, expect, it } from 'vitest'
import { makeConnectString } from './make-connect-string'

describe('makeConnectString()', () => {
  it('preserves a configured dynamic-DNS hostname for player connections', async () => {
    await expect(
      makeConnectString({
        address: 'tf2newbie-pickup.myaddr.dev',
        port: 27015,
        password: 'secret',
      }),
    ).resolves.toBe('connect tf2newbie-pickup.myaddr.dev:27015; password secret')
  })

  it('preserves an IP address when that is the configured public address', async () => {
    await expect(
      makeConnectString({
        address: '95.49.138.151',
        port: '27015',
        password: undefined,
      }),
    ).resolves.toBe('connect 95.49.138.151:27015')
  })
})
