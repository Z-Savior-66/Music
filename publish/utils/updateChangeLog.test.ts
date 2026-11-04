import { createRequire } from 'node:module'
import { describe, it, expect } from 'vitest'

// updateChangeLog.js 是发布脚本的 CommonJS 模块，只能经 createRequire 加载。
// 该模块加载时只读取 package.json / version.json / changeLog.md，不写任何文件，
// 因此引入本测试不会产生落盘副作用。
const require = createRequire(import.meta.url)
const { insertChangeLog } = require('./updateChangeLog.js') as {
  insertChangeLog: (changeLog: string, log: string) => string
}

// 输入一律写死为常量：真实 CHANGELOG.md 会随发布变化，不能作为断言依据。
const TITLE = '# 更新日志'
const PREV_VERSION_HEADING = '## [1.2.0](https://example.com/compare/v1.1.0...v1.2.0) - 2026-01-01'
const NEXT_VERSION_HEADING = '## [1.3.0](https://example.com/compare/v1.2.0...v1.3.0) - 2026-02-02'

const CRLF_CHANGELOG = [
  TITLE,
  '',
  '本文件记录用户可感知的变化。',
  '',
  PREV_VERSION_HEADING,
  '',
  '### 修复',
  '',
  '- 上一条记录',
  '',
].join('\r\n')

const LF_CHANGELOG = [
  TITLE,
  '',
  '本文件记录用户可感知的变化。',
  '',
  PREV_VERSION_HEADING,
  '',
  '### 修复',
  '',
  '- 上一条记录',
  '',
].join('\n')

const PLAIN_VERSION_CHANGELOG = [
  TITLE,
  '',
  '## 1.0.0 - 2026-01-01',
  '',
  '- 上一条记录',
  '',
].join('\n')

const CHANGELOG_WITH_NON_VERSION_HEADING = [
  TITLE,
  '',
  PREV_VERSION_HEADING,
  '',
  '- 上一条记录',
  '',
  '## 1. 说明',
  '',
  '版本标题只允许 `## x.y.z` 形式。',
  '',
].join('\n')

const NEW_ENTRY = [NEXT_VERSION_HEADING, '', '- 新增设置项'].join('\n')
const NEW_ENTRY_WITH_TRAILING_EOL = `${[NEXT_VERSION_HEADING, '', '- 新增设置项'].join('\n')}\n`

// 生产环境的真实形状：调用方的日志正文来自 CRLF 文件，本身就带 CRLF 结尾。
// 只用 LF 结尾的 log 测不出「\r 被留下」和「split/join 归一化被删」这两类回归。
const CRLF_NEW_ENTRY_WITH_TRAILING_EOL = [NEXT_VERSION_HEADING, '', '- 新增设置项', ''].join('\r\n')

// 两个版本标题：只有这样才能区分「插在第一条之前」与「插在最后一条之前」。
const TWO_VERSION_CHANGELOG = [
  TITLE,
  '',
  '## 1. 说明',
  '',
  '版本标题只允许 `## x.y.z` 形式。',
  '',
  PREV_VERSION_HEADING,
  '',
  '- 上一条记录',
  '',
  '## 1.1.0 - 2025-12-01',
  '',
  '- 更早的记录',
  '',
].join('\n')

