const fs = require('fs')
const { jp, formatTime } = require('./index')
const pkgDir = '../../package.json'
const pkg = require(pkgDir)
const version = require('../version.json')
const chalk = require('chalk')
const pkg_bak = JSON.stringify(pkg, null, 2)
const version_bak = JSON.stringify(version, null, 2)
const changelogPath = jp('../../CHANGELOG.md')
const { parseChangelog } = require('./parseChangelog')

// const md_renderer = markdownStr => new (require('markdown-it'))({
//   html: true,
//   linkify: true,
//   typographer: true,
//   breaks: true,
// }).render(markdownStr)

const getPrevVer = () => parseChangelog(fs.readFileSync(changelogPath, 'utf-8').toString()).then(versions => {
  if (!versions.length) throw new Error('CHANGELOG 无法解析到版本号')
  return versions[0].version
})

// 新条目必须插到文件标题之后的第一条版本记录之前。
// 版本标题可能是 `## [x.y.z](url) - 日期` 或 `## x.y.z` 两种形式，
// 正则不得收窄成只认方括号的那一种。
const versionHeadingRxp = /^(?=##\s+\[?\d+\.\d+\.\d+)/m
const insertChangeLog = (changeLog, log) => {
  const eol = changeLog.includes('\r\n') ? '\r\n' : '\n'
  // 只剥尾部换行：调用方的日志正文通常已自带结尾换行，直接再拼会多出空行。
  const entry = log.split(/\r?\n/).join(eol).replace(/[\r\n]+$/, '') + eol + eol
  // 用函数式替换，避免日志正文里的 `$&` 之类被当成替换模式
  return changeLog.replace(versionHeadingRxp, () => entry)
}

const updateChangeLog = async(newVerNum, newChangeLog) => {
  let changeLog = fs.readFileSync(changelogPath, 'utf-8')
  const prevVer = await getPrevVer()
  const log = `## [${newVerNum}](${pkg.repository.url.replace(/^git\+(http.+)\.git$/, '$1')}/compare/v${prevVer}...v${newVerNum}) - ${formatTime()}\n\n${newChangeLog}`
  fs.writeFileSync(changelogPath, insertChangeLog(changeLog, log), 'utf-8')
}

// const renderChangeLog = md => md_renderer(md)


module.exports = async newVerNum => {
  if (!newVerNum) newVerNum = pkg.version
  const newMDChangeLog = fs.readFileSync(jp('../changeLog.md'), 'utf-8')
  // const newChangeLog = renderChangeLog(newMDChangeLog)
  version.history.unshift({
    version: version.version,
    desc: version.desc,
  })
  version.version = newVerNum
  version.desc = newMDChangeLog.replace(/(?:^|(\n))#{1,6} (.+)\n/g, '$1$2').trim()
  pkg.version = newVerNum

  console.log(chalk.blue('new version: ') + chalk.green(newVerNum))

  fs.writeFileSync(jp('../version.json'), JSON.stringify(version) + '\n', 'utf-8')

  fs.writeFileSync(jp(pkgDir), JSON.stringify(pkg, null, 2) + '\n', 'utf-8')

  await updateChangeLog(newVerNum, newMDChangeLog)

  return {
    pkg_bak,
    version_bak,
    // changeLog: newChangeLog,
  }
}

// 供 CHANGELOG 写入逻辑单独测试，避免测试触发版本号与 package.json 的落盘。
module.exports.insertChangeLog = insertChangeLog

