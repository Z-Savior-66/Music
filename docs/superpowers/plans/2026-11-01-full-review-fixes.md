# 全项目审查问题修复实施计划（第二批）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复全项目审查中确认的 13 个缺陷：下载列表顶部插入排序、重复收藏判定、清空歌单事件通道、同步服务重启后的局域网绑定、CHANGELOG 写入位置与日期解析、发布配置与脚本、构建产物与运行时环境变量、启动失败处理、数据库工作线程故障、下载重定向、FLAC 封面写入、前端列表竞态、失效通道与无效迁移键。

**Architecture:** 沿用项目既有模式：把缺陷逻辑从依赖 `window` / `electron` / 数据库连接的模块里剥成纯函数（`position.ts`、`sourceList.ts`、`syncPayload.ts`、`redirect.ts`、`replaceFile.js`），在同目录的 `*.test.ts` 里用 vitest（`environment: 'node'`、`include: ['src/**/*.test.ts']`）锁住行为；无法剥离的部分做最小接线，用类型检查、ESLint 与全量用例回归验证。不引入新依赖。

**Tech Stack:** TypeScript 5.9、Electron 37.6.1、Vue 3.3、Webpack 5、Vitest 4、Node 22+（本地 24.x）。

**Spec:** 本次全项目审查结论（见下方「Spec 摘录」，2026-11-01，工作树无未提交改动时采集）。

## Spec 摘录

- 下载 `downloadInfoSave` 顶部插入用 `newList.slice(downloadInfos.length - 1)` 计算重排起点，少偏移 1 位；批量 ≥2 时新插入的最后一项被写成 `position: 0`，旧数据只后移 1 位。`statements.ts` 按 `position ASC` 读，重启后顺序错乱。
- `songList/Detail/action.ts` 存 `sourceListId: id`（原始 id），查重却比 `"${source}__${id}"`，永不命中；重复收藏走首次收藏分支，`my_list.id` 由 `source + toMD5(listId)` 确定性生成，第二次 INSERT 主键冲突。
- `commonRenderers/list/winRendererEvent.ts:40` 把 `list_music_clear` 发到 `PLAYER_EVENT_NAME.list_data_overwire`；渲染端该通道的处理器按 `{defaultList,loveList,userList,tempList}` 解构，收到 `string[]` 抛 TypeError，且真正的 `list_music_clear` 前端永远收不到。
- `useApp/useSync.ts` 启动时下发的 `enable_server` 载荷缺 `bindLan`；`winMain/rendererEvent/sync.ts` 判的是 `data.data.bindLan === true`，`useSettingSync.ts` 的 watch 又不是 `immediate`。重启后服务退回只绑 `127.0.0.1`。
- `publish/utils/updateChangeLog.js` 的正则在整份 CHANGELOG 里只命中末尾的 `## [0.1.0]`，新日志被追加到文件末尾。
- `publish/utils/parseChangelog.js` 正则只有 2 个捕获组，却读 `versionMatch[3]`，全部记录的 `date` 为 `undefined`。
- `build-config/build-pack.js` 的 github `publish` 没有 `releaseType`，electron-publish 默认 `draft`（`node_modules/electron-publish/out/GitHubPublisher.js:52`），`publish=always` 上传的产物对外不可见。
- `package.json` 中 20 个以 `build-pack.js` 结尾的 `publish:*` 叶子脚本都不先编译，直接打包上一次的 `dist/`。
- `publish/index.js` 的上传/编译步骤全部注释，版本号更新在 `try` 之外，失败只还原版本文件，进程仍以 0 退出。
- 三个渲染进程生产配置 `devtool: 'source-map'`，`dist/` 内 32 个 `.map` 会被打进安装包。
- 主进程生产配置 `DefinePlugin` 把整个 `process.env` 替换成 `{"NODE_ENV":"production"}`，产物里出现 `({"NODE_ENV":"production"}).COMPUTERNAME`，`sync/utils.ts:13` 在 Windows 上永远取不到计算机名。
- `app.ts:102` 在 `second-instance` 且主窗口不存在时 `app.quit()`，冷启动初始化阶段再启动一次会杀掉正在启动的实例。
- `index.ts:17-23` 的 `initAppSetting().then(...)` 没有 `.catch`，初始化失败后是无窗口无提示的僵尸进程。
- `worker/utils/index.ts` 建 Worker 后没有 `error` / `exit` 监听，工作线程崩溃后所有数据库调用永久挂起。
- `common/utils/download/Downloader.ts:141` 只处理 301/302，且把 `Location` 原样传给 `__httpFetch`；相对地址进 `new URL()` 直接抛错。
- `common/utils/musicMeta/flacMeta.js:44-57` 先 `unlink` 原文件再 `rename` 临时文件，rename 失败时原音频已被删除，且只 `console.log`。
- `views/List/MusicList/useListInfo.js:17-24` 先赋值再判 `id != props.listId`，快速切换歌单时旧请求覆盖新数据。
- `views/List/MyList/index.vue:207` 的 `watch(() => userLists, ...)` 依赖引用，`userLists` 是 `reactive([])` 且用 `splice` 原地改，回调永不触发。
- `renderer/utils/ipc.ts:504` 的 `setPlayerAction` 发出 `player_action_set_buttons`，主进程无处理器、前端无调用方（任务栏按钮实际走 `player_status` → `setThumbarButtons`）。
- `common/utils/migrateSetting.ts:97` 写入 `list.isShowAlbumName`，该键在 `defaultSetting.ts` 与 `app_setting.d.ts` 中都不存在。

**已复核并撤回的结论（不得作为任务实施）：**

- `Downloader` 续传的 `total -= 10` / `total += downloaded` 算术**正确**：`content-length = T - S + 10`，减去 10 再加上已下载的 `S` 恰好等于 `T`，`__handleDiffChunk` 剥掉的正是这 10 字节。完成判定不会少 10 字节。
- `mainWindowChannel.ts` 确实处理 `set_playback_rate`，桌面歌词倍速链路完整。
- `asar.smartUnpack: false` 已实测可正常加载原生模块。
- `request_user_api_cancel` 前端用 `rendererSend`、主进程用 `mainHandle` 注册，`send` 与 `handle` 不互通，该取消请求被静默丢弃。**该缺陷需要与 `mainIpc` 的发送方校验一起设计**，本计划不单列任务（见 Self-Review 的范围说明）。

