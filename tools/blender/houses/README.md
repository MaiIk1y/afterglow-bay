# 房子

独栋住宅和山上别墅都是 Blender 脚本建的模型：脚本搭出几何，烘焙环境光遮蔽和门灯亮度，打包成 `js/models/house-*.js`、
`js/models/villa-*.js`。那些文件是生成的，别手改；改脚本再重新打包。

- 住宅六种：`bungalow` `spanish` `ranch` `family` `medit` `victorian`
- 别墅三种：`villa_cantilever`（悬挑式）`villa_pavilion`（单层亭子式）`villa_terrace`（退台式，有室外楼梯），泳池 `villa_pool`
- 院子里的小件（围栏、信箱、花坛、垃圾桶……）：`yard.py`
- 公用的：`kit.py`（材质编号、烘焙、打包）、`parts.py` `body.py` `roofs.py`（住宅的门窗、屋顶）、`villakit.py`（别墅的）

```bash
PY=/tmp/bl/venv/bin/python        # Blender 的 Python 模块（bpy）
$PY build.py bungalow             # 重新打包一种或几种，每种约 20 秒
$PY build.py villa_terrace villa_pool
$PY preview.py villa_terrace      # 渲染一张预览
```

模型里除了三档几何，还有碰撞盒（`solid`）、能站人的台面和台阶（`pad`）、种花的位置（`plant`）、水面（`water`）。
游戏里由 `js/houses.js` 摆放、配色，材质在 `js/materials.js` 的 kit 材质里。
