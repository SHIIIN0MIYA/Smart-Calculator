# Smart Calculator · 高级模块化智能计算器

> **精确到 80 位，自由到每一键。**
>
> **在线官网 & 下载页**：[https://shiiin0miya.github.io/Smart-Calculator/](https://shiiin0miya.github.io/Smart-Calculator/)  
> **在线直接使用计算器**：[https://shiiin0miya.github.io/Smart-Calculator/高级计算器.html](https://shiiin0miya.github.io/Smart-Calculator/%E9%AB%98%E7%BA%A7%E8%AE%A1%E7%AE%97%E5%99%A8.html)
>
> 一个零外部依赖、纯离线运行的高精度科学计算器与符号代数工具。内置自研 `BigInt` 任意精度十进制引擎、二维数学公式编辑器、方程/方程组/不等式/符号求导求解器，并将数字核心以外的所有按键彻底模块化，提供 **Windows 独立桌面版 (.exe)**、**Android 手机版 (.apk)** 与 **单文件离线网页版 (.html)**。

---

## 快速下载与使用

| 平台 | 文件 | 体积 | 说明 |
| :--- | :--- | :---: | :--- |
| **产品介绍页** | [`index.html`](./index.html) | ~31 KB | 苹果官网风格交互介绍页（支持在线预览与一键下载） |
| **单文件离线版** | [`高级计算器.html`](./高级计算器.html) | ~262 KB | 零依赖单文件，Windows / macOS / Linux 双击即开 |
| **Windows 桌面版** | [`高级计算器.exe`](./高级计算器.exe) | ~54 KB | 双击秒开无地址栏独立桌面窗口，内嵌高清图标，可固定任务栏（需与 `高级计算器.html` 同目录） |
| **Android 手机版** | [`高级计算器.apk`](./高级计算器.apk) | ~125 KB | Android 7.0 – 16，v2 + v3 正式签名，零冗余权限、纯离线运行 |

> 提示：下载仓库源码后，直接双击 `index.html` 可查看完整功能介绍；直接双击 `高级计算器.exe` 或 `高级计算器.html` 即可立即开始计算；将 `高级计算器.apk` 传至安卓手机即可安装使用。

---

## 核心特性

### 1. 任意精度 + 精确符号双核引擎
- **无浮点误差 `BigDec` 引擎**（[`src/math/bigdec.js`](./src/math/bigdec.js)）：基于原生 `BigInt` 实现，内部 76+ 位保护精度，支持 **15 / 30 / 50 / 80 位有效数字**一键切换：
  - `0.1 + 0.2 = 3/10 = 0.3`（彻底消除 IEEE-754 `0.30000000000000004` 漂移）
  - 精确大整数幂（如 `2^100 = 1267650600228229401496703205376`）
  - 马青公式 50+ 位高精度 `π`、`e`、平方根、n 次方根、对数与三角/反三角/双曲函数
- **精确有理数与根式化简**（[`src/math/rational.js`](./src/math/rational.js)）：
  - 分式通分约分（`1/3 + 1/6 = 1/2`）、根式化简（`√72 = 6√2`）
  - 特殊角精确三角值（`sin(30°) = 1/2`、`sin(60°) = √3/2`、`tan(45°) = 1`），显式角度符号 `°` 在弧度制下依然按角度精确计算
- **符号代数与方程求解**（[`src/math/cas.js`](./src/math/cas.js)）：
  - **一元一次 / 二次 / 高次与超越方程**：二次方程输出精确根式（如 `x² - 2x - 1 = 0 → x = 1 ± √2`）与共轭复数根（`Δ < 0`），超越方程（如 `e^x = 10`）高精度数值求根
  - **多行 `换行` 线性方程组**：精确有理数高斯-约当消元法求解二元、三元及多元方程组
  - **不等式与多行不等式组**：输出不等式与区间表示，多行不等式组自动求精确交集
  - **符号求导 `()'` 与多项式化简**：支持链式法则、乘积/商法则与常见初等函数自动求导化简（如 `(sin(2x))' → 2cos(2x)`）

### 2. 非数字按键完全模块化自由定制
点击键盘上方 **`🧩 自定义按键`** 进入布局编辑模式（12 键数字核心区 `0-9 . =` 保持稳定锚点，其余按键 100% 模块化）：
- **60+ 内置模块库（10 大分类）**：幂与根式、三角/角度、反三角/双曲、对数/指数、微积分/分式、字母/常数、括号/关系、排列组合与数论（`n!`、`nCr`、`nPr`、`mod`、`gcd`、`lcm`、`⌊x⌋`、`⌈x⌉`）等，分类栏配有左右翻页箭头与滚轮横向滑动。
- **拖拽换位 + 点击替换**：同时支持桌面端鼠标拖拽与手机端手指触控拖拽换位。
- **5 套一键场景方案**：`原版经典`、`高数微积分`、`方程与不等式`、`概率与数论`、`工程计算`。
- **自定义分页与宏按钮**：支持 `+ 新页`、`⊞ 填数字键盘` 一键铺好数字与四则运算、`✎` / 双击标签原地重命名、创建自定义公式宏（如 `Δ → b²-4ac`），以及 JSON 布局导出/导入备份。

### 3. 二维公式编辑与「两步退格法则」
- **真二维排版**（[`src/math/editor.js`](./src/math/editor.js)）：原生渲染上下标、分数、带分数、平方根/n 次方根、绝对值、任意底对数、求导括号与多行大括号方程组。
- **两步退格法则**：如 `5²` 按第 1 下 `⌫` 只删掉 `2` 并保留指数虚线框 `5^□`（方便直接改算 `5³`、`5⁴`），再按第 2 下才移除占位框回到 `5`；立方根、分数、对数、根号等所有结构键全部统一此交互，并支持长按 `⌫` 连续退格与公式栏底部独立 `×` 一键全部清空。
- **右下角 `◢` 扩展子菜单**：长按或右键 `□²`、`√□`、`□/□`、`x°` 可弹出磨砂玻璃扩展键托盘。
- **浅色 / 深色主题**、**16 组「举个例子」**、**持久化历史记录**与**完整实体键盘快捷键**（`Enter` 计算、`Shift+Enter` 换行、`^` 指数、`Esc` 清空）。

---

## 目录结构

```text
Smart-Calculator/
├── index.html                 # 苹果官网风格产品介绍与下载页
├── 高级计算器.html              # 零依赖单文件离线计算器（由 build.js 构建）
├── 高级计算器.exe               # Windows 独立桌面窗口启动器（内嵌高清图标）
├── 高级计算器.apk               # Android 手机正式签名安装包
├── build.js                   # 单文件 HTML 打包脚本
├── src/
│   ├── index.template.html    # 计算器界面模板
│   ├── math/
│   │   ├── bigdec.js          # BigInt 任意精度十进制引擎
│   │   ├── rational.js        # 精确有理数与根式/特殊角化简
│   │   ├── cas.js             # 解析器、符号求导、方程/方程组/不等式求解
│   │   └── editor.js          # 二维数学公式树编辑器与两步退格引擎
│   ├── modules/
│   │   └── registry.js        # 模块库、预设方案、自定义分页与持久化
│   └── ui/
│       ├── app.js             # 交互控制器（含触控拖拽与安卓原生桥接）
│       └── styles.css         # 响应式界面样式与弹簧动效
├── launcher/
│   ├── Launcher.cs            # Windows 原生启动器源码
│   ├── make_icon.py           # 多分辨率高清图标生成脚本
│   └── app.ico                # 6 尺寸 Windows 应用图标
├── android/
│   ├── AndroidManifest.xml    # Android 清单配置
│   ├── src/com/advcalc/app/MainActivity.java  # 原生 WebView 宿主与状态栏/返回键适配
│   ├── res/                   # 多密度桌面图标与主题配置
│   └── build_apk.ps1          # 一键编译、对齐并签名 APK 脚本
└── tests/
    ├── math.test.js           # 30 项高精度与符号代数单元测试
    └── editor.test.js         # 12 项二维编辑器与两步退格单元测试
```

---

## 本地开发与构建

```bash
# 运行全部自动化单元测试（42 项）
node tests/math.test.js
node tests/editor.test.js

# 重新构建单文件离线版 高级计算器.html
node build.js

# 重新编译并签名 Android APK（需安装 JDK 17 与 Android SDK build-tools 34）
powershell -ExecutionPolicy Bypass -File .\android\build_apk.ps1
```

---

## 联系与开源主页

- **邮箱**：`crescentx@gmail.com`
- **GitHub 主页**：[https://github.com/SHIIIN0MIYA](https://github.com/SHIIIN0MIYA)
- **项目仓库**：[https://github.com/SHIIIN0MIYA/Smart-Calculator](https://github.com/SHIIIN0MIYA/Smart-Calculator)
