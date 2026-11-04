import { describe, it, expect } from 'vitest'
import { findCollectedList } from './sourceList'

const lists: S.List.UserListInfo[] = [
  { id: 'a', name: '甲', source: 'wy', sourceListId: '123', locationUpdateTime: null },
  { id: 'b', name: '乙', source: 'kw', sourceListId: '123', locationUpdateTime: null },
]

describe('findCollectedList', () => {
  it('按来源与原始 id 命中已收藏歌单', () => {
    expect(findCollectedList(lists, 'kw', '123')?.id).toBe('b')
  })

  it('不同来源的相同 id 不会误判', () => {
    expect(findCollectedList(lists, 'tx', '123')).toBeUndefined()
  })

  it('排行榜前缀与歌单裸 id 不互相命中', () => {
    const withBoard: S.List.UserListInfo[] = [
      { id: 'c', name: '榜', source: 'wy', sourceListId: 'board__123', locationUpdateTime: null },
    ]
    expect(findCollectedList(withBoard, 'wy', '123')).toBeUndefined()
  })
})
