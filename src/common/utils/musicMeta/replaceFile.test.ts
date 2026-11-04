import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

// replaceFile.js 是 CommonJS 源码，用相对路径 require 才能绕开 @common 别名
const require = createRequire(import.meta.url)
const { replaceFile } = require('./replaceFile.js') as {
  replaceFile: (tempPath: string, targetPath: string) => Promise<void>
}

let dir: string

beforeEach(async() => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'meta-replace-'))
})

afterEach(async() => {
  await fs.rm(dir, { recursive: true, force: true })
})

describe('replaceFile', () => {
  it('用临时文件覆盖目标文件并移除临时文件', async() => {
    const target = path.join(dir, 'a.flac')
    const temp = path.join(dir, 'a.flac.smtemp')
    await fs.writeFile(target, 'old')
    await fs.writeFile(temp, 'new')
    await replaceFile(temp, target)
    await expect(fs.readFile(target, 'utf8')).resolves.toBe('new')
    await expect(fs.access(temp)).rejects.toThrow()
  })

  it('临时文件不存在时 reject 且目标文件原样保留', async() => {
    const target = path.join(dir, 'b.flac')
    await fs.writeFile(target, 'old')
    await expect(replaceFile(path.join(dir, 'missing'), target)).rejects.toThrow()
    await expect(fs.readFile(target, 'utf8')).resolves.toBe('old')
  })
})
