import { describe, it, expect } from 'vitest'
import { buildTopInsertPositions } from './position'

describe('buildTopInsertPositions', () => {
  it('批量插入 3 项时旧数据整体后移 3 位', () => {
    expect(buildTopInsertPositions(3, ['n1', 'n2', 'n3', 'o1', 'o2'])).toEqual([
      { id: 'o1', position: 3 },
      { id: 'o2', position: 4 },
    ])
  })

  it('批量插入 1 项时旧数据后移 1 位', () => {
    expect(buildTopInsertPositions(1, ['n1', 'o1'])).toEqual([{ id: 'o1', position: 1 }])
  })

  it('没有旧数据时返回空数组', () => {
    expect(buildTopInsertPositions(2, ['n1', 'n2'])).toEqual([])
  })
})
