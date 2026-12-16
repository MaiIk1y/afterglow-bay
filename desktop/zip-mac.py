"""在 Linux 上把 Mac 版打成 zip（在 macOS 上请用 ditto）。

和系统 zip 命令的区别：中文文件名会标成 UTF-8（Linux 版 zip 3.0 不标，Mac 解压可能乱码），
同时保留符号链接（.framework 里有）和可执行权限。
用法：python3 zip-mac.py <要打包的文件夹> <输出.zip>
"""
import os
import stat
import sys
import zipfile


def add_entry(z, path, arcname):
    st = os.lstat(path)
    if stat.S_ISLNK(st.st_mode):
        info = zipfile.ZipInfo(arcname)
        info.create_system = 3
        info.external_attr = (stat.S_IFLNK | 0o755) << 16
        z.writestr(info, os.readlink(path), zipfile.ZIP_STORED)
    else:
        z.write(path, arcname)  # 文件夹和普通文件：权限、目录标记由 zipfile 自己记下


def main(src, out):
    if os.path.exists(out):
        os.remove(out)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for dirpath, dirnames, filenames in os.walk(src):
            dirnames.sort()
            for name in dirnames + sorted(filenames):
                path = os.path.join(dirpath, name)
                add_entry(z, path, os.path.relpath(path, src))
    with zipfile.ZipFile(out) as z:
        bad = [i.filename for i in z.infolist() if not i.filename.isascii() and not i.flag_bits & 0x800]
        if bad:
            sys.exit('这些文件名没有标成 UTF-8：' + '、'.join(bad))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('用法：python3 zip-mac.py <文件夹> <输出.zip>')
    main(sys.argv[1], sys.argv[2])
