/**
 * 构造同步服务启动载荷。
 *
 * `bindLan` 必须与设置一同下发：主进程按 `bindLan === true` 决定监听地址，
 * 缺字段会被当成 `false`，从而退回只监听 `127.0.0.1`，
 * 导致开启局域网访问后重启应用，其他设备无法再次连接。
 * `port` 保持字符串，交由主进程自行转换为数字。
 */
export const buildEnableServerPayload = (
  setting: Pick<S.AppSetting, 'sync.enable' | 'sync.server.port' | 'sync.server.bindLan'>,
): S.Sync.EnableServer => ({
  enable: setting['sync.enable'],
  port: setting['sync.server.port'],
  bindLan: setting['sync.server.bindLan'],
})
