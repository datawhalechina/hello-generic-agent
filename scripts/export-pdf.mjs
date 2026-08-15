#!/usr/bin/env node
/**
 * 本地生成 PDF 版本（hello-generic-agent.pdf）
 *
 * 流程与 .github/workflows/release-pdf.yml 保持一致：
 *   1. 按章节顺序合并所有 markdown，修复相对图片路径
 *   2. 将 emoji 替换为文本描述（xelatex 无法渲染 emoji）
 *   3. 用 pandoc + xelatex 生成 PDF
 *
 * 前置依赖（macOS 示例，其他系统请参考 CI 工作流）：
 *   - pandoc:       brew install pandoc
 *   - xelatex:      brew install --cask mactex   # 或 BasicTeX
 *   - 中文字体:     macOS 自带（苹方等），Linux 请安装 fonts-noto-cjk
 *
 * 用法：
 *   npm run export:pdf
 */
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { replace as replaceEmoji } from 'node-emoji'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

// 章节顺序必须与 docs/.vitepress/config.mts 侧边栏保持一致
const CHAPTERS = [
  'docs/part1/chapter1/index.md',
  'docs/part1/chapter2/index.md',
  'docs/part1/chapter3/index.md',
  'docs/part1/chapter4/index.md',
  'docs/part1/chapter5/index.md',
  'docs/part1/chapter6/index.md',
  'docs/part2/chapter7/index.md',
  'docs/part2/chapter8/index.md',
  'docs/part2/chapter9/index.md',
  'docs/part2/chapter10/index.md',
  'docs/part2/chapter11/index.md',
  'docs/part2/chapter12/index.md',
  'docs/part2/chapter13/index.md',
  'docs/part3/chapter14/index.md',
  'docs/part3/chapter15/index.md',
  'docs/part3/chapter16/index.md',
  'docs/part3/chapter17/index.md',
  'docs/part3/chapter18/index.md',
]

const HEADER_TEX = `\\usepackage{longtable,booktabs,array}
\\usepackage{makecell}
\\renewcommand{\\arraystretch}{1.3}
\\setlength{\\tabcolsep}{3pt}
\\let\\oldlongtable\\longtable
\\renewcommand{\\longtable}{\\footnotesize\\oldlongtable}
\\usepackage{graphicx}
\\makeatletter
\\def\\maxwidth{\\ifdim\\Gin@nat@width>\\linewidth\\linewidth\\else\\Gin@nat@width\\fi}
\\makeatother
\\setkeys{Gin}{width=\\maxwidth,keepaspectratio}
`

function fail(msg) {
  console.error(`❌ ${msg}`)
  console.error('请先安装 pandoc 与 xelatex（含中文字体），详见脚本头部注释。')
  process.exit(1)
}

// ---- 1. 合并所有章节 markdown，修复相对图片路径 ----
// 各章节内图片写作约定：
//   - `images/xxx.png`  相对于章节所在目录（part1/part2 章节）
//   - `assets/xxx.png`  相对于章节所在目录（part3 案例章节）
// 合并到根目录 combined.md 后，需改写为相对根目录的路径，
// 否则 pandoc 的 --resource-path 无法解析。
let combined = ''
for (const rel of CHAPTERS) {
  const abs = path.join(root, rel)
  if (!existsSync(abs)) {
    fail(`找不到章节文件: ${rel}`)
  }
  const dir = path.dirname(rel)
  let content = readFileSync(abs, 'utf8')
  content = content.replaceAll('images/', `${dir}/images/`)
  content = content.replaceAll('assets/', `${dir}/assets/`)
  combined += `\n${content}\n\n\\newpage\n`
}

// ---- 2. 将 emoji 替换为文本描述（xelatex 渲染 emoji 会报错/变成豆腐块）----
const clean = replaceEmoji(combined, (e, name) => (name ? `[${name}]` : ''))

// ---- 3. 生成 PDF ----
// 临时文件（combined.md / header.tex）直接写在仓库根目录，
// 与 CI 的 release-pdf.yml 行为保持一致，保证 pandoc 能按
// --resource-path（.:docs:docs/part1:...）解析相对图片路径。
const tmpFiles = ['combined.md', 'header.tex'].map((f) => path.join(root, f))
try {
  for (const f of tmpFiles) rmSync(f, { force: true })
  writeFileSync(tmpFiles[0], clean)
  writeFileSync(tmpFiles[1], HEADER_TEX)

  const pdf = path.join(root, 'hello-generic-agent.pdf')
  const now = new Date()
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  execSync(
    `pandoc combined.md ` +
      `-o "${pdf}" ` +
      `--pdf-engine=xelatex ` +
      `--include-in-header=header.tex ` +
      `-V mainfont="PingFang SC" ` +
      `-V sansfont="PingFang SC" ` +
      `-V monofont="Menlo" ` +
      `-V CJKmainfont="PingFang SC" ` +
      `-V geometry:margin=2cm ` +
      `-V geometry:a4paper ` +
      `-V colorlinks=true ` +
      `-V linkcolor=blue ` +
      `-V urlcolor=blue ` +
      `-V fontsize=11pt ` +
      `--highlight-style=tango ` +
      `--toc ` +
      `--toc-depth=2 ` +
      `-V toc-title="目录" ` +
      `-V title="Hello Generic Agent 教程" ` +
      `-V author="Datawhale" ` +
      `-V date="${dateStr}" ` +
      `--resource-path=.:docs:docs/part1:docs/part2:docs/part3 ` +
      `--wrap=none`,
    { cwd: root, stdio: 'inherit' },
  )

  const size = (readFileSync(pdf).length / 1024 / 1024).toFixed(1)
  console.log(`✅ PDF 已生成: ${pdf} (${size} MB)`)
} finally {
  for (const f of tmpFiles) rmSync(f, { force: true })
}