**明确不在本计划范围（需单独设计）：**

Electron `contextIsolation` / `sandbox` 改造；`mainIpc` 全局发送方 `senderFrame` 校验；`openAPI` 鉴权与 CORS；`request.ts` 用请求头判断 `JSON.parse`；`build-pack.js` 中三项不存在的 `node_modules/electron-font-manager/*` 与 `legalTrademarks: 'S'`；`desktop_lyric.d.ts` 的重复联合成员；`withProxy.js` 的 `DP_NO_PROXY` 语义（README 已改为推荐直接执行 `npm install` / `npm run pack`）。

## Global Constraints

- 所有代码文件 UTF-8 无 BOM；注释写意图与约束，不写变更说明。
- 一切输出使用简体中文（代码标识符沿用项目既有英文命名）。
- 不新增运行时依赖。
- 不执行 `git add` / `commit` / `push`，除非用户明确要求 —— 每个任务的收尾步骤是「等待用户确认后提交」，执行者不得自行提交。
- 单元测试命令：`npx vitest run <file>`；全量 `npx vitest run`（当前基线：19 个文件、246 个用例全绿）。
- 类型检查：`npx tsc --noEmit -p src/main/tsconfig.json`、`npx tsc --noEmit -p src/renderer/tsconfig.json`（当前基线均通过）。
- ESLint：`npx eslint <file>`。
- 本次改动不新增任何用户可见文案，因此不涉及 `src/lang/` 三个语言文件。

## Review Focus

- **批量收藏/下载的排序**：一次勾选 3 首歌曲下载并选择「添加到顶部」，重启应用后下载列表的顺序应与添加时一致，新歌曲在前且内部顺序不变。
- **重复收藏同一在线歌单**：第二次点收藏应弹出「已在歌单中」的确认框；确认后走刷新分支，绝不能因为主键冲突而报错。
- **同步服务重启后局域网可达**：勾选「允许局域网连接」并开启同步服务后重启应用，局域网内的设备应仍能连上，不需要手动改一次设置。
- **下载地址重定向**：歌曲地址返回 302 且 `Location` 为相对路径（如 `/cdn/x.mp3`）时，下载应正常完成。
- **封面写入失败**：给 FLAC 写入封面时若替换步骤失败，原音频文件必须仍然存在且可播放。

## File Structure

| 文件 | 责任 |
| --- | --- |
| `src/main/worker/dbService/modules/download/position.ts` | 纯函数：按插入点计算旧记录的新位置 |
| `src/renderer/store/list/sourceList.ts` | 纯函数：按「来源 + 原始 id」查找已收藏歌单 |
| `src/renderer/core/useApp/syncPayload.ts` | 纯函数：构造 `enable_server` 载荷 |
| `src/common/utils/download/redirect.ts` | 纯函数：判定重定向状态码、补全 `Location` |
| `src/common/utils/musicMeta/replaceFile.js` | 单职责：用临时文件原子替换目标文件 |
| `src/main/modules/commonRenderers/list/winRendererEvent.test.ts` | 事件转发通道的回归测试 |
| `src/common/utils/migrateSetting.test.ts` | 追加无效键用例（已存在） |

其余任务只改既有文件，不新增模块。

---

### Task 1: 下载列表顶部插入的排序修正

**Files:**
- Create: `src/main/worker/dbService/modules/download/position.ts`
- Test: `src/main/worker/dbService/modules/download/position.test.ts`
- Modify: `src/main/worker/dbService/modules/download/index.ts:70-83`

**Interfaces:**
- Consumes: 无
- Produces:
  - `export const buildTopInsertPositions = (newItemCount: number, idsAfterInsert: readonly string[]): Array<{ id: string, position: number }>`
  - 约定：只返回 `idsAfterInsert` 中下标 `>= newItemCount` 的元素（即插入点之后的旧数据），其 `position` 等于它在整个新顺序中的下标。

- [ ] **Step 1: 写失败测试**

```ts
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/main/worker/dbService/modules/download/position.test.ts`
Expected: FAIL（`Cannot find module './position'`）

- [ ] **Step 3: 实现 `buildTopInsertPositions`**

新建 `position.ts`：用 `idsAfterInsert.slice(newItemCount).map((id, index) => ({ id, position: newItemCount + index }))` 返回。注释说明：新数据的 `position` 已由 `toDBDownloadInfo` 写成 `0..newItemCount-1`，本函数只负责把插入点之后的旧数据挪到新位置。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/main/worker/dbService/modules/download/position.test.ts`
Expected: PASS（3 passed）

- [ ] **Step 5: 接线到 `downloadInfoSave`**

`index.ts` 的 `top` 分支改为：

```ts
    insertDownloadList(
      toDBDownloadInfo(downloadInfos),
      buildTopInsertPositions(downloadInfos.length, newList.map(info => info.id)),
    )
```

`arrUnshift(newList, downloadInfos)` 与 `list = newList` 保持不变，并补上 `import { buildTopInsertPositions } from './position'`。

- [ ] **Step 6: 校验**

Run: `npx vitest run src/main`、`npx tsc --noEmit -p src/main/tsconfig.json`、`npx eslint src/main/worker/dbService/modules/download/position.ts src/main/worker/dbService/modules/download/index.ts`
Expected: 全部通过

- [ ] **Step 7: 等待用户确认后提交**

```bash
git add src/main/worker/dbService/modules/download/position.ts src/main/worker/dbService/modules/download/position.test.ts src/main/worker/dbService/modules/download/index.ts
git commit -m "修复批量下载添加到顶部后顺序错乱的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 重复收藏判定改为「来源 + 原始 id」

**Files:**
- Create: `src/renderer/store/list/sourceList.ts`
- Test: `src/renderer/store/list/sourceList.test.ts`
- Modify: `src/renderer/views/songList/Detail/action.ts:16`

