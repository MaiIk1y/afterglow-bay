# 做一套新衣服要遵守的约定

一套衣服 = 一个函数，返回 `Kit`。照着 `wardrobe_m.py` 里的 `m_tee` 写。命令行：

```
cd tools/blender
KIT_CACHE=/tmp/hum/cache /tmp/bl/venv/bin/python wardrobe.py /tmp/hum/kit m_tee          # 做一套，存 /tmp/hum/kit/m_tee.pkl
HEAD=m1 BL_THREADS=2 /tmp/bl/venv/bin/python people/preview_kit.py m_tee /tmp/hum/out/x.png front,f34,back
```

视角：front f34 side back（全身）；bust legs feet hand top face34 faceback（局部，要单独一张图）。
`LOD=mid`、`LOD=far` 看中远档；`PAL=` 八个十六进制颜色改配色（顺序见下）；女装用 `HEAD=f1`。

## 坐标和体型

- 单位米，y 向上，脸朝 +z，人的左手在 +x。站姿手臂自然下垂（9°），`b.P` 是皮肤顶点，`b.J` 是关节位置。
- 体型：`body('m')` 标准男，`body('mb')` 偏壮的男，`body('f')` 女。同性别的脖子一模一样，所有头都能接。
- 鞋底厚度由 `k.shoes(kind)` 决定（`sneaker / leather / boot / flat`），导出时整个人抬高这么多。

## 区域编号（= 调色板第几格，每个人自己一套颜色）

0 SKIN 皮肤，1 TOP 上衣，2 BOT 下装，3 SHOE 鞋面，4 SOLE 鞋底，5 ACC 点缀（内搭、领带、袜子、鞋带），6 TRIM 深色皮带 / 枪套 / 塑料，
7 METAL 金属扣，8 HAIR 头发，9 HAT 帽子，10 EYE 眼球，11 LEG 裙子下面的腿（光腿 = 肤色，丝袜 = 深色）。

不要自己定颜色；明暗用 `C`（1 = 原色，0.6 = 暗）。

## 领口

- 头的网格自带脖子，往下一直盖到 `neck_field(P, J, front=-0.045, side=-0.005, back=-0.035, r=0.14)` 为止。
  领口在这条线以上的衣服（圆领、衬衫、连帽衫）不用管皮肤。
- 领口更低或者敞开的（吊带、V 领、连衣裙），用 `k.bib(fn)` 补一块胸口 / 肩膀的皮肤（自动往里缩 1.5 mm，和头的网格重叠 2–3 cm）。
- 露出来的手臂用 `k.hands(cut)`，露出来的腿用 `k.legs(hi, lo, region=LEG 或 SKIN)`，衣服底下看不见的皮肤不要放进来，但要往布料里多伸 3 cm 左右。

## 布料

- `o.top(...)`、`o.trousers(...)` 裁片并模拟，一件 15–40 秒；一定用 `once('名字', lambda: ...)` 存起来，改了裁剪参数就换名字或删掉自己那份缓存。
- 上衣传 `sim=dict(col=裤子)`，下摆才不会穿进裤子里。`start=2` 袖子更服帖。
- 新的形状（裙子、连衣裙、外套）可以在自己的文件里写裁片函数：从 `body.suit()` 往外推出来，`keep_neg` 剪掉多余的，`remesh`，再 `cl.simulate`。
- `k.cloth(pc, 区域, 近, 中, 远, 包边列表)` 自动理顺边缘、减面、加包边。

## 面数（三角形）

近 12000–18000，中 2500–4200，远 450–750。小零件（扣子、口袋边）只放近档：`k.add(p, mid=False)`。

## 验收

- 三档都要渲染看过：没有穿插（皮肤戳出来、衣服陷进裤子）、没有破洞、没有尖刺，扣子口袋贴在布面上。
- 看起来像真人穿的衣服：有垂感和褶子，比例正常。款式自己设计，不要任何品牌、标志、文字，也不要照抄现成游戏里的人物。
