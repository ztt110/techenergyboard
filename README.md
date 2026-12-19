# 中国科技与能源行情

首页展示沪深主要指数、科技和能源板块、港股参考与七只代表个股。点击个股可切换最近五个交易日的收盘图。新股观察包含三个带上市资料和来源链接的案例。

## 本地预览

安装 Node.js 24 与 curl，在项目目录执行以下命令。

```bash
npm run refresh
npm run build
python3 -m http.server 8000 --directory dist
```

浏览器访问 http://localhost:8000。使用内置快照预览时可直接执行构建和预览两条命令。

## GitHub Pages

将源码和发布工作流提交至仓库的 main 分支，在 Settings → Pages 中将 Source 设为 GitHub Actions。首次启用后打开 Actions → Update and publish market board → Run workflow。

工作流按北京时间周一至周五 17:15 获取收盘行情。18:15 再检查一次，数据齐备时复用已保存的收盘快照。GitHub Pages 在根目录提供 market.json，首页及走势图读同一份数据。休市或上游异常时，网页显示最近有效数据及日期。主要行情源为 A 股数据 API，原行情站提供备用快照。
