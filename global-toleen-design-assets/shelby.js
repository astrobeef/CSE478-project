/* Showcase-owned copy: preserve citizenship calculations and scope all implementation variables. */
(/* Isolate the copied citizenship implementation while preserving its original update hook. */ function initializeCitizenshipShowcase() {
const NC_DATA_URL = "data/shelby-data/nationality_by_year_state.csv"; // from build_nationality_data.py
const NC_TOP_N = 10;
const NC_OTHER = "All other countries"; // must match the build script
// ICE's newest month is usually a partial month; leave it out of every total.
const NC_DROP_PARTIAL_LAST_MONTH = true;
const NC_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const NC_STATES = {
  AL:"Alabama", AK:"Alaska", AZ:"Arizona", AR:"Arkansas", CA:"California", CO:"Colorado",
  CT:"Connecticut", DE:"Delaware", DC:"District of Columbia", FL:"Florida", GA:"Georgia",
  HI:"Hawaii", ID:"Idaho", IL:"Illinois", IN:"Indiana", IA:"Iowa", KS:"Kansas", KY:"Kentucky",
  LA:"Louisiana", ME:"Maine", MD:"Maryland", MA:"Massachusetts", MI:"Michigan", MN:"Minnesota",
  MS:"Mississippi", MO:"Missouri", MT:"Montana", NE:"Nebraska", NV:"Nevada", NH:"New Hampshire",
  NJ:"New Jersey", NM:"New Mexico", NY:"New York", NC:"North Carolina", ND:"North Dakota",
  OH:"Ohio", OK:"Oklahoma", OR:"Oregon", PA:"Pennsylvania", RI:"Rhode Island",
  SC:"South Carolina", SD:"South Dakota", TN:"Tennessee", TX:"Texas", UT:"Utah", VT:"Vermont",
  VA:"Virginia", WA:"Washington", WV:"West Virginia", WI:"Wisconsin", WY:"Wyoming"
};
const NC_NAME_TO_CODE = {};
Object.keys(NC_STATES).forEach(/* Apply the original per-item chart or table update. */ c => { NC_NAME_TO_CODE[NC_STATES[c].toLowerCase()] = c; });

// Accepts "TX", "texas", "Texas", null, "all", or a map feature. Returns a full state name or "ALL".
/* Accept the original state names, abbreviations, national aliases, and feature objects. */ function ncNormalizeState(input) {
  if (input && typeof input === "object") input = (input.properties && input.properties.name) || input.name;
  if (input === null || input === undefined) return "ALL";
  const s = String(input).trim();
  if (!s) return "ALL";
  const low = s.toLowerCase();
  if (["all","all states","national","nationwide","us","u.s.","united states","usa"].includes(low)) return "ALL";
  const up = s.toUpperCase();
  if (NC_STATES[up]) return NC_STATES[up];
  if (NC_NAME_TO_CODE[low]) return NC_STATES[NC_NAME_TO_CODE[low]];
  console.warn(`updateNationalityChart: don't recognize state "${input}", showing all states.`);
  return "ALL";
}

/* Present the national sentinel as the readable All states label. */ function ncStateName(s) { return s === "ALL" ? "All states" : s; }
/* Sum the requested inclusive monthly interval without changing numeric values. */ function ncSum(arr, from, to) { let t = 0; for (let i = from; i <= to; i++) t += arr[i]; return t; }

const NC_CAT_ORDER = ["Convicted criminal", "Pending criminal charges", "Other immigration violator"];

// rows: [{year, month, state, citizenship, criminality, count}] -> monthly arrays per state, category and country
/* Index monthly citizenship/category counts and preserve exclusion of the latest partial month. */ function ncBuildIndex(rows, dropLast) {
  let minKey = Infinity, maxKey = -Infinity;
  const ok = /* Retain only usable numeric citizenship records. */ r => r && Number.isFinite(r.year) && Number.isFinite(r.month) && Number.isFinite(r.count);
  const catSet = new Set();
  for (const r of rows) {
    if (!ok(r)) continue;
    const k = r.year * 12 + r.month - 1;
    if (k < minKey) minKey = k;
    if (k > maxKey) maxKey = k;
    catSet.add(r.criminality || "Not recorded");
  }
  if (!Number.isFinite(minKey)) return null;
  if (dropLast && maxKey > minKey) maxKey -= 1;
  const cats = NC_CAT_ORDER.filter(/* Keep the records included by the chart’s existing selection rule. */ c => catSet.has(c))
    .concat(Array.from(catSet).filter(/* Keep the records included by the chart’s existing selection rule. */ c => !NC_CAT_ORDER.includes(c)).sort());
  const n = maxKey - minKey + 1;
  const byState = new Map();
  const slot = /* Create or retrieve the monthly aggregation slot for a state and category. */ (code, cat) => {
    if (!byState.has(code)) byState.set(code, { cats: new Map() });
    const st = byState.get(code);
    if (!st.cats.has(cat)) st.cats.set(cat, { total: new Float64Array(n), countries: new Map() });
    return st.cats.get(cat);
  };
  const add = /* Accumulate one country’s monthly count into its original totals. */ (cs, country, i, c) => {
    cs.total[i] += c;
    if (!cs.countries.has(country)) cs.countries.set(country, new Float64Array(n));
    cs.countries.get(country)[i] += c;
  };
  for (const r of rows) {
    if (!ok(r)) continue;
    const k = r.year * 12 + r.month - 1;
    if (k < minKey || k > maxKey) continue;
    const i = k - minKey, cat = r.criminality || "Not recorded";
    add(slot(r.state, cat), r.citizenship, i, r.count);
    add(slot("ALL", cat), r.citizenship, i, r.count);
  }
  const years = [];
  for (let y = Math.floor(minKey / 12); y <= Math.floor(maxKey / 12); y++) {
    const a = Math.max(y * 12, minKey), b = Math.min(y * 12 + 11, maxKey);
    years.push({ year: y, from: a - minKey, to: b - minKey,
      firstMonth: a - y * 12 + 1, lastMonth: b - y * 12 + 1, partial: (b - a + 1) < 12 });
  }
  return { byState, cats, minKey, maxKey, n, years };
}

// Sums over the selected criminality categories `sel` (an array of category names)
/* Sum only included criminal-history categories over the requested period. */ function ncTotalSum(st, sel, from, to) {
  let t = 0;
  for (const c of sel) { const cs = st.cats.get(c); if (cs) t += ncSum(cs.total, from, to); }
  return t;
}
/* Sum one country’s counts for selected categories and months. */ function ncCountrySum(st, name, sel, from, to) {
  let t = 0;
  for (const c of sel) {
    const cs = st.cats.get(c), arr = cs && cs.countries.get(name);
    if (arr) t += ncSum(arr, from, to);
  }
  return t;
}

/* Label full and partial years with their original month ranges. */ function ncYearLabel(yr) {
  if (!yr.partial) return String(yr.year);
  const a = NC_MONTHS[yr.firstMonth - 1], b = NC_MONTHS[yr.lastMonth - 1];
  return `${yr.year} (${a === b ? a : a + "–" + b})`;
}

// Rows for one state and year, with the comparison period (same months of the year before).
// `sel` = criminality categories to include (default: all). Each row also carries `parts` for the stacked bar.
/* Preserve top-country ranking, shares, other-country totals, and comparable prior periods. */ function ncSnapshot(index, state, yi, topN, sel) {
  sel = index.cats.filter(/* Keep the records included by the chart’s existing selection rule. */ c => !sel || sel.includes(c));
  const yr = index.years[yi];
  const st = index.byState.get(state);
  const snap = { state, yr, sel, total: 0, rows: [], other: null, cmp: null,
    catTotals: index.cats.map(/* Transform each record into the original chart value or mark. */ c => ({ cat: c, count: 0 })) };
  if (!st) return snap;
  snap.catTotals = index.cats.map(/* Transform each record into the original chart value or mark. */ c => ({ cat: c, count: ncTotalSum(st, [c], yr.from, yr.to) }));
  snap.total = ncTotalSum(st, sel, yr.from, yr.to);
  if (yi > 0 && index.years[yi - 1].year === yr.year - 1) {
    const from = (yr.year - 1) * 12 + yr.firstMonth - 1 - index.minKey;
    const to = (yr.year - 1) * 12 + yr.lastMonth - 1 - index.minKey;
    if (from >= 0) snap.cmp = { year: yr.year - 1, from, to, total: ncTotalSum(st, sel, from, to), sameMonths: yr.partial };
  }
  const cmp = snap.cmp;
  const names = new Set();
  for (const c of sel) {
    const cs = st.cats.get(c);
    if (cs) for (const k of cs.countries.keys()) if (k !== NC_OTHER) names.add(k);
  }
  const list = [];
  for (const name of names) {
    const c = ncCountrySum(st, name, sel, yr.from, yr.to);
    if (c > 0) list.push({ name, count: c });
  }
  list.sort(/* Keep the original deterministic ordering. */ (a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const top = list.slice(0, topN);
  let topPrev = 0, topSum = 0;
  for (const r of top) {
    r.share = snap.total ? r.count / snap.total : 0;
    topSum += r.count;
    r.parts = sel.map(/* Transform each record into the original chart value or mark. */ cat => ({ cat, ci: index.cats.indexOf(cat), count: ncCountrySum(st, r.name, [cat], yr.from, yr.to) }));
    if (cmp) {
      r.prevCount = ncCountrySum(st, r.name, sel, cmp.from, cmp.to);
      r.prevShare = cmp.total ? r.prevCount / cmp.total : 0;
      topPrev += r.prevCount;
    }
  }
  snap.rows = top;
  if (snap.total > 0 && snap.total - topSum > 0) {
    const o = { name: NC_OTHER, count: snap.total - topSum, share: (snap.total - topSum) / snap.total, isOther: true, parts: [] };
    if (cmp) { o.prevCount = cmp.total - topPrev; o.prevShare = cmp.total ? o.prevCount / cmp.total : 0; }
    snap.other = o;
  }
  return snap;
}

// One value per year for the sparkline (count or share of that year's arrests in the selected categories)
/* Build the original count/share sparkline series for each year. */ function ncSeries(index, state, name, metric, sel) {
  sel = index.cats.filter(/* Keep the records included by the chart’s existing selection rule. */ c => !sel || sel.includes(c));
  const st = index.byState.get(state);
  return index.years.map(/* Transform each record into the original chart value or mark. */ (yr, yi) => {
    const c = st ? ncCountrySum(st, name, sel, yr.from, yr.to) : 0;
    const t = st ? ncTotalSum(st, sel, yr.from, yr.to) : 0;
    return { yi, partial: yr.partial, value: metric === "share" ? (t ? c / t : 0) : c };
  });
}

/* Preserve directional count changes and percentage-point comparisons. */ function ncDelta(d, metric, cmp) {
  if (!cmp || d.prevCount === undefined) return { text: "n/a", dir: "na" };
  if (metric === "share") {
    const pp = (d.share - d.prevShare) * 100;
    if (Math.abs(pp) < 0.05) return { text: "■ no change", dir: "flat" };
    return { text: (pp > 0 ? "▲ +" : "▼ −") + Math.abs(pp).toFixed(1) + " pts", dir: pp > 0 ? "up" : "down" };
  }
  if (d.prevCount === 0) return { text: d.count > 0 ? "new" : "n/a", dir: d.count > 0 ? "up" : "na" };
  const pct = (d.count - d.prevCount) / d.prevCount * 100;
  if (Math.abs(pct) < 0.5) return { text: "■ no change", dir: "flat" };
  return { text: (pct > 0 ? "▲ +" : "▼ −") + Math.abs(pct).toFixed(0) + "%", dir: pct > 0 ? "up" : "down" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { ncNormalizeState, ncBuildIndex, ncSnapshot, ncSeries, ncDelta, ncYearLabel, ncTotalSum, ncCountrySum, NC_OTHER, NC_CAT_ORDER };
}

/* ---------- drawing (needs D3 and a browser) ---------- */
let ncIndex = null, ncState = "ALL", ncYi = 0, ncMetric = "count", ncReady = false, ncTimer = null, ncSel = [];
const nc = {};
const ncFmt = /* Format an arrest count with the original integer grouping. */ n => Math.round(n).toLocaleString("en-US");
const ncPct = /* Format shares with the original precision rules. */ v => (v * 100 < 10 ? (v * 100).toFixed(1) : Math.round(v * 100)) + "%";
const ncReduce = /* Respect the reader’s reduced-motion preference. */ () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

/* Load and parse the existing citizenship CSV from the project root. */ function ncLoadRows() {
  const parse = /* Parse the original numeric CSV fields without changing their values. */ d => ({ year: +d.year, month: +d.month, state: d.state, citizenship: d.citizenship, criminality: d.criminality, count: +d.count });
  // The showcase uses the bundled CSV directly through Live Server.
  return d3.csv(NC_DATA_URL, parse);
}

/* Report settled rendering or failure to the newspaper preview controller. */
/* Report settled citizenship rendering or failure to the newspaper preview controller. */ function ncNotify(status) {
  document.querySelector('#nc-panel').dataset.chartStatus = status;
  window.dispatchEvent(new CustomEvent('newspaper:chart-update', { detail: { key: 'shelby', status } }));
}
/* Initialize the original citizenship controls and chart, or report the local-data failure. */ function ncStart() {
  ncNotify('loading');
  ncLoadRows()
    .then(/* Continue chart initialization or notify the preview after rendering settles. */ rows => {
      ncIndex = ncBuildIndex(rows, NC_DROP_PARTIAL_LAST_MONTH);
      if (!ncIndex) throw new Error("no usable rows in " + NC_DATA_URL);
      ncYi = ncIndex.years.length - 1;
      ncSel = ncIndex.cats.slice();
      ncBuildControls();
      ncBuildChart();
      ncReady = true;
      ncDraw(false);
      document.querySelector('#nc-load').hidden = true;
      d3.select('#nc-panel').selectAll('button, select').property('disabled', false);
    })
    .catch(/* Handle loading failure or an interrupted transition without leaving stale work. */ err => {
      console.error(err);
      const status = document.querySelector('#nc-load');
      status.hidden = false;
      status.setAttribute('role', 'alert');
      status.textContent = "Could not load citizenship data. Open global-toleen-design.html with Live Server and check " + NC_DATA_URL + ". " + err.message;
      ncNotify('error');
      d3.select("#nc-subtitle").text("Couldn't load the data. Check that " + NC_DATA_URL + " exists and that the page is opened with Live Server.");
    });
}

/* Retain state/year controls, count/share measures, category filtering, and playback. */ function ncBuildControls() {
  const states = Array.from(ncIndex.byState.keys()).filter(/* Keep the records included by the chart’s existing selection rule. */ s => s !== "ALL").sort(/* Keep the original deterministic ordering. */ (a, b) => a.localeCompare(b));
  const options = [["ALL", "All states"]].concat(states.map(/* Transform each record into the original chart value or mark. */ s => [s, s]));
  d3.select("#nc-state").selectAll("option").data(options).join("option").attr("value", /* Derive this SVG attribute from the original bound data. */ d => d[0]).text(/* Format the original bound value for its displayed label. */ d => d[1]);
  d3.select("#nc-state").on("change", /* Handle the original pointer, keyboard, filter, or transition interaction. */ function () { ncStop(); ncUpdate(this.value, null, true); });

  d3.select("#nc-years").selectAll("button").data(ncIndex.years).join("button")
    .attr("type", "button").attr("class", "nc-btn").text(ncYearLabel)
    .on("click", /* Handle the original pointer, keyboard, filter, or transition interaction. */ (event, yr) => { ncStop(); ncUpdate(null, ncIndex.years.indexOf(yr), true); });

  // Criminal-history legend doubles as a filter: click a category to include or exclude it.
  d3.select("#nc-crim").selectAll("button").data(ncIndex.cats).join("button")
    .attr("type", "button").attr("class", "nc-cat")
    .each(/* Render each bound row or category with its original values. */ function (cat, i) {
      const b = d3.select(this);
      b.append("span").attr("class", "nc-sw nc-c" + i);
      b.append("span").attr("class", "nc-cat-name").text(cat);
      b.append("span").attr("class", "nc-cat-n");
    })
    .on("click", /* Handle the original pointer, keyboard, filter, or transition interaction. */ (event, cat) => {
      const on = ncSel.includes(cat);
      if (on && ncSel.length === 1) return;   // keep at least one category showing
      ncSel = ncIndex.cats.filter(/* Keep the records included by the chart’s existing selection rule. */ c => (c === cat ? !on : ncSel.includes(c)));
      ncDraw(true);
    });

  d3.select("#nc-metric").selectAll("button").on("click", /* Handle the original pointer, keyboard, filter, or transition interaction. */ function () {
    ncMetric = this.getAttribute("data-metric");
    ncDraw(true);
  });

  const play = d3.select("#nc-play");
  if (ncReduce()) play.property("hidden", true);
  play.on("click", /* Handle the original pointer, keyboard, filter, or transition interaction. */ () => {
    if (ncTimer) { ncStop(); return; }
    const restart = ncYi >= ncIndex.years.length - 1;
    play.text("Pause");
    ncTimer = setInterval(/* Compute or render this citizenship chart value using the original rules. */ () => {
      if (ncYi >= ncIndex.years.length - 1) { ncStop(); return; }
      ncUpdate(null, ncYi + 1, true);
    }, 2200);
    // Start the cadence before the first render so its synchronous work cannot extend the first year.
    if (restart) ncUpdate(null, 0, true);
  });
}

/* Stop year playback and restore the original Play years label. */ function ncStop() {
  if (ncTimer) clearInterval(ncTimer);
  ncTimer = null;
  d3.select("#nc-play").text("Play years");
}

/* Create the ranked bars, comparison columns, and sparkline layout. */ function ncBuildChart() {
  const W = 820, rowH = 34, m = { top: 54, right: 16, bottom: 12, left: 150 };
  const barMax = 310, valW = 100, deltaW = 118, sparkW = 110;
  const deltaX = m.left + barMax + valW, sparkX = deltaX + deltaW;
  const H = m.top + rowH * (NC_TOP_N + 1) + m.bottom;
  Object.assign(nc, { W, H, rowH, m, barMax, deltaX, sparkX, sparkW });
  nc.x = d3.scaleLinear().range([0, barMax]);

  const svg = d3.select("#nc-plot").append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "group").attr("id", "nc-svg");
  nc.svg = svg;
  nc.axisG = svg.append("g").attr("class", "nc-axis").attr("transform", `translate(${m.left}, ${m.top - 6})`);
  const head = /* Draw a citizenship chart column heading. */ (x, anchor, id, text) => svg.append("text").attr("class", "nc-colhead").attr("id", id)
    .attr("x", x).attr("y", 14).attr("text-anchor", anchor).text(text);
  head(m.left - 10, "end", "nc-h-country", "Country of citizenship");
  head(m.left, "start", "nc-h-bar", "");
  head(deltaX, "start", "nc-h-delta", "");
  head(sparkX, "start", "nc-h-spark", "Trend, all years");
  nc.rowsG = svg.append("g").attr("transform", `translate(0, ${m.top})`);
}

/* Describe a country’s count, share, period, and category breakdown accessibly. */ function ncRowText(d, metric, yearLabel) {
  const a = `${ncFmt(d.count)} arrests (${ncPct(d.share)} of arrests shown)`;
  const parts = d.parts && d.parts.length > 1 ? "; " + d.parts.map(/* Transform each record into the original chart value or mark. */ p => `${p.cat} ${ncFmt(p.count)}`).join(", ") : "";
  return `${d.name}: ${a} in ${yearLabel}${parts}`;
}

/* Wrap an overlong country label into two readable lines without abbreviating its recorded name. */
function ncWrapCountryLabels(labels) {
  labels.each(/* Measure and wrap only labels that exceed the original left-hand column. */ function (d) {
    const text = d3.select(this).text(d.name).attr('dy', '0.35em');
    if (this.getComputedTextLength() <= nc.m.left - 20) return;
    const words = d.name.split(/\s+/);
    const midpoint = Math.ceil(words.length / 2);
    const lines = [words.slice(0, midpoint).join(' '), words.slice(midpoint).join(' ')];
    text.text(null).attr('dy', null);
    for (let index = 0; index < lines.length; index++) {
      text.append('tspan').attr('x', nc.m.left - 10).attr('y', nc.rowH / 2 - 6 + index * 13).text(lines[index] + (index < lines.length - 1 ? ' ' : ''));
    }
  });
}

/* Update ranking, stacked marks, trends, comparisons, warnings, controls, and table. */ function ncDraw(animate) {
  document.querySelector("#nc-panel").dataset.chartStatus = "updating";
  const metric = ncMetric;
  const snap = ncSnapshot(ncIndex, ncState, ncYi, NC_TOP_N, ncSel);
  const yr = snap.yr, yLabel = ncYearLabel(yr);
  const dur = animate && !ncReduce() ? 650 : 0;
  const T = /* Apply the original transition only when animation is permitted. */ sel => (dur ? sel.transition().duration(dur) : sel);
  const display = snap.rows.concat(snap.other ? [snap.other] : []);
  const val = /* Select the original count or share value for the current measure. */ d => (metric === "share" ? d.share : d.count);
  const maxV = d3.max(snap.rows, val) || 1;
  nc.x.domain([0, maxV]).nice();

  // controls state
  d3.select("#nc-years").selectAll("button").attr("aria-pressed", /* Derive this SVG attribute from the original bound data. */ d => d === yr);
  d3.select("#nc-metric").selectAll("button").attr("aria-pressed", /* Derive this SVG attribute from the original bound data. */ function () { return this.getAttribute("data-metric") === metric; });
  const sel = document.getElementById("nc-state");
  if (sel) sel.value = ncState;
  d3.select("#nc-crim").selectAll("button").attr("aria-pressed", /* Derive this SVG attribute from the original bound data. */ cat => ncSel.includes(cat))
    .select(".nc-cat-n").text(/* Format the original bound value for its displayed label. */ cat => ncFmt(snap.catTotals.find(/* Find the matching category total. */ t => t.cat === cat).count));

  // axis
  const axisFmt = metric === "share" ? d3.format(".0%") : (/* Compute or render this citizenship chart value using the original rules. */ v => (v >= 1000 ? d3.format("~s")(v).replace("k", "K") : d3.format(",")(v)));
  const axis = d3.axisTop(nc.x).ticks(4).tickFormat(axisFmt).tickSize(-nc.rowH * NC_TOP_N);
  (dur ? nc.axisG.transition().duration(dur) : nc.axisG).call(axis);

  // headers
  d3.select("#nc-h-bar").text(metric === "share" ? `Share of arrests, ${yLabel}` : `Arrests, ${yLabel}`);
  const cmp = snap.cmp;
  const comparisonHeading = d3.select('#nc-h-delta').text(null);
  comparisonHeading.append('tspan').attr('x', nc.deltaX).text(cmp ? `Change vs ${cmp.year}${cmp.sameMonths ? ' ' : ''}` : 'Change vs prior year');
  if (cmp && cmp.sameMonths) comparisonHeading.append('tspan').attr('x', nc.deltaX).attr('dy', 13).text('(same months)');

  // rows
  const rows = nc.rowsG.selectAll("g.nc-row").data(display, /* Retain the original stable key for bound chart marks. */ d => d.name).join(
    /* Create, update, or remove the original data-bound chart marks. */ enter => {
      const g = enter.append("g").attr("class", "nc-row").attr("role", "img").style("opacity", 0)
        .attr("transform", /* Derive this SVG attribute from the original bound data. */ (d, i) => `translate(0, ${i * nc.rowH})`);
      g.append("title");
      g.append("text").attr("class", "nc-label").attr("x", nc.m.left - 10).attr("y", nc.rowH / 2).attr("dy", "0.35em").attr("text-anchor", "end");
      g.append("g").attr("class", "nc-bars");
      g.append("text").attr("class", "nc-val").attr("y", nc.rowH / 2).attr("dy", "0.35em");
      g.append("text").attr("class", "nc-delta").attr("x", nc.deltaX).attr("y", nc.rowH / 2).attr("dy", "0.35em");
      g.append("g").attr("class", "nc-spark").attr("transform", `translate(${nc.sparkX}, 0)`);
      return g;
    },
    /* Create, update, or remove the original data-bound chart marks. */ update => update,
    /* Create, update, or remove the original data-bound chart marks. */ exit => exit.transition().duration(dur).style("opacity", 0).remove()
  );
  rows.classed("nc-other", /* Mark the currently selected data item. */ d => !!d.isOther);
  T(rows).attr("transform", /* Derive this SVG attribute from the original bound data. */ (d, i) => `translate(0, ${i * nc.rowH})`).style("opacity", 1);
  rows.attr("aria-label", /* Derive this SVG attribute from the original bound data. */ d => ncRowText(d, metric, yLabel));
  rows.select("title").text(/* Format the original bound value for its displayed label. */ d => ncRowText(d, metric, yLabel));
  rows.select(".nc-label").text(/* Format the original bound value for its displayed label. */ d => d.name);
  ncWrapCountryLabels(rows.select('.nc-label'));
  rows.each(/* Render each bound row or category with its original values. */ function (d) {
    // one stacked segment per selected criminality category
    const total = d.isOther ? 0 : nc.x(val(d));
    let x0 = nc.m.left;
    const segs = d.isOther ? [] : d.parts.filter(/* Keep the records included by the chart’s existing selection rule. */ p => p.count > 0).map(/* Transform each record into the original chart value or mark. */ p => {
      const w = d.count ? total * p.count / d.count : 0;
      const seg = { cat: p.cat, ci: p.ci, x: x0, w, n: p.count };
      x0 += w;
      return seg;
    });
    const segSel = d3.select(this).select(".nc-bars").selectAll("rect").data(segs, /* Retain the original stable key for bound chart marks. */ s => s.cat)
      .join(/* Create, update, or remove the original data-bound chart marks. */ enter => {
        const r = enter.append("rect").attr("y", 6).attr("height", nc.rowH - 12).attr("x", /* Derive this SVG attribute from the original bound data. */ s => s.x).attr("width", 0);
        r.append("title");
        return r;
      });
    segSel.attr("class", /* Derive this SVG attribute from the original bound data. */ s => "nc-bar nc-c" + s.ci);
    segSel.select("title").text(/* Format the original bound value for its displayed label. */ s => `${s.cat}: ${ncFmt(s.n)} arrests`);
    T(segSel).attr("x", /* Derive this SVG attribute from the original bound data. */ s => s.x).attr("width", /* Derive this SVG attribute from the original bound data. */ s => s.w);
  });
  rows.select(".nc-val")
    .attr("x", /* Derive this SVG attribute from the original bound data. */ d => (d.isOther ? nc.m.left + 6 : nc.m.left + nc.x(val(d)) + 6))
    .text(/* Format the original bound value for its displayed label. */ d => (metric === "share" ? `${ncPct(d.share)} (${ncFmt(d.count)})` : `${ncFmt(d.count)} (${ncPct(d.share)})`));
  rows.select(".nc-delta")
    .attr("class", /* Derive this SVG attribute from the original bound data. */ d => "nc-delta " + ncDelta(d, metric, cmp).dir)
    .text(/* Format the original bound value for its displayed label. */ d => ncDelta(d, metric, cmp).text);

  rows.each(/* Render each bound row or category with its original values. */ function (d) {
    const g = d3.select(this).select(".nc-spark");
    g.selectAll("*").remove();
    if (d.isOther) return;
    const series = ncSeries(ncIndex, ncState, d.name, metric, ncSel);
    const x = d3.scaleLinear().domain([0, Math.max(1, ncIndex.years.length - 1)]).range([4, nc.sparkW - 4]);
    const y = d3.scaleLinear().domain([0, d3.max(series, /* Compute or render this citizenship chart value using the original rules. */ s => s.value) || 1]).range([nc.rowH - 9, 9]);
    g.append("path").attr("class", "nc-spark-line")
      .attr("d", d3.line().x(/* Compute the original horizontal mark coordinate. */ s => x(s.yi)).y(/* Compute the original vertical mark coordinate. */ s => y(s.value))(series));
    g.selectAll("circle").data(series).join("circle")
      .attr("class", /* Derive this SVG attribute from the original bound data. */ s => "nc-spark-dot" + (s.partial ? " partial" : "") + (s.yi === ncYi ? " current" : ""))
      .attr("cx", /* Derive this SVG attribute from the original bound data. */ s => x(s.yi)).attr("cy", /* Derive this SVG attribute from the original bound data. */ s => y(s.value)).attr("r", /* Derive this SVG attribute from the original bound data. */ s => (s.yi === ncYi ? 4 : 2.5));
  });

  // text
  const name = ncStateName(ncState);
  const filtered = snap.sel.length < ncIndex.cats.length;
  const setText = /* Update a chart readout without changing its value. */ (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setText("nc-title-year", yr.year);
  setText("nc-period", `${name} · ${yLabel}${filtered ? " · filtered" : ""}`);
  setText("nc-total", ncFmt(snap.total));
  d3.select("#nc-subtitle").text(snap.total === 0
    ? `${name}: no arrests recorded in ${yLabel}.`
    : `${name}: ${ncFmt(snap.total)} arrests in ${yLabel}${filtered ? ", " + snap.sel.join(" and ").toLowerCase() + " only" : ""}, shown by country of citizenship.`);
  const warn = document.getElementById("nc-warning");
  const notes = [];
  if (snap.total > 0 && snap.total < 500) notes.push(`Only ${ncFmt(snap.total)} arrests in this period, so small numbers can swing a lot.`);
  if (yr.partial) notes.push(`${yLabel} is a partial year, so its totals aren't comparable with full years${cmp ? "; the change column compares the same months of " + cmp.year : ""}. Hollow dots in the trend mark partial years.`);
  if (filtered) notes.push(`Showing only: ${snap.sel.join(", ")}. Totals, shares and changes cover just these arrests.`);
  if (!cmp) notes.push("There is no comparable earlier period in the data, so no change is shown.");
  warn.hidden = notes.length === 0;
  warn.textContent = notes.join(" ");
  nc.svg.attr("aria-label", `Ranked bars: top ${NC_TOP_N} countries of citizenship of people arrested by ICE in ${name}, ${yLabel}.`);
  ncRenderTable(snap, name, yLabel, cmp);
  if (dur) nc.svg.transition('showcase-ready').duration(dur).end()
    .then(/* Continue chart initialization or notify the preview after rendering settles. */ () => ncNotify('ready')).catch(/* Handle loading failure or an interrupted transition without leaving stale work. */ () => {});
  else ncNotify('ready');
}

/* Render the original exact-value table, including comparison periods and totals. */ function ncRenderTable(snap, name, yLabel, cmp) {
  const box = document.getElementById("nc-table");
  while (box.firstChild) box.removeChild(box.firstChild);
  const table = document.createElement("table");
  const cap = document.createElement("caption");
  cap.textContent = `Arrests by country of citizenship and criminal history, ${name}, ${yLabel}`;
  table.appendChild(cap);
  const thead = document.createElement("thead"), hr = document.createElement("tr");
  ["Country", "Arrests", "Share"].concat(snap.sel, [cmp ? `Arrests ${cmp.year}${cmp.sameMonths ? " (same months)" : ""}` : "Arrests, prior period"]).forEach(/* Apply the original per-item chart or table update. */ t => {
    const th = document.createElement("th"); th.scope = "col"; th.textContent = t; hr.appendChild(th);
  });
  thead.appendChild(hr); table.appendChild(thead);
  const tbody = document.createElement("tbody");
  const addRow = /* Append one exact-value row to the citizenship data table. */ cells => {
    const tr = document.createElement("tr");
    cells.forEach(/* Apply the original per-item chart or table update. */ t => { const td = document.createElement("td"); td.textContent = t; tr.appendChild(td); });
    tbody.appendChild(tr);
  };
  snap.rows.forEach(/* Apply the original per-item chart or table update. */ d => addRow([d.name, ncFmt(d.count), ncPct(d.share)]
    .concat(d.parts.map(/* Transform each record into the original chart value or mark. */ p => ncFmt(p.count)), [d.prevCount === undefined ? "n/a" : ncFmt(d.prevCount)])));
  if (snap.other) addRow([snap.other.name, ncFmt(snap.other.count), ncPct(snap.other.share)]
    .concat(snap.sel.map(/* Transform each record into the original chart value or mark. */ () => "–"), [snap.other.prevCount === undefined ? "n/a" : ncFmt(snap.other.prevCount)]));
  addRow(["All countries", ncFmt(snap.total), "100%"]
    .concat(snap.sel.map(/* Transform each record into the original chart value or mark. */ c => ncFmt(snap.catTotals.find(/* Find the matching category total. */ t => t.cat === c).count)), [cmp ? ncFmt(cmp.total) : "n/a"]));
  table.appendChild(tbody);
  box.appendChild(table);
}

// state and/or year-index may be null to keep the current value
/* Apply independent state/year selection while preserving the active filters and measure. */ function ncUpdate(state, yi, animate) {
  if (state !== null && state !== undefined) ncState = ncNormalizeState(state);
  if (yi !== null && yi !== undefined) ncYi = Math.max(0, Math.min(ncIndex.years.length - 1, yi));
  if (ncState !== "ALL" && !ncIndex.byState.has(ncState)) {
    const o = document.createElement("option"); o.value = ncState; o.textContent = ncState;
    const sel = document.getElementById("nc-state"); if (sel) sel.appendChild(o);
  }
  ncDraw(animate);
}

/* Retain the original external state/year update hook and stop playback on navigation. */ function updateNationalityChart(state, year) {
  if (!ncReady) { ncState = ncNormalizeState(state); return; }
  let yi = null;
  if (year !== undefined && year !== null) {
    const found = ncIndex.years.findIndex(/* Find the requested year without changing its order. */ y => y.year === +year);
    if (found >= 0) yi = found;
  }
  ncStop();
  ncUpdate(state, yi, true);
}

if (typeof d3 !== "undefined" && typeof document !== "undefined") {
  window.updateNationalityChart = updateNationalityChart;
  document.addEventListener("stateSelected", /* Handle this chart interaction without changing the other newspaper chapters. */ e => updateNationalityChart(e.detail));
  ncStart();
}
})();
