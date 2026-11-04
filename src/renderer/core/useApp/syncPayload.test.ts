import { describe, it, expect } from 'vitest'
import { buildEnableServerPayload } from './syncPayload'

describe('buildEnableServerPayload', () => {
  it('携带局域网绑定开关', () => {
    expect(buildEnableServerPayload({
      'sync.enable': true,
      'sync.server.port': '23332',
      'sync.server.bindLan': true,
    })).toEqual({ enable: true, port: '23332', bindLan: true })
  })

  it('关闭状态同样保留该字段', () => {
    expect(buildEnableServerPayload({
      'sync.enable': false,
      'sync.server.port': '23332',
      'sync.server.bindLan': false,
    })).toEqual({ enable: false, port: '23332', bindLan: false })
  })
})
