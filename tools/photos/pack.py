#!/usr/bin/env python3
"""把 shoot.cjs 拍的原图压成游戏里手机用的小图。

用法：python3 tools/photos/pack.py <原图文件夹> [js/photos]
房子、车、船、生意、打车目的地：640x400；手机壁纸：528x1080；剧情照片：960x600。
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageEnhance, ImageFilter


def one(job):
    src, dst = job
    name = os.path.basename(src)[:-4]
    im = Image.open(src).convert('RGB')
    w, h = (528, 1080) if name.startswith('wall') else (960, 600) if name.startswith('story') else (640, 400)
    k = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    im = im.crop((x, y, x + w, y + h)).filter(ImageFilter.UnsharpMask(1.1, 45, 2))
    im = ImageEnhance.Contrast(im).enhance(1.03)
    out = os.path.join(dst, name + '.webp')
    im.save(out, 'WEBP', quality=80 if name.startswith('wall') else 78, method=6)
    return os.path.getsize(out)


if __name__ == '__main__':
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '../../js/photos')
    os.makedirs(dst, exist_ok=True)
    jobs = [(os.path.join(src, f), dst) for f in sorted(os.listdir(src)) if f.endswith('.png')]
    with ProcessPoolExecutor(3) as ex:
        sizes = list(ex.map(one, jobs))
    print(len(sizes), 'files', round(sum(sizes) / 1e6, 2), 'MB, biggest', max(sizes) // 1024, 'KB')