**Interfaces:**
- Consumes: `S.List.UserListInfo`（`{ id, name, source?, sourceListId?, locationUpdateTime }`）、`S.OnlineSource`（`'kw' | 'kg' | 'tx' | 'wy' | 'mg'`）
- Produces:
  - `export const findCollectedList = (lists: S.List.UserListInfo[], source: S.OnlineSource, sourceListId: string): S.List.UserListInfo | undefined`
  - 约定：命中条件为 `l.source === source && l.sourceListId === sourceListId`。`sourceListId` 保存的是上游原始 id（歌单为裸 id，排行榜为 `board__<id>`），因此必须连同 `source` 一起比较。

- [ ] **Step 1: 写失败测试**

```ts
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/renderer/store/list/sourceList.test.ts`
Expected: FAIL（`Cannot find module './sourceList'`）

- [ ] **Step 3: 实现 `findCollectedList`**

新建 `sourceList.ts`，返回 `lists.find(l => l.source === source && l.sourceListId === sourceListId)`。注释说明：`sourceListId` 存的是上游原始 id，排行榜场景带 `board__` 前缀，因此必须连同 `source` 一起比较，否则不同平台的同号歌单会互相命中。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/renderer/store/list/sourceList.test.ts`
Expected: PASS（3 passed）

- [ ] **Step 5: 接线到 `addSongListDetail`**

`action.ts:16` 的 `const targetList = userLists.find(l => l.sourceListId == listId)` 改为 `const targetList = findCollectedList(userLists, source, id)`，补上 import。

`:31` 的 `sourceListId: id` 与 `:30` 的 `id: \`${source}_${toMD5(listId)}\`` **保持不变** —— `syncSourceList` 用 `sourceListId` 直接调 `getListDetailAll(sourceListId, source, true)`，只有裸 id 才能正确刷新。

- [ ] **Step 6: 校验**

Run: `npx vitest run src/renderer`、`npx tsc --noEmit -p src/renderer/tsconfig.json`、`npx eslint src/renderer/store/list/sourceList.ts src/renderer/views/songList/Detail/action.ts`
Expected: 全部通过

- [ ] **Step 7: 等待用户确认后提交**

```bash
git add src/renderer/store/list/sourceList.ts src/renderer/store/list/sourceList.test.ts src/renderer/views/songList/Detail/action.ts
git commit -m "修复重复收藏同一歌单时提示不出现并报错的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: 清空歌单事件发送到正确通道

**Files:**
- Modify: `src/main/modules/commonRenderers/list/winRendererEvent.ts:39-41`
- Modify: `src/main/modules/commonRenderers/list/rendererEvent.ts:45-47`
- Test: `src/main/modules/commonRenderers/list/winRendererEvent.test.ts`

**Interfaces:**
- Consumes: `PLAYER_EVENT_NAME.list_music_clear` 与 `PLAYER_EVENT_NAME.list_data_overwire`（`src/common/ipcNames.ts`）、`S.List.ListActionMusicClear`（即 `string[]`）
- Produces: 无新导出。`registerRendererEvents(sendEvent)` 在 `list_music_clear` 事件触发时，向 `sendEvent` 传入的通道名由 `list_data_overwire` 改为 `list_music_clear`。

- [ ] **Step 1: 写失败测试**

```ts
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/main/modules/commonRenderers/list/winRendererEvent.test.ts`
Expected: FAIL —— 第一例收到的通道是 `list_data_overwire`

- [ ] **Step 3: 改正通道名与参数名**

`winRendererEvent.ts:40` 改为 `sendEvent<S.List.ListActionMusicClear>(PLAYER_EVENT_NAME.list_music_clear, ids)`。

`rendererEvent.ts:45-47` 把解构出的 `listId` 改名为 `ids`（该通道载荷本来就是 `string[]`，改名前语义是错的）：

```ts
  mainHandle<S.List.ListActionMusicClear>(PLAYER_EVENT_NAME.list_music_clear, async({ params: ids }) => {
    await global.s.event_list.list_music_clear(ids, false)
  })
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/main/modules/commonRenderers/list/winRendererEvent.test.ts`
Expected: PASS（2 passed）

- [ ] **Step 5: 校验**

Run: `npx tsc --noEmit -p src/main/tsconfig.json`、`npx eslint src/main/modules/commonRenderers/list/`
Expected: 通过

- [ ] **Step 6: 等待用户确认后提交**

```bash
git add src/main/modules/commonRenderers/list/winRendererEvent.ts src/main/modules/commonRenderers/list/winRendererEvent.test.ts src/main/modules/commonRenderers/list/rendererEvent.ts
git commit -m "修复清空歌单时列表数据被误当作全量数据覆盖的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 同步服务启动载荷携带局域网开关

**Files:**
- Create: `src/renderer/core/useApp/syncPayload.ts`
- Test: `src/renderer/core/useApp/syncPayload.test.ts`
- Modify: `src/renderer/core/useApp/useSync.ts:52-62`

**Interfaces:**
- Consumes: `S.Sync.EnableServer`（`{ enable: boolean, port: string, bindLan?: boolean }`）
- Produces:
  - `export const buildEnableServerPayload = (setting: Pick<S.AppSetting, 'sync.enable' | 'sync.server.port' | 'sync.server.bindLan'>): S.Sync.EnableServer`
  - 约定：`port` 保持字符串；`bindLan` 必须来自设置，不得省略。

- [ ] **Step 1: 写失败测试**

```ts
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/renderer/core/useApp/syncPayload.test.ts`
Expected: FAIL（`Cannot find module './syncPayload'`）

- [ ] **Step 3: 实现 `buildEnableServerPayload`**

