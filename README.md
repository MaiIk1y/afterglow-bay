# 晚霞湾 Afterglow Bay

浏览器里运行的 3D 开放世界城市沙盒原型（three.js r128，从 cdnjs 加载）。玩法：步行、抢车驾驶、交通与行人、通缉星级与警察追捕、四类任务、小地图、昼夜循环。城市和角色均为原创。

## 当前进度

还不能运行：所有 JS 模块已写完，但缺页面文件 `index.html`，也还没有测试过。

| 文件 | 内容 |
|---|---|
| `js/const.js` `js/util.js` `js/geo.js` | 常量、工具函数、合并几何体 |
| `js/materials.js` | 建筑窗户、道路标线、天空、海面、光晕、粒子着色器 |
| `js/world.js` | 城市布局（12×12 街区、码头、沙滩、栈桥、摩天轮、灯塔）、碰撞 |
| `js/vehicles.js` | 8 种车型、低多边形车模、街机物理、车辆碰撞 |
| `js/people.js` | 行人实例化渲染、行人 AI、车撞人 |
| `js/ai.js` | 交通车流与警察追捕 AI |
| `js/player.js` | 玩家步行、跳跃、上下车与抢车、第三人称相机 |
| `js/missions.js` | 快递、约车、街头竞速、偷车订单 |
| `js/hud.js` `js/input.js` `js/audio.js` `js/fx.js` | 界面与地图、键鼠/触屏/手柄输入、合成音效、粒子与刹车印 |
| `js/main.js` | 场景与灯光、昼夜、通缉/被捕/死亡、存档、游戏循环 |

## 下一步

1. 写 `index.html`：先加载 three.js r128（`https://cdnjs.cloudflare.com/ajax/libs/three/r128/three.min.js`），再以 module 方式加载 `js/main.js`。页面需要的元素 id：
   - 画布与触屏：`gl`、`touch`（含 `joyBase`/`joyKnob` 和 `data-act` 按钮，按钮 id 含 `btnJump`）
   - 界面：`mini`、`stars`（5 个子元素）、`money`、`hpbar`、`clock`、`obj`/`objText`/`objTimer`、`prompt`、`speedo`/`spd`/`carName`/`carHp`、`banner`/`bTitle`/`bSub`、`area`、`toasts`、`hurt`、`fade`
   - 开始画面与菜单：`title`/`startBtn`、`pause`（`resumeBtn`、`qualBtn`、`soundBtn`、`resetBtn`）、`bigmap`/`bigc`/`mapClose`
2. 本地测试：起一个静态服务器，用 Playwright 把 cdnjs 的请求指向本地 three@0.128.0，修掉运行错误。
3. 发布为网页。
4. 可选：用 Unity 做一个正式版本（需要先决定是否在云端登录 Unity 账号）。
