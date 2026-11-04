const fs = require('fs')
const path = require('path')
const chalk = require('chalk')
const clearAssets = require('./utils/clearAssets')
// const packAssets = require('./utils/packAssets')
// const compileAssets = require('./utils/compileAssets')
const updateVersionFile = require('./utils/updateChangeLog')
// const copyFile = require('./utils/copyFile')
// const githubRelease = require('./utils/githubRelease')
// const { parseArgv } = require('./utils')

const run = async() => {
  // const params = parseArgv(process.argv.slice(2))
  // 备份句柄必须在 try 外声明，并在 catch 里先判存在再还原：
  // updateVersionFile 抛错时不会返回 bak，此时只能跳过还原
  let bak

  try {
    // const bak = await updateVersionFile(params.ver)
    bak = await updateVersionFile(process.argv.slice(2)[0])
    console.log(chalk.blue('Clearing assets...'))
    await clearAssets()
    console.log(chalk.green('Assets clear completed...'))

    // console.log(chalk.blue('Compileing assets...'))
    // await compileAssets()
    // console.log(chalk.green('Asset compiled successfully.'))

    // console.log(chalk.blue('Building assets...'))
    // await packAssets()
    // console.log(chalk.green('Asset build successfully.'))

    // console.log(chalk.blue('Copy files...'))
    // await copyFile()
    // console.log(chalk.green('Complete copy of all files.'))

    // console.log(chalk.blue('Create release...'))
    // await githubRelease(params)
    // console.log(chalk.green('Release created.'))

    console.log(chalk.green('版本号与 CHANGELOG 已更新。'))
    console.log(chalk.yellow('本次未编译、未上传任何安装包；发布请使用 npm run publish:win:setup:x64 等命令。'))
  } catch (error) {
    console.log(error)
    console.log(chalk.red('程序发布失败'))
    if (bak) {
      console.log(chalk.blue('正在还原版本信息'))
      fs.writeFileSync(path.join(__dirname, './version.json'), bak.version_bak + '\n', 'utf-8')
      fs.writeFileSync(path.join(__dirname, '../package.json'), bak.pkg_bak + '\n', 'utf-8')
      console.log(chalk.blue('版本信息还原完成'))
    } else {
      console.log(chalk.yellow('版本文件尚未写入，无需还原'))
    }
    // 失败必须以非零退出码结束，否则 CI 与本地发布脚本会把失败当成成功
    process.exitCode = 1
  }
}


run()
