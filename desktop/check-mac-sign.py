"""独立核对 Mac 版 .app 的 ad-hoc 签名（在没有 Mac、用不了 codesign 时用）。

查的内容：
  · 每个 Mach-O 文件、每个架构：签名在文件末尾、页哈希全部正确、是 ad-hoc 且不再是 linker-signed；
  · 每个包（.app / .framework）的主程序：绑定了 Info.plist 和 _CodeSignature/CodeResources；
  · CodeResources 清单：列出的文件哈希都对，嵌套代码的 cdhash 对得上且列全了所有架构，
    目录里没有漏签的文件。
用法：python3 check-mac-sign.py <路径/晚霞湾.app>
"""
import hashlib
import os
import plistlib
import re
import struct
import sys

errors = []
CPU = {7: 'x86', 16777223: 'x86_64', 12: 'arm', 16777228: 'arm64'}
MACHO = (0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xbebafeca)


def err(msg):
    errors.append(msg)


def is_macho(p):
    with open(p, 'rb') as f:
        head = f.read(4)
    return len(head) == 4 and struct.unpack('>I', head)[0] in MACHO


def slices(b):
    if struct.unpack('>I', b[:4])[0] == 0xcafebabe:
        for i in range(struct.unpack('>I', b[4:8])[0]):
            cpu, _sub, off, size, _align = struct.unpack('>iiIII', b[8 + i * 20:28 + i * 20])
            yield CPU.get(cpu, cpu), b[off:off + size]
    else:
        yield CPU.get(struct.unpack('<i', b[4:8])[0]), b


def code_signature(m):
    ncmds = struct.unpack('<I', m[16:20])[0]
    p = 32 if struct.unpack('<I', m[:4])[0] == 0xfeedfacf else 28
    for _ in range(ncmds):
        cmd, size = struct.unpack('<II', m[p:p + 8])
        if cmd == 0x1d:  # LC_CODE_SIGNATURE
            return struct.unpack('<II', m[p + 8:p + 16])
        p += size
    return None


def check_macho(path, info_plist=None, code_resources=None):
    """核对一个 Mach-O 的每个架构，返回 {架构: cdhash}。"""
    b = open(path, 'rb').read()
    result = {}
    for arch, m in slices(b):
        tag = f'{path} [{arch}]'
        cs = code_signature(m)
        if not cs:
            err(f'{tag} 没有签名')
            continue
        off, size = cs
        if off + size != len(m):
            err(f'{tag} 签名不在文件末尾')
        sb = m[off:off + size]
        magic, _length, count = struct.unpack('>III', sb[:12])
        if magic != 0xfade0cc0:
            err(f'{tag} 签名格式不对')
            continue
        blobs = {}
        for i in range(count):
            kind, o = struct.unpack('>II', sb[12 + i * 8:20 + i * 8])
            blobs[kind] = sb[o:o + struct.unpack('>I', sb[o + 4:o + 8])[0]]
        cd = blobs.get(0)
        if cd is None:
            err(f'{tag} 没有 CodeDirectory')
            continue
        (_m, _l, _ver, flags, hoff, _ioff, nspecial, ncode, climit,
         hsize, htype, _plat, pshift) = struct.unpack('>IIIIIIIIIBBBB', cd[:40])
        if htype != 2 or hsize != 32:
            err(f'{tag} 哈希不是 sha256')
        if not flags & 0x2:
            err(f'{tag} 不是 ad-hoc 签名')
        if flags & 0x20000:
            err(f'{tag} 还是 linker-signed，没有重新签名')
        if climit != off:
            err(f'{tag} 签名覆盖的范围不对')
        page = 1 << pshift
        if ncode != (climit + page - 1) // page:
            err(f'{tag} 页数不对')
        for i in range(ncode):
            if cd[hoff + i * hsize:hoff + (i + 1) * hsize] != hashlib.sha256(m[i * page:min((i + 1) * page, climit)]).digest():
                err(f'{tag} 第 {i} 页哈希不对')
                break

        def slot(k):
            return cd[hoff - k * hsize:hoff - (k - 1) * hsize] if k <= nspecial else None
        if 2 in blobs and slot(2) != hashlib.sha256(blobs[2]).digest():
            err(f'{tag} Requirements 哈希不对')
        if info_plist and slot(1) != hashlib.sha256(open(info_plist, 'rb').read()).digest():
            err(f'{tag} 没有正确绑定 Info.plist')
        if code_resources and slot(3) != hashlib.sha256(open(code_resources, 'rb').read()).digest():
            err(f'{tag} 没有正确绑定 CodeResources')
        result[arch] = hashlib.sha256(cd).digest()[:20]
    return result


