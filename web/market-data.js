const caseSnapshotDate = "2026-12-11";
const caseDates = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", caseSnapshotDate];

export const indices = [
  {name: "上证指数", code: "000001", symbol: "SSE:000001"},
  {name: "深证成指", code: "399001", symbol: "SZSE:399001"},
  {name: "创业板指", code: "399006", symbol: "SZSE:399006"},
  {name: "科创50", code: "000688", symbol: "SSE:000688"}
];

export const hongKong = [
  {name: "恒生指数", symbol: "HSI:HSI"},
  {name: "恒生科技", symbol: "HSI:HSTECH"}
];

const investing = "https://cn.investing.com/equities/";

export const stocks = [
  {name: "中芯国际", code: "688981", symbol: "SSE:688981", group: "科技", field: "晶圆代工", source: investing + "semiconductor-manufacturing-intl-co-historical-data"},
  {name: "寒武纪", code: "688256", symbol: "SSE:688256", group: "科技", field: "AI 芯片", source: investing + "cambricon-technologies-corp-ltd-historical-data"},
  {name: "中际旭创", code: "300308", symbol: "SZSE:300308", group: "科技", field: "光通信设备", source: investing + "shandong-zhongji-electrical-historical-data"},
  {name: "中国神华", code: "601088", symbol: "SSE:601088", group: "能源", field: "煤炭", source: investing + "china-shenhua-historical-data"},
  {name: "中国石油", code: "601857", symbol: "SSE:601857", group: "能源", field: "油气", source: investing + "petrochina-ss-historical-data"},
  {name: "长江电力", code: "600900", symbol: "SSE:600900", group: "能源", field: "水电", source: investing + "yangtze-power-historical-data"},
  {name: "宁德时代", code: "300750", symbol: "SZSE:300750", group: "能源", field: "动力电池", source: investing + "amperex-tech-a-historical-data"}
];

export const newStocks = [
  {
    name: "华晟智能", code: "920067", exchange: "北交所", field: "智能仓储", listed: "2026-11-23", issue: 23.52,
    dates: ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", ...caseDates],
    values: [39.10, 33.02, 28.80, 25.95, 28.56, 30.88, 28.00, 28.06, 27.84, 25.65, 24.68, 25.57, 25.05, 25.12, 25.62],
    business: "给轮胎、锂电池等工厂做自动化仓库。设备搬货、存货，软件负责记录货物放在哪里。",
    trend: "首日收于 39.10 元，随后回落。最近五个收盘价在 24.68 至 25.62 元之间，围绕 25 元波动。",
    upside: "保荐书披露，截至 2026 年 6 月底，公司在手订单约 41.78 亿元。先看项目能否按计划交付并通过验收，再看公司能否收到货款。",
    watch: "1 至 9 月，归股东的净利润比上年同期多 18.38%，单看 7 至 9 月则少了 39.20%。按公司披露的全年估计，第四季度还需赚约 5,500 万至 7,500 万元。",
    sources: [
      ["证监会上市信息", "https://www.csrc.gov.cn/qingdao/c101719/c7672295/content.shtml"],
      ["北交所招股书", "https://www.bse.cn/disclosure/2026/2026-11-09/1794216433853_702376.pdf"],
      ["公司三季报全文", "https://vip.stock.finance.sina.com.cn/corp/view/vCB_AllBulletinDetail.php?id=12673401&stockid=920067"],
      ["21 财经订单报道", "https://m.21jingji.com/article/20261125/herald/e381145d0e0a7eb87db5a185e1f82045.html"],
      ["上市以来行情", "https://www.zhunshangshi.com/hq/detail.php?ts_code=920067.BJ"]
    ]
  },
  {
    name: "傲拓科技", code: "688845", exchange: "科创板", field: "工业控制", listed: "2026-12-02", issue: 18.18,
    dates: ["2026-12-02", "2026-12-03", "2026-12-04", ...caseDates],
    values: [73.47, 68.12, 70.75, 55.50, 51.39, 50.31, 50.65, 52.01],
    business: "给水电站和工厂卖控制器。控制器可以根据传感器读数，让机器按设定步骤启动、停止或调节。",
    trend: "首日收于 73.47 元，随后回落。12 月 9 日收于 50.31 元，之后连续两天小幅回升。",
    upside: "2026 年前三季度，归股东的净利润比上年同期增加约 21%。公司披露水利水电等领域业务进展顺利。后续看新增项目能否继续带动设备销售。",
    watch: "12 月 11 日股价仍约为发行价的 2.9 倍。后续财报可以验证销售增长能否持续，以及多卖设备后每股实际多赚了多少钱。",
    sources: [
      ["上交所上市公告", "https://big5.sse.com.cn/site/cht/www.sse.com.cn/disclosure/announcement/listing/ipo/c/c_20261201_10839592.shtml"],
      ["招股说明书", "https://static.cninfo.com.cn/finalpage/2026-11-27/1225691137.PDF"],
      ["上市以来行情", "https://www.laocaifu.com/stock/688845/lishi/"]
    ]
  },
  {
    name: "猎奇智能", code: "301661", exchange: "创业板", field: "光通信设备", listed: "2026-12-08", issue: 97.53,
    dates: caseDates.slice(1), values: [461.00, 440.25, 468.61, 460.88],
    business: "卖组装光模块的设备。光模块让数据沿光纤快速传输，常用在数据中心内的设备之间。",
    trend: "上市以来的四个收盘价在 440.25 至 468.61 元之间。12 月 11 日收盘接近首日收盘价。",
    upside: "2026 年前三季度收入约为上年同期的 3 倍。公司能否持续增长，要看客户扩产时是否继续采购，以及其他客户能否贡献更多订单。",
    watch: "2026 年上半年约 65% 的收入来自第一大客户。若这家客户放慢采购，销售会受影响。12 月 11 日股价已经超过发行价的 4 倍。",
    sources: [
      ["上市公告书", "https://static.cninfo.com.cn/finalpage/2026-12-07/1225710230.PDF"],
      ["招股说明书", "https://static.cninfo.com.cn/finalpage/2026-12-02/1225700534.PDF"],
      ["上市以来行情", "https://www.laocaifu.com/stock/301661/lishi/"]
    ]
  }
];
