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
