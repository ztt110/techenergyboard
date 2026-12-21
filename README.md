# 中国科技与能源行情

公开网站：<https://ztt110.github.io/techenergyboard/>。现有 GitHub Pages 项目，不要求访客登录；行情源和 GitHub Actions 的可用性仍决定实际更新时效。

## 更新内容

- 全市场收盘：主要指数、完整 31 个一级行业、涨跌家数、成交额、行业轮动及代表个股五日图，不用个股样本代替全市场。
- 宏观经济分析：生产、消费、GDP、制造业 PMI、CPI/PPI、对外贸易、能源生产、国内 LPR、美联储利率，以及经济数据与当日股市关系。各指标 保留统计期与发布日期，月度或季度无新发布时不伪造新数值。
- 经济政策：每天核对国家发展改革委官方发布目录并展示最近相关公告、原文链接和经济观察方向；这不是全网新闻爬取，也不声称某条新闻直接导致股价变化。
- 新股：每日核查上市日历、实际收盘价、资料与观察优先级。没有明显优于原名单且资料齐全的候选，不换股；报价或候选数据不完整时保留原名单及真实日期。

## 每日自动发布

`.github/workflows/pages.yml` 在北京时间 **每天 17:15** 检查宏观/政策和行情，新数据按实际发布；周一至周五 **18:15、21:23** 再检查。周末和交易所已确认休市日使用最近真实收盘日期，仍核对经济、政策及新股。官方休市日历不可核验时不会猜测未来节假日。

流程在 GitHub 托管 runner 上直接获取数据，保留原公开 ChatGPT Site API 作为备用校验源。按匿名行情 API 限额排队请求、一次限流重试，并验证日期、数量、完整性；各模块独立更新，旧数据不冒充新数据。`data/*.json` 是持久化快照及核查报告。运行后先提交数据、构建并发布，再从公开 Pages URL 读回 market/IPO/macro/update JSON，校验此次检查时间、模块实际数据日期与状态；不完整时页面仍展示真实最近记录，工作流最后一步明确失败，下一轮自动复查。运行记录：<https://github.com/ztt110/techenergyboard/actions>。

GitHub 定时任务可能延迟、跳过或因 GitHub 政策而暂停；上游接口可能不可达。页面显示实际检查时间和失败原因，超过当天 17:15 仍没有当日任务记录时显示警告，不承诺没有源故障或调度延迟。不要将财经资讯视为买卖建议。

## 一次性配置

仓库 Settings → Pages → Build and deployment → Source = GitHub Actions。确保 Actions 已启用、main 为默认分支，仓库允许工作流使用 `contents:write` 保存快照。打开 Actions → Update and publish market board → Run workflow → main，等待 build / deploy / verify 通过并检查网页。若工作流 `git push` 因保护分支/权限失败，需要仓库管理员检查 Actions 权限；不要关闭分支保护或强制推送。已采用 GitHub 官方 Pages 构建和部署动作。

## 本地验证

Node.js 24、curl。无需第三方依赖或 API 密钥。实际数据源允许普通 HTTPS 请求的环境下：

```bash
npm test
npm run refresh       # 获取最新可核实数据；-- --force 可强制重新核对当日已有收盘
npm run build
python3 -m http.server 8000 --directory dist
```

打开 http://localhost:8000。使用预置的已核实快照时可直接执行 `npm run build`。JSON 入口为 `market.json`、`overview.json`、`macro.json`、`ipo.json`、`update.json`。GitHub Pages 不运行服务器回调，网页定时重新读取公开 JSON，数据由 Actions 更新。

来源：国家统计局官方发布、中国银行 LPR 公告、美联储 FOMC 公告、国家发展改革委新闻发布、上交所休市安排、东方财富全行业及新股资料、A股数据 API 等；每项报道及数值均保留对应来源。经济解读为依据来源和阈值生成的规则化分析，不是人工或大模型每天编造的投资判断。
