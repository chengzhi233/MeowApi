const axios = require("axios");
const cheerio = require("cheerio");
const iconv = require("iconv-lite");
function normalizeDateTime(rawDateCell, rawTimeCell) {
  const txtDate = (rawDateCell || "").trim();
  const txtTime = (rawTimeCell || "").trim();
  const mDateFromDate = txtDate.match(/(\d{4})[.\-\/](\d{2})[.\-\/](\d{2})/);
  const dateNorm = mDateFromDate
    ? `${mDateFromDate[1]}-${mDateFromDate[2]}-${mDateFromDate[3]}`
    : null;
  const mTimeFromTime = txtTime.match(/(\d{2}:\d{2}:\d{2})/);
  const mTimeFromDate = txtDate.match(/(\d{2}:\d{2}:\d{2})/);
  const timeNorm = (mTimeFromTime ? mTimeFromTime[1] : (mTimeFromDate ? mTimeFromDate[1] : null));
  return { dateNorm, timeNorm };
}
async function fetchBOCRates() {
  const url = "https://www.boc.cn/sourcedb/whpj/";
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 15000,
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"
    }
  });
  let html = iconv.decode(res.data, "utf8");
  if (!html.includes("货币名称") && !html.includes("现汇买入价")) {
    html = iconv.decode(res.data, "gbk");
  }
  const $ = cheerio.load(html);
  const rates = {};
  let latestMs = 0;
  let latestDate = null;
  let latestTime = null;
  $("tr").each((i, el) => {
    const tds = $(el).find("td");
    if (tds.length >= 8) {
      const name = tds.eq(0).text().trim();
      const toNum = (v) => {
        const s = (v || "").trim();
        return s ? parseFloat(s) : null;
      };
      const buySpot = toNum(tds.eq(1).text());
      const buyCash = toNum(tds.eq(2).text());
      const sellSpot = toNum(tds.eq(3).text());
      const sellCash = toNum(tds.eq(4).text());
      const ref = toNum(tds.eq(5).text());
      const rawDateCell = tds.eq(6).text().trim();
      const rawTimeCell = tds.eq(7).text().trim();
      const { dateNorm, timeNorm } = normalizeDateTime(rawDateCell, rawTimeCell);
      rates[name] = {
        "现汇买入价": buySpot,
        "现钞买入价": buyCash,
        "现汇卖出价": sellSpot,
        "现钞卖出价": sellCash,
        "中行折算价": ref,
        "发布日期": rawDateCell,
        "发布时间": rawTimeCell
      };
      if (dateNorm) {
        const timeForMs = timeNorm || "00:00:00";
        const ms = Date.parse(`${dateNorm}T${timeForMs}+08:00`);
        if (!Number.isNaN(ms) && ms > latestMs) {
          latestMs = ms;
          latestDate = dateNorm;
          latestTime = timeNorm || null;
        }
      }
    }
  });
  const latestISO = latestMs ? new Date(latestMs).toISOString() : null;
  return { rates, latestDate, latestTime, latestISO };
}
function safeDivide(value, amount, isToCny = true) {
  if (value === null || value === undefined) return null;
  return isToCny ? amount * (value / 100) : amount / (value / 100);
}
const map = {
  USD: "美元",
  CNY: "人民币",
  EUR: "欧元",
  JPY: "日元",
  HKD: "港币",
  GBP: "英镑",
  AUD: "澳大利亚元",
  AED: "阿联酋迪拉姆",
  CAD: "加拿大元",
  SGD: "新加坡元",
  CHF: "瑞士法郎",
  NZD: "新西兰元",
  KRW: "韩国元",
  THB: "泰国铢",
  MYR: "林吉特",
  IDR: "印尼卢比",
  PHP: "菲律宾比索",
  VND: "越南盾",
  INR: "印度卢比",
  RUB: "卢布",
  BRL: "巴西里亚尔",
  ZAR: "南非兰特",
  TRY: "土耳其里拉",
  MXN: "墨西哥比索",
  DKK: "丹麦克朗",
  SEK: "瑞典克朗",
  NOK: "挪威克朗",
  HUF: "匈牙利福林",
  CZK: "捷克克朗",
  SAR: "沙特里亚尔",
  QAR: "卡塔尔里亚尔",
  KWD: "科威特第纳尔",
  ILS: "以色列谢克尔",
  TWD: "新台币",
  MOP: "澳门元",
  MNT: "蒙古图格里克",
  BND: "文莱元",
  RSD: "塞尔维亚第纳尔",
  NPR: "尼泊尔卢比",
  KHR: "柬埔寨瑞尔"
};
module.exports = async (req, res, url) => {
  try {
    const from = (url.searchParams.get("from") || "USD").toUpperCase();
    const to = (url.searchParams.get("to") || "CNY").toUpperCase();
    const amount = parseFloat(url.searchParams.get("amount") || "100");
    const type = (url.searchParams.get("type") || "reference").toLowerCase();
    const { rates, latestDate, latestTime, latestISO } = await fetchBOCRates();
    const now = new Date();
    const queryISO = now.toISOString();
    const queryCN = now.toLocaleString("zh-CN", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    if (!map[from] || !map[to]) {
      res.writeHead(400, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        error: "不支持的币种",
        timestamp: {
          data_date: latestDate,
          data_time: latestTime,
          data_iso: latestISO,
          query_time_iso: queryISO,
          query_time_cn: queryCN,
          source: "中国银行外汇牌价"
        }
      }, null, 2));
    }
    const fromRate = rates[map[from]];
    const toRate = rates[map[to]];
    if (from !== "CNY" && !fromRate) {
      res.writeHead(500, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        error: `未获取到汇率数据: ${map[from]}`,
        timestamp: {
          data_date: latestDate,
          data_time: latestTime,
          data_iso: latestISO,
          query_time_iso: queryISO,
          query_time_cn: queryCN,
          source: "中国银行外汇牌价"
        }
      }, null, 2));
    }
    if (to !== "CNY" && !toRate) {
      res.writeHead(500, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        error: `未获取到汇率数据: ${map[to]}`,
        timestamp: {
          data_date: latestDate,
          data_time: latestTime,
          data_iso: latestISO,
          query_time_iso: queryISO,
          query_time_cn: queryCN,
          source: "中国银行外汇牌价"
        }
      }, null, 2));
    }
    const ensureSpot = (rate, field) => rate ? rate[field] ?? null : null;
    const ensureCash = (rate, field) => rate ? rate[field] ?? null : null;
    let result = {};
    let method = type;
    if (to === "CNY") {
      if (type === "cash") {
        const buy = ensureCash(fromRate, "现钞买入价");
        const sell = ensureCash(fromRate, "现钞卖出价");
        if (buy === null && sell === null) {
          method = "reference";
          result = { "参考折算价": safeDivide(fromRate["中行折算价"], amount, true) };
        } else {
          result = {
            "现钞买入价": safeDivide(buy, amount, true),
            "现钞卖出价": safeDivide(sell, amount, true)
          };
        }
      } else if (type === "spot") {
        const buy = ensureSpot(fromRate, "现汇买入价");
        const sell = ensureSpot(fromRate, "现汇卖出价");
        if (buy === null && sell === null) {
          method = "reference";
          result = { "参考折算价": safeDivide(fromRate["中行折算价"], amount, true) };
        } else {
          result = {
            "现汇买入价": safeDivide(buy, amount, true),
            "现汇卖出价": safeDivide(sell, amount, true)
          };
        }
      } else {
        result = {
          "参考折算价": safeDivide(fromRate["中行折算价"], amount, true),
          "现汇买入价": safeDivide(fromRate["现汇买入价"], amount, true),
          "现钞买入价": safeDivide(fromRate["现钞买入价"], amount, true),
          "现汇卖出价": safeDivide(fromRate["现汇卖出价"], amount, true),
          "现钞卖出价": safeDivide(fromRate["现钞卖出价"], amount, true)
        };
      }
    } else if (from === "CNY") {
      if (type === "cash") {
        const buy = ensureCash(toRate, "现钞买入价");
        const sell = ensureCash(toRate, "现钞卖出价");
        if (buy === null && sell === null) {
          method = "reference";
          result = { "参考折算价": safeDivide(toRate["中行折算价"], amount, false) };
        } else {
          result = {
            "现钞买入价": safeDivide(sell, amount, false),
            "现钞卖出价": safeDivide(buy, amount, false)
          };
        }
      } else if (type === "spot") {
        const buy = ensureSpot(toRate, "现汇买入价");
        const sell = ensureSpot(toRate, "现汇卖出价");
        if (buy === null && sell === null) {
          method = "reference";
          result = { "参考折算价": safeDivide(toRate["中行折算价"], amount, false) };
        } else {
          result = {
            "现汇买入价": safeDivide(sell, amount, false),
            "现汇卖出价": safeDivide(buy, amount, false)
          };
        }
      } else {
        result = {
          "参考折算价": safeDivide(toRate["中行折算价"], amount, false),
          "现汇买入价": safeDivide(toRate["现汇卖出价"], amount, false),
          "现钞买入价": safeDivide(toRate["现钞卖出价"], amount, false),
          "现汇卖出价": safeDivide(toRate["现汇买入价"], amount, false),
          "现钞卖出价": safeDivide(toRate["现钞买入价"], amount, false)
        };
      }
    } else {
      if (type === "cash") {
        const fromBuyCash = ensureCash(fromRate, "现钞买入价");
        const toSellCash = ensureCash(toRate, "现钞卖出价");
        if (fromBuyCash === null || toSellCash === null) {
          method = "reference";
          const cnyValue = safeDivide(fromRate["中行折算价"], amount, true);
          const toValue = safeDivide(toRate["中行折算价"], cnyValue, false);
          result = { "参考折算价": toValue, "中间人民币金额": cnyValue };
        } else {
          const cnyFromCash = safeDivide(fromBuyCash, amount, true);
          const toCash = safeDivide(toSellCash, cnyFromCash, false);
          result = { "现钞转换价": toCash, "中间人民币金额": cnyFromCash };
        }
      } else if (type === "spot") {
        const fromBuySpot = ensureSpot(fromRate, "现汇买入价");
        const toSellSpot = ensureSpot(toRate, "现汇卖出价");
        if (fromBuySpot === null || toSellSpot === null) {
          method = "reference";
          const cnyValue = safeDivide(fromRate["中行折算价"], amount, true);
          const toValue = safeDivide(toRate["中行折算价"], cnyValue, false);
          result = { "参考折算价": toValue, "中间人民币金额": cnyValue };
        } else {
          const cnyFromSpot = safeDivide(fromBuySpot, amount, true);
          const toSpot = safeDivide(toSellSpot, cnyFromSpot, false);
          result = { "现汇转换价": toSpot, "中间人民币金额": cnyFromSpot };
        }
      } else {
        const cnyValue = safeDivide(fromRate["中行折算价"], amount, true);
        const toValue = safeDivide(toRate["中行折算价"], cnyValue, false);
        result = {
          "参考折算价": toValue,
          "中间人民币金额": cnyValue,
          "现汇转换价": (fromRate["现汇买入价"] && toRate["现汇卖出价"])
            ? safeDivide(toRate["现汇卖出价"], safeDivide(fromRate["现汇买入价"], amount, true), false)
            : null,
          "现钞转换价": (fromRate["现钞买入价"] && toRate["现钞卖出价"])
            ? safeDivide(toRate["现钞卖出价"], safeDivide(fromRate["现钞买入价"], amount, true), false)
            : null
        };
      }
    }
    if (Object.keys(result).length === 0) {
        
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      from,
      to,
      amount,
      type: method,
      result,
      timestamp: {
        data_date: latestDate,
        data_time: latestTime,
        data_iso: latestISO,
        query_time_iso: queryISO,
        query_time_cn: queryCN,
        source: "中国银行外汇牌价"
      },
      exchange_rates: {
        ...(fromRate ? { [from]: fromRate } : {}),
        ...(toRate ? { [to]: toRate } : {})
      }
    }, null, 2));
  } catch (err) {
    const now = new Date();
    const queryISO = now.toISOString();
    const queryCN = now.toLocaleString("zh-CN", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      error: err.message,
      timestamp: {
        query_time_iso: queryISO,
        query_time_cn: queryCN
      }
    }, null, 2));
  }
};