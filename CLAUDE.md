# 给 Claude 的说明

- 只做 Mac 版：以后的改动只需要适配、测试和打包 Mac 桌面版（`desktop/` 里的 `npm run dist:mac`）。不更新在线试玩页面，不打 Windows 包，不做手机版，除非用户另外要求。
- 所有工作由主智能体自己做，不要使用子智能体，除非用户明确提出要用。
- 网页代码（`index.html`、`js/`）是 Mac 版的基础，用浏览器跑测试没问题，但不要为浏览器或别的平台单独做适配。
- 写实人物由 `tools/blender/` 的脚本生成，`js/people/data/` 是导出的数据，不要手改；要改模型先看 `tools/blender/people/README.md`。
- 窗户、橱窗后面的房间是 Blender 渲染的图集 `js/models/rooms.webp`，能走进去的店铺、住宅、名车馆是 `js/models/rooms/*.bin`，都是生成的；要改先看 `tools/blender/rooms/README.md`。
- 船是 `js/models/boats.bin`（生成的，看 `tools/blender/boats/README.md`）；手机网站的照片在 `js/photos/`，是从游戏里拍的（看 `tools/photos/README.md`）。
- 住宅和山上别墅是 Blender 脚本建的模型，`js/models/house-*.js`、`villa-*.js` 是生成的；要改先看 `tools/blender/houses/README.md`。
- 所有东西都要是原创的：车、船、枪、衣服、店名、地名、音乐都不用真实品牌，也不照着某个现有游戏的角色、地图、名字做。