新建 `syncPayload.ts`，返回 `{ enable: setting['sync.enable'], port: setting['sync.server.port'], bindLan: setting['sync.server.bindLan'] }`。注释说明：主进程按 `bindLan === true` 决定监听地址，缺字段会被当成 `false` 而退回只监听 `127.0.0.1`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/renderer/core/useApp/syncPayload.test.ts`
Expected: PASS（2 passed）

- [ ] **Step 5: 接线到 `useSync.ts`**

把 `useSync.ts` 中 `case 'server':` 下的 `data: { enable: ..., port: ... }` 改为 `data: buildEnableServerPayload(appSetting)`，补上 import。

- [ ] **Step 6: 校验**

Run: `npx vitest run src/renderer/core/useApp/`、`npx tsc --noEmit -p src/renderer/tsconfig.json`、`npx eslint src/renderer/core/useApp/syncPayload.ts src/renderer/core/useApp/useSync.ts`
Expected: 通过

- [ ] **Step 7: 等待用户确认后提交**

```bash
git add src/renderer/core/useApp/syncPayload.ts src/renderer/core/useApp/syncPayload.test.ts src/renderer/core/useApp/useSync.ts
git commit -m "修复重启后同步服务局域网设备无法连接的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 5: CHANGELOG 新版本写入顶部并解析日期

**Files:**
- Modify: `publish/utils/updateChangeLog.js:24-29`（抽出 `insertChangeLog` 并导出）
- Modify: `publish/utils/parseChangelog.js:24`

**Interfaces:**
- Produces: `module.exports.insertChangeLog = (changeLog: string, log: string) => string` —— 返回插好新条目的全文，新条目位于文件标题之后、第一条版本记录之前，且沿用原文件的换行风格。
- 约定：`parseChangelog` 返回项的 `date` 为 `YYYY-MM-DD` 字符串。

- [ ] **Step 1: 运行检查确认当前行为**

Run:
```bash
node -e "const m=require('./publish/utils/updateChangeLog.js');process.exit(typeof m.insertChangeLog==='function'?0:1)"
```
Expected: 退出码 1（`insertChangeLog` 尚不存在）

- [ ] **Step 2: 运行检查确认日期解析错误**

Run:
```bash
node -e "const fs=require('fs');const {parseChangelog}=require('./publish/utils/parseChangelog');parseChangelog(fs.readFileSync('CHANGELOG.md','utf8')).then(v=>{console.log(v[0]);process.exit(v[0].date?0:1)})"
```
Expected: 退出码 1，打印的 `date` 为 `undefined`

- [ ] **Step 3: 抽出插入函数并改正插入点**

在 `updateChangeLog.js` 的 `updateChangeLog` 定义之前加入：

