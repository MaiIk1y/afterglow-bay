# 手机网站上的照片

手机里卖房子、车、船的网站用的照片，都是在真的游戏里（高画质）按固定机位拍的，压小以后放在 `js/photos/`，别手改。
改了车、船、房子的样子就重拍那几张。

```bash
node tools/photos/shoot.cjs /tmp/photos cars              # 一整组：cars boats homes biz places wall
node tools/photos/shoot.cjs /tmp/photos boats boat-classic-0,boat-classic-1
node tools/photos/shoot.cjs /tmp/photos cars '' 1/2       # 分两份同时拍
python3 tools/photos/pack.py /tmp/photos                  # 压成 js/photos/*.webp（640×400，壁纸 528×1080）
```

需要 playwright 和它的 Chromium，以及 python3 的 Pillow；three.js 默认用 `desktop/node_modules` 里那份，也可以用环境变量 `THREE_JS` 指定。
机位都在 `shots.cjs` 里。
