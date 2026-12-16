// 把 electron-builder 打出的 Intel（x64）版和 Apple 芯片（arm64）版合成一个“通用版”，
// 再做 ad-hoc 签名、打成 zip。合并规则和 Electron 官方的 @electron/universal 一样
// （它只能在 macOS 上跑，所以这里自己写）：
//   · 两边都有、内容相同的文件：原样保留；
//   · 两边内容不同的 Mach-O 可执行文件：用 lipo 合成一个含两种架构的文件；
//   · V8 快照（文件名里带架构）：两份都放进去；
//   · 其他任何不一致：直接报错，不出半成品。
// 在 macOS 上用系统自带的 lipo、codesign、ditto；
// 在 Linux 上需要 llvm-lipo（apt 包 llvm）和 rcodesign（apple-codesign），
// 可用环境变量 LIPO、RCODESIGN 指定路径；还要 python3，用来核对签名（check-mac-sign.py）
// 和打 zip（zip-mac.py）。
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8'))
const name = pkg.productName
const dist = path.join(here, pkg.build.directories.output)
const x64 = path.join(dist, 'mac', `${name}.app`)
const arm = path.join(dist, 'mac-arm64', `${name}.app`)
const outDir = path.join(dist, 'mac-universal')
const out = path.join(outDir, `${name}.app`)
const zipPath = path.join(dist, `AfterglowBay-${pkg.version}-mac.zip`)
const isMac = process.platform === 'darwin'

function fail(msg) {
  console.error('✗ ' + msg)
  process.exit(1)
}

function findTool(envName, names) {
  if (process.env[envName]) return process.env[envName]
  for (const n of names) {
    for (const dir of (process.env.PATH || '').split(path.delimiter)) {
      const p = path.join(dir, n)
      try {
        fs.accessSync(p, fs.constants.X_OK)
        return p
      } catch {}
    }
  }
  return null
}

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], ...opts }).toString()

const llvmLipos = ['llvm-lipo']
for (let v = 30; v >= 12; v--) llvmLipos.push(`llvm-lipo-${v}`)
const lipo = findTool('LIPO', isMac ? ['lipo'] : [...llvmLipos, 'lipo'])
const rcodesign = isMac ? null : findTool('RCODESIGN', ['rcodesign'])
const python = isMac ? null : findTool('PYTHON', ['python3', 'python'])
if (!lipo) fail('找不到 lipo。Linux 上请装 llvm（里面有 llvm-lipo），或用环境变量 LIPO 指定。')
if (!isMac && !python) fail('找不到 python3，没法核对签名和打 zip。')
if (!isMac && !rcodesign) fail('找不到 rcodesign。请从 https://github.com/indygreg/apple-platform-rs/releases 下载 apple-codesign，或用环境变量 RCODESIGN 指定。')
for (const p of [x64, arm]) if (!fs.existsSync(p)) fail(`找不到 ${path.relative(here, p)}，请先运行 electron-builder --mac。`)

// 列出 .app 里的全部条目（不跟随符号链接）
function walk(root, rel = '', list = []) {
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const r = path.join(rel, e.name)
    list.push(r)
    if (e.isDirectory()) walk(root, r, list)
  }
  return list
}

const MACHO = new Set([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xbebafeca])
function isMachO(p) {
  const fd = fs.openSync(p, 'r')
  const b = Buffer.alloc(4)
  const n = fs.readSync(fd, b, 0, 4, 0)
  fs.closeSync(fd)
  return n === 4 && MACHO.has(b.readUInt32BE(0))
}
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const isSnapshot = (r) => /(^|\/)(v8_context_snapshot|snapshot_blob)\.(arm64|x86_64)\.bin$/.test(r)

// 1. 以 Intel 版为底复制一份
fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })
run('cp', ['-a', x64, out])

