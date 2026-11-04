import { describe, it, expect } from 'vitest'
import { isRedirectStatus, resolveRedirectUrl } from './redirect'

describe('isRedirectStatus', () => {
  it('识别需要跟随的状态码', () => {
    expect([301, 302, 303, 307, 308].every(isRedirectStatus)).toBe(true)
  })

  it('不把其余状态码当作重定向', () => {
    expect(isRedirectStatus(200)).toBe(false)
    expect(isRedirectStatus(206)).toBe(false)
    expect(isRedirectStatus(416)).toBe(false)
    expect(isRedirectStatus(undefined)).toBe(false)
  })
})

describe('resolveRedirectUrl', () => {
  it('相对地址按原请求的协议与主机补全', () => {
    expect(resolveRedirectUrl('/cdn/a.mp3', 'https://a.com/x/y.mp3')).toBe('https://a.com/cdn/a.mp3')
  })

  it('已经是绝对地址时保持原样', () => {
    expect(resolveRedirectUrl('https://b.com/z.mp3', 'https://a.com/x/y.mp3')).toBe('https://b.com/z.mp3')
  })
})
