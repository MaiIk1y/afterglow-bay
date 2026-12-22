# 给 Claude 的说明

- 只做 Mac 版：以后的改动只需要适配、测试和打包 Mac 桌面版（`desktop/` 里的 `npm run dist:mac`）。不更新在线试玩页面，不打 Windows 包，不做手机版，除非用户另外要求。
- 网页代码（`index.html`、`js/`）是 Mac 版的基础，用浏览器跑测试没问题，但不要为浏览器或别的平台单独做适配。
- 新人物模型做到一半，还没接进游戏：接着做之前先看 `tools/blender/people/README.md`（素材来源、脚本、进度、下一步）。