// 2. 逐个对比 Apple 芯片版
const xList = walk(x64)
const aList = walk(arm)
const xSet = new Set(xList)
const aSet = new Set(aList)
const problems = []
let merged = 0
let snapshots = 0
for (const r of aList) {
  const pa = path.join(arm, r)
  const px = path.join(x64, r)
  const po = path.join(out, r)
  const sa = fs.lstatSync(pa)
  if (!xSet.has(r)) {
    if (isSnapshot(r) && sa.isFile()) {
      fs.copyFileSync(pa, po)
      fs.chmodSync(po, sa.mode & 0o7777)
      snapshots++
    } else problems.push('只有 Apple 芯片版里有：' + r)
    continue
  }
  const sx = fs.lstatSync(px)
  if (sa.isSymbolicLink() || sx.isSymbolicLink()) {
    if (!(sa.isSymbolicLink() && sx.isSymbolicLink() && fs.readlinkSync(pa) === fs.readlinkSync(px))) problems.push('符号链接不一致：' + r)
    continue
  }
  if (sa.isDirectory() || sx.isDirectory()) {
    if (sa.isDirectory() !== sx.isDirectory()) problems.push('一边是文件夹一边不是：' + r)
    continue
  }
  if (sha(pa) === sha(px)) continue
  if (isMachO(pa) && isMachO(px)) {
    run(lipo, ['-create', px, pa, '-output', po])
    fs.chmodSync(po, sx.mode & 0o7777)
    merged++
    continue
  }
  problems.push('两个版本内容不同，又不是可执行文件：' + r)
}
for (const r of xList) if (!aSet.has(r) && !isSnapshot(r)) problems.push('只有 Intel 版里有：' + r)
if (problems.length) fail('两个版本对不上，没法合并：\n  ' + problems.join('\n  '))
console.log(`合并完成：${merged} 个可执行文件合成了通用版，加入 ${snapshots} 个 Apple 芯片快照。`)

// 3. 主程序必须同时含两种架构
const mainExe = path.join(out, 'Contents', 'MacOS', name)
const archs = run(lipo, ['-archs', mainExe]).trim().split(/\s+/).sort().join(' ')
if (archs !== 'arm64 x86_64') fail('主程序的架构不对：' + archs)

// 4. ad-hoc 签名（没有开发者证书；Apple 芯片的 Mac 至少要这一层签名才肯运行）
if (isMac) {
  run('codesign', ['--force', '--deep', '--sign', '-', out])
  run('codesign', ['--verify', '--deep', '--strict', out])
} else {
  run(rcodesign, ['sign', out], { stdio: ['ignore', 'pipe', 'pipe'] })
  // rcodesign 自带的 verify 看不懂 ad-hoc 签名（它自己也提示 verify 不可靠），改用自己的核对脚本
  try {
    process.stdout.write(run(python, ['-I', path.join(here, 'check-mac-sign.py'), out]))
  } catch (e) {
    process.stdout.write(String(e.stdout || ''))
    fail('签名核对没通过。')
  }
}
console.log('签名完成（ad-hoc，未公证）。')

// 5. 打 zip：保留符号链接，文件名用 UTF-8
const readme = path.join(outDir, '打开方法.txt')
fs.writeFileSync(
  readme,
  [
    '晚霞湾 Mac 版（Intel 和 Apple 芯片通用，需要 macOS 13 或更新）',
    '',
    '1. 把「晚霞湾」拖进「应用程序」文件夹。',
    '2. 第一次打开时，macOS 会提示无法验证开发者，这是因为没有付费的苹果开发者签名。',
    '   请打开「系统设置 → 隐私与安全性」，往下拉，点「仍要打开」，再输入密码确认。',
    '   （macOS 14 及更早：也可以在「应用程序」里按住 Control 点「晚霞湾」，选「打开」。）',
    '3. 如果提示「已损坏，无法打开」，打开「终端」，输入下面这行后回车，再打开一次：',
    `   xattr -dr com.apple.quarantine /Applications/${name}.app`,
    '',
    '进度保存在这台电脑上。全屏：菜单「窗口 → 进入或退出全屏」，或按 Control+Command+F。',
    '',
  ].join('\n'),
)
fs.rmSync(zipPath, { force: true })
if (isMac) {
  run('ditto', ['-c', '-k', '--sequesterRsrc', outDir, zipPath])
} else {
  // 系统 zip 在 Linux 上不给中文文件名标 UTF-8，Mac 解压会乱码，所以用 Python 打包
  run(python, ['-I', path.join(here, 'zip-mac.py'), outDir, zipPath])
}
const mb = (fs.statSync(zipPath).size / 1048576).toFixed(1)
console.log(`✓ ${path.relative(here, zipPath)}（${mb} MB）`)