def layout(path):
    """返回包的 (内容目录, 主程序, Info.plist)。"""
    if path.endswith('.app'):
        root = os.path.join(path, 'Contents')
        info = os.path.join(root, 'Info.plist')
        return root, os.path.join(root, 'MacOS', plistlib.load(open(info, 'rb'))['CFBundleExecutable']), info
    if path.endswith('.framework'):
        versions = os.path.join(path, 'Versions')
        return layout(os.path.join(versions, os.readlink(os.path.join(versions, 'Current'))))
    info = os.path.join(path, 'Resources', 'Info.plist')  # 框架的 Versions/A
    return path, os.path.join(path, plistlib.load(open(info, 'rb'))['CFBundleExecutable']), info


def check_bundle(path, depth=0):
    root, exe, info = layout(path)
    cr = os.path.join(root, '_CodeSignature', 'CodeResources')
    if not os.path.exists(cr):
        err(f'{path} 没有 _CodeSignature/CodeResources')
        return {}
    pl = plistlib.load(open(cr, 'rb'))
    files2 = pl['files2']
    omit = [re.compile(k) for k, v in pl.get('rules2', {}).items() if isinstance(v, dict) and v.get('omit')]
    main = check_macho(exe, info, cr)
    print('  ' * depth + os.path.basename(path) + '：' + '、'.join(main))
    nested_dirs = []
    for rel, v in files2.items():
        p = os.path.join(root, rel)
        if 'symlink' in v:
            if not os.path.islink(p) or os.readlink(p) != v['symlink']:
                err(f'{p} 符号链接和清单不符')
        elif 'cdhash' in v:
            if os.path.isdir(p):
                nested_dirs.append(rel)
                hashes = set(check_bundle(p, depth + 1).values())
            else:
                hashes = set(check_macho(p).values())
            if v['cdhash'] not in hashes:
                err(f'{p} 清单里的 cdhash 对不上')
            listed = {bytes.fromhex(h) for h in re.findall(r'cdhash H"([0-9a-f]+)"', v.get('requirement', ''))}
            if listed != hashes:
                err(f'{p} requirement 没有列全各架构：{v.get("requirement")}')
        elif not os.path.isfile(p):
            if not v.get('optional'):
                err(f'{p} 在清单里，但文件不存在')
        elif hashlib.sha256(open(p, 'rb').read()).digest() != v['hash2']:
            err(f'{p} 内容和清单哈希不符')
        elif is_macho(p):
            check_macho(p)  # 当作资源封存的库（如 Libraries/*.dylib）自身也要签好
    for dirpath, dirnames, filenames in os.walk(root):
        reldir = os.path.relpath(dirpath, root)
        if reldir == '_CodeSignature' or any(reldir == d or reldir.startswith(d + '/') for d in nested_dirs):
            dirnames[:] = []
            continue
        for n in filenames + [d for d in dirnames if os.path.islink(os.path.join(dirpath, d))]:
            rel = os.path.normpath(os.path.join(reldir, n))
            if os.path.join(root, rel) in (exe, info) or rel in files2 or any(o.search(rel) for o in omit):
                continue
            err(f'{os.path.join(root, rel)} 不在签名清单里')
    return main


if __name__ == '__main__':
    if len(sys.argv) != 2 or not sys.argv[1].rstrip('/').endswith('.app'):
        sys.exit('用法：python3 check-mac-sign.py <路径/某某.app>')
    check_bundle(sys.argv[1].rstrip('/'))
    if errors:
        print('\n签名有问题：')
        for e in errors:
            print(' -', e)
        sys.exit(1)
    print('签名核对全部通过。')