```js
// 新条目必须插到文件标题之后的第一条版本记录之前。
// 原正则要求版本号带方括号，而现有标题是 `## 2.12.3` 的无链接形式，
// 全文件只有末尾的旧条目能命中，导致新版本被追加到文件末尾。
const versionHeadingRxp = /^(?=##\s+\[?\d)/m
const insertChangeLog = (changeLog, log) => {
  const eol = changeLog.includes('\r\n') ? '\r\n' : '\n'
  const entry = log.split(/\r?\n/).join(eol) + eol + eol
  // 用函数式替换，避免日志正文里的 `$&` 之类被当成替换模式
  return changeLog.replace(versionHeadingRxp, () => entry)
}
```

把 `updateChangeLog` 里的 `fs.writeFileSync(changelogPath, changeLog.replace(...), 'utf-8')` 改为 `fs.writeFileSync(changelogPath, insertChangeLog(changeLog, log), 'utf-8')`。

在文件末尾 `module.exports = async newVerNum => {...}` 之后追加：

```js
module.exports.insertChangeLog = insertChangeLog
```

- [ ] **Step 4: 修正日期捕获组**

`parseChangelog.js` 的 `currentDate = versionMatch[3]` 改为 `versionMatch[2]`（正则只有版本号与日期两个捕获组）。

- [ ] **Step 5: 重跑检查确认通过**

Run: 先跑 Step 1 的命令，再跑：

```bash
node -e "const fs=require('fs');const {insertChangeLog}=require('./publish/utils/updateChangeLog.js');const out=insertChangeLog(fs.readFileSync('CHANGELOG.md','utf8'),'## [9.9.9](x) - 2026-11-01');const a=out.indexOf('## [9.9.9]'),b=out.indexOf('## 2.12.3');console.log({a,b});process.exit(a>0&&a<b?0:1)"
node -e "const fs=require('fs');const {parseChangelog}=require('./publish/utils/parseChangelog');parseChangelog(fs.readFileSync('CHANGELOG.md','utf8')).then(v=>{console.log(v[0]);process.exit(v[0].date==='2026-04-14'?0:1)})"
```
Expected: Step 1 命令退出码 0；第二条输出 `{ a: 12, b: 42 }`（`a` 为 `## [9.9.9]` 的下标、`b` 为 `## 2.12.3` 的下标，只需满足 `0 < a < b`）且退出码 0；第三条输出 `{ version: '2.12.3', date: '2026-04-14', ... }` 且退出码 0

- [ ] **Step 6: 等待用户确认后提交**

```bash
git add publish/utils/updateChangeLog.js publish/utils/parseChangelog.js
git commit -m "修复新版本日志被追加到文件末尾的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 6: 发布产物对外可见、先编译、失败可感知

**Files:**
- Modify: `build-config/build-pack.js:47-53`
- Modify: `package.json`（20 个 `publish:*` 叶子脚本）
- Modify: `publish/index.js:16-46`

**Interfaces:**
- Produces: 无新导出。`publish` 配置块增加 `releaseType: 'release'`。

- [ ] **Step 1: 增加发布类型**

`build-pack.js` 的 `publish` 数组元素改为：

```js
  publish: [
    {
      provider: 'github',
      owner: 'Z-Savior-66',
      repo: 'Music',
      // electron-publish 缺省按 draft 上传，发布的产物在 Releases 页面不可见，
      // 自动更新也拿不到；必须显式声明为正式发布
      releaseType: 'release',
    },
  ],
```

- [ ] **Step 2: 叶子发布脚本先编译**

对 `package.json` 中值为 `node build-config/build-pack.js ... publish=always` 的 20 个 `publish:*` 脚本，在值前面加 `node build-config/pack.js && `，例如：

```
"publish:win:setup:x64": "node build-config/pack.js && node build-config/build-pack.js target=win arch=x64 type=setup publish=always"
```

值为 `npm run ...` 的聚合脚本（`publish:win:portable`）不加前缀，避免重复编译。

- [ ] **Step 3: 让 `publish/index.js` 如实报告并保留版本还原能力**

把 `const bak = await updateVersionFile(...)` 改为在 `try` 外用 `let bak` 声明、在 `try` 内赋值，这样版本文件写到一半失败也能走还原分支。`catch` 分支必须先判 `bak` 是否存在：

```js
    if (bak) {
      fs.writeFileSync(path.join(__dirname, './version.json'), bak.version_bak + '\n', 'utf-8')
      fs.writeFileSync(path.join(__dirname, '../package.json'), bak.pkg_bak + '\n', 'utf-8')
      console.log(chalk.blue('版本信息还原完成'))
    } else {
      console.log(chalk.yellow('版本文件尚未写入，无需还原'))
    }
    process.exitCode = 1
```

收尾日志改为：

```js
    console.log(chalk.green('版本号与 CHANGELOG 已更新。'))
    console.log(chalk.yellow('本次未编译、未上传任何安装包；发布请使用 npm run publish:win:setup:x64 等命令。'))
```

- [ ] **Step 4: 校验**

Run:
```bash
node -e "const p=require('./package.json');const bad=Object.entries(p.scripts).filter(([k,v])=>/^publish:/.test(k)&&v.includes('build-pack.js')&&!v.includes('build-config/pack.js'));console.log(bad);process.exit(bad.length?1:0)"
node -e "const p=require('./package.json');const n=Object.entries(p.scripts).filter(([k,v])=>/^publish:/.test(k)&&v.includes('build-config/pack.js')).length;console.log('已加编译前缀:',n);process.exit(n===20?0:1)"
grep -n "releaseType" build-config/build-pack.js
grep -n "版本号与 CHANGELOG 已更新\|process.exitCode = 1" publish/index.js
```
Expected: 第一条无输出且退出码 0；第二条输出 `已加编译前缀: 20` 且退出码 0；第三、四条各输出对应行号

- [ ] **Step 5: 等待用户确认后提交**

```bash
git add build-config/build-pack.js package.json publish/index.js
git commit -m "修复发布的安装包不可见且可能打入旧代码的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 7: 生产构建去掉 source map 并保留运行时环境变量

**Files:**
- Modify: `build-config/main/webpack.config.prod.js:37-41`
- Modify: `build-config/renderer/webpack.config.prod.js:38`
- Modify: `build-config/renderer-lyric/webpack.config.prod.js:18`
- Modify: `build-config/renderer-scripts/webpack.config.prod.js:17`

**Interfaces:**
- Produces: 无新导出。主进程产物中 `process.env.COMPUTERNAME` 保持运行时读取；`dist/` 不再产出 `.map`。

- [ ] **Step 1: 主进程只替换 `NODE_ENV`**

`build-config/main/webpack.config.prod.js` 的：

```js
    new webpack.DefinePlugin({
      'process.env': {
        NODE_ENV: '"production"',
      },
    }),
```

改为：

```js
    // 只替换 NODE_ENV。整体替换 process.env 会让 process.env.COMPUTERNAME
    // 这类运行时读取被内联成 undefined，Windows 上取不到计算机名。
    new webpack.DefinePlugin({
      'process.env.NODE_ENV': '"production"',
    }),
```

项目内主进程只有 `src/main/modules/sync/utils.ts` 一处读取 `NODE_ENV` 之外的环境变量，该改动不会影响其他逻辑。

- [ ] **Step 2: 三个渲染配置关闭 source map**

把 `build-config/renderer/webpack.config.prod.js`、`build-config/renderer-lyric/webpack.config.prod.js`、`build-config/renderer-scripts/webpack.config.prod.js` 中的 `devtool: 'source-map'` 改为 `devtool: false`（与主进程配置一致）。

- [ ] **Step 3: 全量构建并验证**

Run: `node build-config/pack.js`
Expected: 四个构建全部 `build success`，正常退出

Run:
```bash
grep -o "({\"NODE_ENV\":\"production\"})\.[A-Za-z_]*" dist/main.js | head -3
ls dist/*.map 2>/dev/null | wc -l
grep -c "process.env.COMPUTERNAME" dist/main.js
```
Expected: 第一条无输出（不再出现整体替换后的属性访问）；第二条 `0`；第三条 ≥1

- [ ] **Step 4: 等待用户确认后提交**

```bash
git add build-config/main/webpack.config.prod.js build-config/renderer/webpack.config.prod.js build-config/renderer-lyric/webpack.config.prod.js build-config/renderer-scripts/webpack.config.prod.js
git commit -m "优化发布包体积并修复局域网设备名显示

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 8: 启动阶段的单实例与初始化失败处理

**Files:**
- Modify: `src/main/app.ts:90-105`
- Modify: `src/main/index.ts:1-24`

**Interfaces:**
- Consumes: `parseEnvParams`（`src/main/utils`，签名 `(argv?: string[]) => { cmdParams, deeplink }`）、`dialog`（electron）、`log`（`@common/utils`）
- Produces: 无新导出。

- [ ] **Step 1: 第二个实例不再杀掉启动中的进程**

`src/main/app.ts` 的 `second-instance` 处理里，`else { app.quit() }` 改为：

```ts
    } else {
      // 主窗口尚未创建说明应用仍在初始化，此时退出会杀掉正在启动的进程；
      // 只保留第二个实例带来的深链接，交给后续初始化流程消费。
      const envParams = parseEnvParams(argv)
      if (envParams.deeplink) global.envParams.deeplink = envParams.deeplink
    }
