# 魔方栈 Cuber 离线版

解压离线包，在支持 WebGL 2 的浏览器中打开 `Cuber.html`。手机请从文件管理器选择浏览器打开，文件预览器可能无法执行脚本。运行时不需要服务器、账号或网络连接，求解器、公式库、图标和样式已嵌入文件。

- 在首页进入“训练中心”，可做每日挑战、白底或黄底十字与 F2L 训练，也可在同一台设备上轮流计时比赛。专项与完整复原分开统计。
- 在“训练中心 → 备份”导出或恢复 JSON。记录由浏览器保管，移动文件、更换浏览器或清理存储可能导致原记录不可见。更新前请先备份。备份文件未加密。
- 蓝牙功能需要浏览器支持 Web Bluetooth、用户授权和兼容的 GAN 魔方。设备通过蓝牙直连。浏览器不支持时可以使用实体计时。
- 本地回放链接包含文件路径和局面，需在能访问同一路径的浏览器打开。跨设备展示可导出动画。
- 三阶求解支持层先教学。播放页点“脚本”可循环选段或接手练习。动画编辑器提供教学模板、逐步字幕和贴纸标注。
- 公式训练按标准手法展示答案，浏览时可保存个人手法和备注。今日计划每天最多 10 张，优先安排到期复习。识别用时从出题算至查看答案。

  <img width="120px" src="resource/icon.png"  alt="icon"/>

- 使用过程中发现任何问题, 或者有任何需求和想法, 欢迎联系作者:
  > 微信: huazhechen
  >
  > QQ: 37705123
  >
  > email: <37705123@qq.com>

# 功能介绍

## 异形魔方

首页进入“菜单 → 阶数”，在下方选择异形魔方。初次打开为复原状态，拖动色块转层，按接触面法向和拖动方向选层。在空白处横拖绕竖轴整转，竖拖按起点在画布左侧或右侧选择另一根轴。拖动时实时跟随，松手吸附到最近的合法朝向，快速轻扫可带动一档。点右上角名称恢复初始朝向。也可展开“转动键”，反向键切换逆转。键盘字母对应大写动作，按住 Shift 反向，退格撤销。

| 魔方 | 示例 | 操作 |
| --- | --- | --- |
| 镜面魔方 | `R U R' U'` | 三轴不等宽切割，可选金色或银色。支持六面、中层、宽转和整转 |
| 金字塔 | `U R' l b` | 按拖动方向选轴，按触点选层。以顶角为例，u 转尖角，2U 转中层，3U 转底层，U 保留传统的前两层联动 |
| 斜转魔方 | `R L' U B` | 围绕体对角线转 120°，小写为对角端另一半 |
| 五魔方 | `R++ D-- U'` | 单面转 72°，双加号和双减号宽转 144°，多字母面名请用空格分隔 |

整转以镜面和斜转 90°、金字塔 120°、五魔方 72° 为一档。练习中的整转会写入历史并支持撤销和复盘，不计步、不启动计时。复盘时拖空白调整观察方向不影响原始记录。

点重新打乱，输入 `*` 或动作序列。随机打乱用于练习。首步转层开始计时，复原自动停表，未完成时撤销全部转层会清零计时。自由练习不计成绩。四种魔方分别保存进度，实体计时和虚拟成绩独立统计，支持同局重练、历史复盘、CSV 和本机 JSON 备份。自动求解和动画编辑暂不支持异形魔方。

## 物理键盘

