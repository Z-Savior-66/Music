import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { EventEmitter } from 'node:events'
import { PLAYER_EVENT_NAME } from '@common/ipcNames'
import { registerRendererEvents } from './winRendererEvent'

let emitter: EventEmitter

beforeEach(() => {
  emitter = new EventEmitter()
  ;(globalThis as any).s = { event_list: emitter }
})

afterEach(() => {
  delete (globalThis as any).s
})

describe('list 事件转发', () => {
  it('list_music_clear 应发到 list_music_clear 通道', () => {
    const sent: Array<{ name: string, params: unknown }> = []
    const off = registerRendererEvents((name, params) => { sent.push({ name, params }) })
    emitter.emit('list_music_clear', ['a', 'b'])
    off()
    expect(sent).toEqual([{ name: PLAYER_EVENT_NAME.list_music_clear, params: ['a', 'b'] }])
  })

  it('列表全量数据变化仍走 list_data_overwire 通道', () => {
    const sent: Array<{ name: string, params: unknown }> = []
    const off = registerRendererEvents((name, params) => { sent.push({ name, params }) })
    const data = { defaultList: [], loveList: [], userList: [], tempList: [] }
    emitter.emit('list_data_overwrite', data)
    off()
    expect(sent).toEqual([{ name: PLAYER_EVENT_NAME.list_data_overwire, params: data }])
  })
})