describe('insertChangeLog', () => {
  it('CRLF 文件把新条目插到首条版本记录之前，标题仍在第一行', () => {
    const output = insertChangeLog(CRLF_CHANGELOG, NEW_ENTRY)

    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeGreaterThan(-1)
    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeLessThan(output.indexOf(PREV_VERSION_HEADING))
    expect(output.slice(0, output.indexOf('\r\n'))).toBe(TITLE)
    // 输出沿用输入的 CRLF，不混入裸 LF
    expect(output.replace(/\r\n/g, '')).not.toContain('\n')
  })

  it('LF 文件同样插到首条版本记录之前，输出保持 LF', () => {
    const output = insertChangeLog(LF_CHANGELOG, NEW_ENTRY)

    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeGreaterThan(-1)
    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeLessThan(output.indexOf(PREV_VERSION_HEADING))
    expect(output.slice(0, output.indexOf('\n'))).toBe(TITLE)
    expect(output).not.toContain('\r')
  })

  it('版本标题不带方括号时也能命中', () => {
    const output = insertChangeLog(PLAIN_VERSION_CHANGELOG, NEW_ENTRY)

    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeGreaterThan(-1)
    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeLessThan(output.indexOf('## 1.0.0 - 2026-01-01'))
    // 新条目紧贴原首条版本记录，说明插入点正是该标题
    expect(output).toContain(`${NEXT_VERSION_HEADING}\n\n- 新增设置项\n\n## 1.0.0 - 2026-01-01`)
  })

  it('把 `## 1. 说明` 这类标题当作正文，不当作版本记录', () => {
    const output = insertChangeLog(CHANGELOG_WITH_NON_VERSION_HEADING, NEW_ENTRY)
    const newEntryIndex = output.indexOf(NEXT_VERSION_HEADING)

    expect(newEntryIndex).toBeGreaterThan(-1)
    expect(newEntryIndex).toBeLessThan(output.indexOf(PREV_VERSION_HEADING))
    expect(newEntryIndex).toBeLessThan(output.indexOf('## 1. 说明'))
    // 除插入新条目外，原有内容逐字节保持不变
    expect(output).toBe(CHANGELOG_WITH_NON_VERSION_HEADING.replace(
      PREV_VERSION_HEADING,
      `${NEW_ENTRY}\n\n${PREV_VERSION_HEADING}`,
    ))
  })

  it('日志正文里的 `$&` / `$1` 按字面量保留', () => {
    const log = [NEXT_VERSION_HEADING, '', '- 修复元字符 $& 与 $1 被吞掉的问题'].join('\n')
    const output = insertChangeLog(LF_CHANGELOG, log)

    expect(output).toContain('$&')
    expect(output).toContain('$1')
    expect(output).toContain('- 修复元字符 $& 与 $1 被吞掉的问题')
  })

  it('调用方日志自带尾换行时，条目后只留一个空行', () => {
    const output = insertChangeLog(LF_CHANGELOG, NEW_ENTRY_WITH_TRAILING_EOL)

    expect(output).toContain(`- 新增设置项\n\n${PREV_VERSION_HEADING}`)
    expect(output).not.toContain('\n\n\n')
  })

  it('CRLF 文件配 CRLF 结尾的日志时不产生 \\r\\r\\n', () => {
    const output = insertChangeLog(CRLF_CHANGELOG, CRLF_NEW_ENTRY_WITH_TRAILING_EOL)

    expect(output).toContain(`- 新增设置项\r\n\r\n${PREV_VERSION_HEADING}`)
    // 残留孤立 \r 时，CRLF 归一化后会在行尾留下双回车
    expect(output).not.toContain('\r\r\n')
    // 混入裸 LF 说明 log 内的行尾没有被转换成文件的 eol
    expect(output.replace(/\r\n/g, '')).not.toContain('\n')
  })

  it('正文里出现的不在行首的版本号不会被当作插入点', () => {
    const changeLog = [
      TITLE,
      '',
      '历史记录里提到 ## 9.9.9 这个版本号。',
      '',
      PREV_VERSION_HEADING,
      '',
      '- 上一条记录',
      '',
    ].join('\n')

    expect(insertChangeLog(changeLog, NEW_ENTRY)).toBe(changeLog.replace(
      PREV_VERSION_HEADING,
      `${NEW_ENTRY}\n\n${PREV_VERSION_HEADING}`,
    ))
  })

  it('只插入一次，不会在每个版本标题前都插一遍', () => {
    const output = insertChangeLog(TWO_VERSION_CHANGELOG, NEW_ENTRY)

    expect(output.split(NEXT_VERSION_HEADING).length - 1).toBe(1)
  })

  it('插入点在首条版本标题之前，而不是最后一条之前', () => {
    const output = insertChangeLog(TWO_VERSION_CHANGELOG, NEW_ENTRY)

    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeLessThan(output.indexOf(PREV_VERSION_HEADING))
    expect(output.indexOf(NEXT_VERSION_HEADING)).toBeLessThan(output.indexOf('## 1.1.0 - 2025-12-01'))
    expect(output).toBe(TWO_VERSION_CHANGELOG.replace(
      PREV_VERSION_HEADING,
      `${NEW_ENTRY}\n\n${PREV_VERSION_HEADING}`,
    ))
  })
})