```

- [ ] **Step 2: 初始化失败时给出可见错误并退出**

`src/main/index.ts`：

- 首行改为 `import { app, dialog } from 'electron'`
- 补充 `import { log } from '@common/utils'`
- `init` 改为：

```ts
const init = () => {
  console.log('init')
  void initAppSetting().then(() => {
    registerModules()
    global.s.event_app.app_inited()
  }).catch((err: Error) => {
    log.error(err)
    dialog.showErrorBox('启动失败', `应用初始化失败，程序将退出。\n\n${err?.message ?? String(err)}`)
    app.exit(1)
  })
}
```

- [ ] **Step 3: 校验**

Run: `npx tsc --noEmit -p src/main/tsconfig.json`、`npx eslint src/main/app.ts src/main/index.ts`
Expected: 通过，无未使用变量告警

- [ ] **Step 4: 等待用户确认后提交**

```bash
git add src/main/app.ts src/main/index.ts
git commit -m "修复重复启动会互相关闭并完善初始化失败提示

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 9: 数据库工作线程异常时明确告知并退出

**Files:**
- Modify: `src/main/worker/utils/index.ts:1-14`

**Interfaces:**
- Consumes: `app`、`dialog`（electron）、`log`（`@common/utils`）
- Produces: `createDBServiceWorker()` 返回值不变（`Comlink.Remote<S.WorkerDBSeriveListTypes>`）。

- [ ] **Step 1: 绑定错误与退出监听**

```ts
import { Worker } from 'node:worker_threads'
import * as Comlink from 'comlink'
import nodeEndpoint from 'comlink/dist/esm/node-adapter'
import { app, dialog } from 'electron'
import { log } from '@common/utils'

export type DBSeriveTypes = Comlink.Remote<S.WorkerDBSeriveListTypes>

export const createDBServiceWorker = () => {
  const worker: Worker = new Worker(new URL(
    /* webpackChunkName: 'dbService.worker' */
    '../dbService',
    import.meta.url,
  ))
  // 数据库工作线程是应用全部数据的入口，线程一旦消失，Comlink 调用会永久挂起，
  // 界面只会表现为无响应。这里统一改为显式报错并退出，避免用户面对卡死的窗口。
  worker.on('error', (err) => {
    log.error(err)
    dialog.showErrorBox('数据服务异常', `数据库工作线程出错，程序将退出。\n\n${err?.message ?? String(err)}`)
    app.exit(1)
  })
  worker.on('exit', (code) => {
    // 正常退出（0）发生在应用关闭流程中，不需要打扰用户
    if (code === 0) return
    log.error(new Error(`数据库工作线程异常退出，退出码 ${code}`))
    dialog.showErrorBox('数据服务异常', '数据库工作线程已停止，程序将退出。')
    app.exit(1)
  })
  return Comlink.wrap<S.WorkerDBSeriveListTypes>(nodeEndpoint(worker))
}
```

- [ ] **Step 2: 校验**

Run: `npx tsc --noEmit -p src/main/tsconfig.json`、`npx eslint src/main/worker/utils/index.ts`
Expected: 通过

- [ ] **Step 3: 等待用户确认后提交**

```bash
git add src/main/worker/utils/index.ts
git commit -m "修复数据库服务异常后界面无响应的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 10: 下载重定向支持相对地址与更多 3xx

**Files:**
- Create: `src/common/utils/download/redirect.ts`
- Test: `src/common/utils/download/redirect.test.ts`
- Modify: `src/common/utils/download/Downloader.ts:141-149`

**Interfaces:**
- Produces:
  - `export const isRedirectStatus = (statusCode: number | undefined): boolean` —— 301/302/303/307/308 返回 `true`，其余（含 `undefined`）返回 `false`。
  - `export const resolveRedirectUrl = (location: string, baseUrl: string): string` —— 以 `new URL(location, baseUrl).toString()` 解析，相对地址按原请求的协议与主机补全。
- 约定：`resolveRedirectUrl` 对非法输入抛出 `TypeError`，由 `Downloader.__httpFetch` 内新增的 `try/catch` 转成 `__handleError`。

- [ ] **Step 1: 写失败测试**

```ts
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/common/utils/download/redirect.test.ts`
Expected: FAIL（`Cannot find module './redirect'`）

- [ ] **Step 3: 实现两个函数**

新建 `redirect.ts`，纯函数、不引入 `http` 依赖。注释说明：部分 CDN 返回相对 `Location`，直接交给 `new URL()` 会抛 `ERR_INVALID_URL`，必须带上原地址作为基准。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/common/utils/download/redirect.test.ts`
Expected: PASS（4 passed）

- [ ] **Step 5: 接线到 `Downloader.__httpFetch`**

把 `Downloader.ts:141-149` 的整段重定向处理替换为：

```ts
          if (isRedirectStatus(response.statusCode) && response.headers.location && this.redirectNum < this.maxRedirectNum) {
            console.log('current url:', url)
            console.log('redirect to:', response.headers.location)
            redirected = true
            this.redirectNum++
            try {
              this.__httpFetch(resolveRedirectUrl(response.headers.location, url), options)
            } catch (error: any) {
              this.__handleError(error)
            }
            return
          }
```

并补上 `import { isRedirectStatus, resolveRedirectUrl } from './redirect'`。

- [ ] **Step 6: 校验**

Run: `npx vitest run src/common/utils/download/`、`npx tsc --noEmit -p src/main/tsconfig.json`、`npx eslint src/common/utils/download/redirect.ts src/common/utils/download/Downloader.ts`
Expected: 通过

- [ ] **Step 7: 等待用户确认后提交**

```bash
git add src/common/utils/download/redirect.ts src/common/utils/download/redirect.test.ts src/common/utils/download/Downloader.ts
git commit -m "修复部分下载地址重定向后失败的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 11: FLAC 封面写入不再先删原文件

**Files:**
- Create: `src/common/utils/musicMeta/replaceFile.js`
- Test: `src/common/utils/musicMeta/replaceFile.test.ts`
- Modify: `src/common/utils/musicMeta/flacMeta.js:43-57`

**Interfaces:**
- Produces: `exports.replaceFile = (tempPath: string, targetPath: string) => Promise<void>` —— 用 `fs.promises.rename` 把临时文件覆盖到目标路径（Node 在目标已存在时直接覆盖），任一步失败以 reject 返回且目标文件保持原样。

- [ ] **Step 1: 写失败测试**

```ts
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

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'meta-replace-'))
})

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

