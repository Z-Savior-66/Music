const fs = require('node:fs/promises')

// 只做一次 rename：Node 在目标已存在时直接覆盖，且原文件在 rename 成功前始终完好。
// 先 unlink 再 rename 会在 rename 失败（文件被占用、跨设备等）时把原音频彻底丢掉。
exports.replaceFile = async(tempPath, targetPath) => {
  await fs.rename(tempPath, targetPath)
}