<table class="table" id="vrckey" style="display: inline-block;">
<tr><th colspan=10>按键表</th></tr>
<tr>
<td>1<br><br></td><td>2<br><br></td><td>3<br><span>&lt;</span></td><td>4<br><span>&gt;</span></td><td>5<br><span>M</span></td>
<td>6<br><span>M</span></td><td>7<br><span>&lt;</span></td><td>8<br><span>&gt;</span></td><td>9<br><br></td><td>0<br><br></td>
</tr><tr>
<td>Q<br><span> z'</span></td><td>W<br><span>  B</span></td><td>E<br><span> L'</span></td><td>R<br><span>Lw'</span></td><td>T<br><span>  x</span></td> 
<td>Y<br><span>  x</span></td><td>U<br><span> Rw</span></td><td>I<br><span>  R</span></td><td>O<br><span> B'</span></td><td>P<br><span>  z</span></td> 
</tr><tr>
<td>A<br><span> y'</span></td><td>S<br><span>  D</span></td><td>D<br><span>  L</span></td><td>F<br><span> U'</span></td><td>G<br><span> F'</span></td>
<td>H<br><span>  F</span></td><td>J<br><span>  U</span></td><td>K<br><span> R'</span></td><td>L<br><span> D'</span></td><td>;<br><span>  y</span></td>
</tr><tr>
<td>Z<br><span> Dw</span></td><td>X<br><span> M'</span></td><td>C<br><span>Uw'</span></td><td>V<br><span> Lw</span></td><td>B<br><span> x'</span></td>
<td>N<br><span> x'</span></td><td>M<br><span>Rw'</span></td><td>,<br><span> Uw</span></td><td>.<br><span> M'</span></td><td>/<br><span>Dw'</span></td>
</tr>
<tr>
<td></td>
<td>↑<br><span> R</span></td>
<td></td>
</tr>
<tr>
<td>←<br><span> U</span></td>
<td>↓<br><span> R'</span></td>
<td>→<br><span> U'</span></td>
</tr>
</table>

## 虚拟魔方

- 触控操作

  ![touch](screenshot/touch.webp)

- 撤销操作

  ![undo](screenshot/undo.webp)

- 操作历史

  ![history](screenshot/history.webp)

- 自定义打乱

  ![scramble](screenshot/scramble.webp)

- 复盘

  ![replay](screenshot/replay.webp)

## 复原教程

- 公式播放

  ![algs-player](screenshot/algs-player.webp)

* 公式列表

  ![algs-list](screenshot/algs-list.webp)

- 播放控制

  ![algs-step](screenshot/algs-step.webp)

## 动画制作

- 场景布置与截图

  ![snap](screenshot/snap.webp)

- 动画编写与播放

  ![action](screenshot/action.webp)

- 导出 gif

  ![gif](screenshot/gif.webp)

- 输出配置

  ![output](screenshot/output.webp)

- 动画共享

  ![output](screenshot/share.webp)

## 配置选项

- 阶数选择

  ![order](screenshot/order.webp)

- 操作设置

  ![control](screenshot/control.webp)

- 外观设置

  ![appear](screenshot/appear.webp)

- 主题设置

  ![theme](screenshot/theme.webp)

## 学习和训练

- 公式库包括 41 个 F2L、57 个 OLL 和 21 个 PLL 案例。可通过星标收藏，通过铅笔保存个人手法。
- “训练”按阶段、图形、收藏、错题或到期时间组题。查看标准答案后自评，选择“再练”会在本轮重新出现。
- 练习页的秒表用于实体计时，支持空格或触控，可选 15 秒观察。虚拟练习从第一次转层开始计时，整转不计步，切后台或刷新后继续计时。
- 奖杯打开成绩中心。实体和虚拟成绩按阶数分开统计，支持 PB、Ao5、Ao12、判罚、趋势和 CSV 导出。虚拟成绩可复盘及重练。
- 求解支持三维录色、二维展开图和逐面拍照识色。拍照识色仍在试用，需人工核对。图片只在本机处理。
- 从历史记录、公式编辑、求解结果或播放脚本可导入动画。导出支持 GIF、PNG 序列及浏览器支持的 WebM 视频。
- 在控制台的控制页导出或导入镜头、控制、显示和配色。练习、录色、成绩、公式进度和草稿均保存在当前浏览器，清空站点存储会将其删除。

## 开发

项目使用 React、TypeScript、Vite 和 Three.js。求解器在 Web Worker 中运行。使用近期 Node.js，安装时通过 legacy-peer-deps 处理现有 ESLint 插件和 TypeScript 版本的 peer 依赖冲突。

```sh
npm install --legacy-peer-deps
npm run offline
npm test
```

离线构建输出为 `offline/Cuber.html`。测试包含类型检查、构建、引擎验证和断网 Chromium 浏览器回归，覆盖高像素密度手机视口、横竖屏切换及本地备份恢复。默认使用 /usr/bin/chromium 或 Playwright 已安装的浏览器，也可以通过 CHROME_PATH 指定本机浏览器可执行文件。浏览器测试使用独立的临时配置，不会修改平常的练习记录。