describe('replaceFile', () => {
  it('用临时文件覆盖目标文件并移除临时文件', async () => {
    const target = path.join(dir, 'a.flac')
    const temp = path.join(dir, 'a.flac.smtemp')
    await fs.writeFile(target, 'old')
    await fs.writeFile(temp, 'new')
    await replaceFile(temp, target)
    await expect(fs.readFile(target, 'utf8')).resolves.toBe('new')
    await expect(fs.access(temp)).rejects.toThrow()
  })

  it('临时文件不存在时 reject 且目标文件原样保留', async () => {
    const target = path.join(dir, 'b.flac')
    await fs.writeFile(target, 'old')
    await expect(replaceFile(path.join(dir, 'missing'), target)).rejects.toThrow()
    await expect(fs.readFile(target, 'utf8')).resolves.toBe('old')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/common/utils/musicMeta/replaceFile.test.ts`
Expected: FAIL（`Cannot find module './replaceFile.js'`）

- [ ] **Step 3: 实现 `replaceFile`**

```js
const fs = require('node:fs/promises')

// 只做一次 rename：Node 在目标已存在时直接覆盖，且原文件在 rename 成功前始终完好。
// 先 unlink 再 rename 会在 rename 失败（文件被占用、跨设备等）时把原音频彻底丢掉。
exports.replaceFile = async (tempPath, targetPath) => {
  await fs.rename(tempPath, targetPath)
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/common/utils/musicMeta/replaceFile.test.ts`
Expected: PASS（2 passed）

- [ ] **Step 5: 改写 `flacMeta.writeMeta` 的落盘段**

在 `flacMeta.js` 顶部引入 `const { replaceFile } = require('./replaceFile')`，把 `reader.pipe(flacProcessor).pipe(writer).on('finish', () => {...})` 整段替换为：

```js
  reader.pipe(flacProcessor).pipe(writer).on('finish', () => {
    // 失败时保留原文件并记录错误，调用方不 await 本函数，故在此消费 rejection
    replaceFile(tempPath, filePath).catch(err => {
      console.error(err)
    })
  })
```

- [ ] **Step 6: 校验**

Run: `npx vitest run src/common/utils/musicMeta/`、`npx eslint src/common/utils/musicMeta/replaceFile.js src/common/utils/musicMeta/flacMeta.js`
Expected: 通过

- [ ] **Step 7: 等待用户确认后提交**

```bash
git add src/common/utils/musicMeta/replaceFile.js src/common/utils/musicMeta/replaceFile.test.ts src/common/utils/musicMeta/flacMeta.js
git commit -m "修复写入封面失败时音频文件丢失的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 12: 列表视图的过期数据与失效监听

**Files:**
- Modify: `src/renderer/views/List/MusicList/useListInfo.js:17-24`
- Modify: `src/renderer/views/List/MyList/index.vue:207-215`

**Interfaces:**
- Produces: 无新导出。

- [ ] **Step 1: 修正 `useListInfo` 的赋值顺序**

把 `watch(() => props.listId, ...)` 的回调改为先判过期再赋值：

```js
  watch(() => props.listId, id => {
    getListMusics(id).then(l => {
      // 先判过期：快速切换歌单时，旧请求不能覆盖新歌单的数据
      if (id != props.listId) return
      list.value = [...l]
      onLoadedList()
    })
  }, {
    immediate: true,
  })
```

- [ ] **Step 2: 让 `MyList` 的监听能感知原地修改**

把 `MyList/index.vue` 的 `watch(() => userLists, (lists) => {...})` 改为 `watch(userLists, (lists) => {...})`：`userLists` 是 `reactive([])`，直接以响应式对象作为监听源时 Vue 会做深层追踪，`splice` 造成的原地修改才会触发回调；用 getter 返回同一引用则只比较身份，永不触发。

- [ ] **Step 3: 校验**

Run: `npx eslint src/renderer/views/List/MusicList/useListInfo.js src/renderer/views/List/MyList/index.vue`、`npx tsc --noEmit -p src/renderer/tsconfig.json`、`npx vitest run`
Expected: 通过，全量用例不回归（≥246 passed）

- [ ] **Step 4: 等待用户确认后提交**

```bash
git add src/renderer/views/List/MusicList/useListInfo.js src/renderer/views/List/MyList/index.vue
git commit -m "修复快速切换歌单时显示旧歌单内容的问题

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 13: 移除失效通道与无效迁移键

**Files:**
- Modify: `src/renderer/utils/ipc.ts:503-506`（删除 `setPlayerAction`）
- Modify: `src/common/ipcNames.ts:144`（删除 `player_action_set_buttons`）
- Modify: `src/common/utils/migrateSetting.ts:97`
- Test: `src/common/utils/migrateSetting.test.ts`（追加用例）

**Interfaces:**
- Produces: 删除 `setPlayerAction` 与 `WIN_MAIN_RENDERER_EVENT_NAME.player_action_set_buttons`；`migrateSetting` 结果不再包含 `'list.isShowAlbumName'`。`S.TaskBarButtonFlags` 类型保留（主进程 `setThumbarButtons` 仍在使用）。

- [ ] **Step 1: 追加失败测试**

在 `migrateSetting.test.ts` 新建一个 `describe`（该键只在 `version < 2.0.0` 的分支里写入，用例必须用 1.x 版本触发）：

```ts
describe('migrateSetting 无效键', () => {
  it('1.x 配置不写入不存在的 list.isShowAlbumName 键', () => {
    const result: any = migrateSetting({ version: '1.0.0', list: { isShowAlbumName: true } })
    expect(result['list.isShowAlbumName']).toBeUndefined()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/common/utils/migrateSetting.test.ts`
Expected: FAIL（`expected true to be undefined`）

- [ ] **Step 3: 删除无效迁移行与死通道**

- 删除 `migrateSetting.ts:97` 的 `setting['list.isShowAlbumName'] = setting.list?.isShowAlbumName`（该键在 `defaultSetting.ts` 与 `app_setting.d.ts` 中都不存在，`mergeSetting` 会丢弃它）。
- 删除 `src/renderer/utils/ipc.ts` 中 `setPlayerAction` 整个函数及其上方那行错位的注释（该注释描述的其实是上方的 `onPlayerActionClick` 注册）。
- 删除 `src/common/ipcNames.ts` 的 `player_action_set_buttons: 'player_action_set_buttons',` 一行。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/common/utils/migrateSetting.test.ts`
Expected: PASS

- [ ] **Step 5: 校验**

Run: `npx tsc --noEmit -p src/main/tsconfig.json`、`npx tsc --noEmit -p src/renderer/tsconfig.json`、`npx eslint src/renderer/utils/ipc.ts src/common/ipcNames.ts src/common/utils/migrateSetting.ts`、`npx vitest run`
Expected: 全部通过，且下列命令无输出

```bash
grep -rn "setPlayerAction\|player_action_set_buttons\|list.isShowAlbumName" src/
```

- [ ] **Step 6: 等待用户确认后提交**

```bash
git add src/renderer/utils/ipc.ts src/common/ipcNames.ts src/common/utils/migrateSetting.ts src/common/utils/migrateSetting.test.ts
git commit -m "清理失效的播放器按钮通道与无效设置迁移

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Self-Review

**1. Spec 覆盖**

| Spec 条目 | 任务 |
| --- | --- |
| 下载顶部插入排序 | Task 1 |
| 重复收藏判定 | Task 2 |
| 清空歌单事件通道 | Task 3 |
| 同步 `bindLan` | Task 4 |
| CHANGELOG 写入位置 / 日期解析 | Task 5 |
| `releaseType` / 发布脚本编译 / `publish/index.js` | Task 6 |
| source map / `process.env` | Task 7 |
| `second-instance` / 初始化失败 | Task 8 |
| 数据库工作线程 | Task 9 |
| 下载重定向 | Task 10 |
| FLAC 封面写入 | Task 11 |
| `useListInfo` / `MyList` 监听 | Task 12 |
| 死通道 / 无效迁移键 | Task 13 |

无遗漏。`request_user_api_cancel` 的 `send`/`handle` 不匹配需要与 `mainIpc` 的发送方校验一起设计（改成 `rendererInvoke` 会改变取消语义，且该通道当前无 UI 可达路径），已在 Spec 摘录中单列说明，不放进本计划。

**2. Step 扫描**

每个任务都给出可执行命令与明确的通过标准；无 TBD、无「处理边界情况」式空步骤。Task 8、9、12 没有单元测试（依赖 `electron` 模块与 Vue 运行时），改以类型检查、ESLint 和全量用例回归作为验证步骤，并在任务内写明。Task 5、6、7 的验证对象是 Node 脚本与构建产物，用 `node -e` 断言与 `grep` 结果作为通过标准。

**3. 类型一致性**

七个新导出都在产生它们的任务里给出完整签名：`buildTopInsertPositions(newItemCount: number, idsAfterInsert: readonly string[])`、`findCollectedList(lists: S.List.UserListInfo[], source: S.OnlineSource, sourceListId: string)`、`insertChangeLog(changeLog: string, log: string)`、`buildEnableServerPayload(setting: Pick<S.AppSetting, ...>): S.Sync.EnableServer`、`isRedirectStatus(statusCode: number | undefined): boolean`、`resolveRedirectUrl(location: string, baseUrl: string): string`、`replaceFile(tempPath: string, targetPath: string): Promise<void>`。后续任务只引用不改名。

已核对的关键事实：`S.List.ListActionMusicClear = string[]`；`S.Sync.EnableServer.bindLan?: boolean`；`'sync.server.bindLan'` 同时存在于 `defaultSetting.ts:145` 与 `app_setting.d.ts:661`；`userLists` 由 `listManage/state.ts` 以 `reactive([])` 导出；`parseChangelog` 的正则只有 2 个捕获组；`migrateSetting` 的无效键位于 `version < 2.0.0` 分支。

**4. Review Focus**

五条均已落到具体断言：

- 批量下载排序 → Task 1 的 3 项用例（含 3 首批量、单首、无旧数据）。
- 重复收藏 → Task 2 的三项用例（同来源命中、跨来源不误判、排行榜前缀不误判）。
- 同步重启 → Task 4 的两项用例（开/关都携带 `bindLan`）。
- 相对地址重定向 → Task 10 的 `resolveRedirectUrl` 相对地址用例。
- 封面写入失败 → Task 11 的第二项用例（临时文件缺失时目标文件原样保留）。

**5. 比例**

计划以签名、测试断言与验收命令为主；只有 Task 9（线程监听）与 Task 11（`replaceFile` 与落盘段）给出完整实现片段 —— 这两处的正确性不由签名和测试唯一确定。`insertChangeLog` 与 `replaceFile` 的实现刻意压到最少行，避免把计划写成代码转写。

**已知取舍**

- Task 7 的验证需要执行一次完整构建，会清空并重建 `dist/`（`dist/` 已在 `.gitignore` 内）；`build-config/pack.js` 同时会清空 `build/` 打包输出目录。
- Task 6 只保证脚本先编译、产物可见、失败可感知；上传凭据与 Release 正文仍由 electron-publisher 自行处理，不在本计划内验证。

## 执行方式

计划已保存，请审阅后选择执行方式：

- **Subagent-driven**：每个任务由全新 subagent 实现、再由全新 reviewer 复核，最后做整分支审查。最彻底，每个任务与每次复核各付一份新上下文。
- **Native**：我在本会话内逐任务执行，最后由一次全新 reviewer 复核整条分支。最快最省，中途没有独立复核。

**本计划推荐 Native**：13 个任务里有 9 个是「抽一个纯函数 + 接线」的小改动，彼此几乎不共享接口，出错成本集中在前 5 个任务的读写路径；Native 能连续处理这些相邻文件，避免 13 次冷启动重新读代码。

按项目约定，任何 `git add` / `commit` 都需要你明确授权；未经授权时执行者会停在每个任务的「等待用户确认后提交」步骤。