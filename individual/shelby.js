const NC_DATA_URL = "../data/shelby-data/nationality_by_year_state.csv"; // from build_nationality_data.py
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
Object.keys(NC_STATES).forEach(c => { NC_NAME_TO_CODE[NC_STATES[c].toLowerCase()] = c; });

// Accepts "TX", "texas", "Texas", null, "all", or a map feature. Returns a full state name or "ALL".
function ncNormalizeState(input) {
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

function ncStateName(s) { return s === "ALL" ? "All states" : s; }
function ncSum(arr, from, to) { let t = 0; for (let i = from; i <= to; i++) t += arr[i]; return t; }

// rows: [{year, month, state, citizenship, count}] -> monthly arrays per state and country
function ncBuildIndex(rows, dropLast) {
  let minKey = Infinity, maxKey = -Infinity;
  const ok = r => r && Number.isFinite(r.year) && Number.isFinite(r.month) && Number.isFinite(r.count);
  for (const r of rows) {
    if (!ok(r)) continue;
    const k = r.year * 12 + r.month - 1;
    if (k < minKey) minKey = k;
    if (k > maxKey) maxKey = k;
  }
  if (!Number.isFinite(minKey)) return null;
  if (dropLast && maxKey > minKey) maxKey -= 1;
  const n = maxKey - minKey + 1;
  const byState = new Map();
  const ensure = code => {
    if (!byState.has(code)) byState.set(code, { total: new Float64Array(n), countries: new Map() });
    return byState.get(code);
  };
  const add = (st, country, i, c) => {
    st.total[i] += c;
    if (!st.countries.has(country)) st.countries.set(country, new Float64Array(n));
    st.countries.get(country)[i] += c;
  };
  for (const r of rows) {
    if (!ok(r)) continue;
    const k = r.year * 12 + r.month - 1;
    if (k < minKey || k > maxKey) continue;
    const i = k - minKey;
    add(ensure(r.state), r.citizenship, i, r.count);
    add(ensure("ALL"), r.citizenship, i, r.count);
  }
  const years = [];
  for (let y = Math.floor(minKey / 12); y <= Math.floor(maxKey / 12); y++) {
    const a = Math.max(y * 12, minKey), b = Math.min(y * 12 + 11, maxKey);
    years.push({ year: y, from: a - minKey, to: b - minKey,
      firstMonth: a - y * 12 + 1, lastMonth: b - y * 12 + 1, partial: (b - a + 1) < 12 });
  }
  return { byState, minKey, maxKey, n, years };
}

function ncYearLabel(yr) {
  if (!yr.partial) return String(yr.year);
  const a = NC_MONTHS[yr.firstMonth - 1], b = NC_MONTHS[yr.lastMonth - 1];
  return `${yr.year} (${a === b ? a : a + "–" + b})`;
}

// Rows for one state and year, with the comparison period (same months of the year before).
function ncSnapshot(index, state, yi, topN) {
  const yr = index.years[yi];
  const st = index.byState.get(state);
  const snap = { state, yr, total: 0, rows: [], other: null, cmp: null };
  if (!st) return snap;
  snap.total = ncSum(st.total, yr.from, yr.to);
  if (yi > 0 && index.years[yi - 1].year === yr.year - 1) {
    const from = (yr.year - 1) * 12 + yr.firstMonth - 1 - index.minKey;
    const to = (yr.year - 1) * 12 + yr.lastMonth - 1 - index.minKey;
    if (from >= 0) snap.cmp = { year: yr.year - 1, from, to, total: ncSum(st.total, from, to), sameMonths: yr.partial };
  }
  const cmp = snap.cmp;
  const list = [];
  for (const [name, arr] of st.countries) {
    if (name === NC_OTHER) continue;
    const c = ncSum(arr, yr.from, yr.to);
    if (c > 0) list.push({ name, count: c });
  }
  list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const top = list.slice(0, topN);
  let topPrev = 0, topSum = 0;
  for (const r of top) {
    r.share = snap.total ? r.count / snap.total : 0;
    topSum += r.count;
    if (cmp) {
      r.prevCount = ncSum(st.countries.get(r.name), cmp.from, cmp.to);
      r.prevShare = cmp.total ? r.prevCount / cmp.total : 0;
      topPrev += r.prevCount;
    }
  }
  snap.rows = top;
  if (snap.total > 0 && snap.total - topSum > 0) {
    const o = { name: NC_OTHER, count: snap.total - topSum, share: (snap.total - topSum) / snap.total, isOther: true };
    if (cmp) { o.prevCount = cmp.total - topPrev; o.prevShare = cmp.total ? o.prevCount / cmp.total : 0; }
    snap.other = o;
  }
  return snap;
}

// One value per year for the sparkline (count or share of that year's arrests)
function ncSeries(index, state, name, metric) {
  const st = index.byState.get(state);
  const arr = st && st.countries.get(name);
  return index.years.map((yr, yi) => {
    const c = arr ? ncSum(arr, yr.from, yr.to) : 0;
    const t = st ? ncSum(st.total, yr.from, yr.to) : 0;
    return { yi, partial: yr.partial, value: metric === "share" ? (t ? c / t : 0) : c };
  });
}

function ncDelta(d, metric, cmp) {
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
  module.exports = { ncNormalizeState, ncBuildIndex, ncSnapshot, ncSeries, ncDelta, ncYearLabel, NC_OTHER };
}

/* ---------- drawing (needs D3 and a browser) ---------- */
let ncIndex = null, ncState = "ALL", ncYi = 0, ncMetric = "count", ncReady = false, ncTimer = null;
const nc = {};
const ncFmt = n => Math.round(n).toLocaleString("en-US");
const ncPct = v => (v * 100 < 10 ? (v * 100).toFixed(1) : Math.round(v * 100)) + "%";
const ncReduce = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

function ncStart() {
  d3.csv(NC_DATA_URL, d => ({ year: +d.year, month: +d.month, state: d.state, citizenship: d.citizenship, count: +d.count }))
    .then(rows => {
      ncIndex = ncBuildIndex(rows, NC_DROP_PARTIAL_LAST_MONTH);
      if (!ncIndex) throw new Error("no usable rows in " + NC_DATA_URL);
      ncYi = ncIndex.years.length - 1;
      ncBuildControls();
      ncBuildChart();
      ncReady = true;
      ncDraw(false);
    })
    .catch(err => {
      console.error(err);
      d3.select("#nc-subtitle").text("Couldn't load the data. Check that " + NC_DATA_URL + " exists and that the page is opened with Live Server.");
    });
}

function ncBuildControls() {
  const states = Array.from(ncIndex.byState.keys()).filter(s => s !== "ALL").sort((a, b) => a.localeCompare(b));
  const options = [["ALL", "All states"]].concat(states.map(s => [s, s]));
  d3.select("#nc-state").selectAll("option").data(options).join("option").attr("value", d => d[0]).text(d => d[1]);
  d3.select("#nc-state").on("change", function () { ncStop(); ncUpdate(this.value, null, true); });

  d3.select("#nc-years").selectAll("button").data(ncIndex.years).join("button")
    .attr("type", "button").attr("class", "nc-btn").text(ncYearLabel)
    .on("click", (event, yr) => { ncStop(); ncUpdate(null, ncIndex.years.indexOf(yr), true); });

  d3.select("#nc-metric").selectAll("button").on("click", function () {
    ncMetric = this.getAttribute("data-metric");
    ncDraw(true);
  });

  const play = d3.select("#nc-play");
  if (ncReduce()) play.property("hidden", true);
  play.on("click", () => {
    if (ncTimer) { ncStop(); return; }
    if (ncYi >= ncIndex.years.length - 1) ncUpdate(null, 0, true);
    play.text("Pause");
    ncTimer = setInterval(() => {
      if (ncYi >= ncIndex.years.length - 1) { ncStop(); return; }
      ncUpdate(null, ncYi + 1, true);
    }, 2200);
  });
}

function ncStop() {
  if (ncTimer) clearInterval(ncTimer);
  ncTimer = null;
  d3.select("#nc-play").text("Play years");
}

function ncBuildChart() {
  const W = 820, rowH = 34, m = { top: 54, right: 16, bottom: 12, left: 150 };
  const barMax = 310, valW = 100, deltaW = 118, sparkW = 110;
  const deltaX = m.left + barMax + valW, sparkX = deltaX + deltaW;
  const H = m.top + rowH * (NC_TOP_N + 1) + m.bottom;
  Object.assign(nc, { W, H, rowH, m, barMax, deltaX, sparkX, sparkW });
  nc.x = d3.scaleLinear().range([0, barMax]);

  const svg = d3.select("#nc-plot").append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "group").attr("id", "nc-svg");
  nc.svg = svg;
  nc.axisG = svg.append("g").attr("class", "nc-axis").attr("transform", `translate(${m.left}, ${m.top - 6})`);
  const head = (x, anchor, id, text) => svg.append("text").attr("class", "nc-colhead").attr("id", id)
    .attr("x", x).attr("y", 14).attr("text-anchor", anchor).text(text);
  head(m.left - 10, "end", "nc-h-country", "Country of citizenship");
  head(m.left, "start", "nc-h-bar", "");
  head(deltaX, "start", "nc-h-delta", "");
  head(sparkX, "start", "nc-h-spark", "Trend, all years");
  nc.rowsG = svg.append("g").attr("transform", `translate(0, ${m.top})`);
}

function ncRowText(d, metric, yearLabel) {
  const a = `${ncFmt(d.count)} arrests (${ncPct(d.share)} of all arrests)`;
  return `${d.name}: ${a} in ${yearLabel}`;
}

function ncDraw(animate) {
  const metric = ncMetric;
  const snap = ncSnapshot(ncIndex, ncState, ncYi, NC_TOP_N);
  const yr = snap.yr, yLabel = ncYearLabel(yr);
  const dur = animate && !ncReduce() ? 650 : 0;
  const T = sel => (dur ? sel.transition().duration(dur) : sel);
  const display = snap.rows.concat(snap.other ? [snap.other] : []);
  const val = d => (metric === "share" ? d.share : d.count);
  const maxV = d3.max(snap.rows, val) || 1;
  nc.x.domain([0, maxV]).nice();

  // controls state
  d3.select("#nc-years").selectAll("button").attr("aria-pressed", d => d === yr);
  d3.select("#nc-metric").selectAll("button").attr("aria-pressed", function () { return this.getAttribute("data-metric") === metric; });
  const sel = document.getElementById("nc-state");
  if (sel) sel.value = ncState;

  // axis
  const axisFmt = metric === "share" ? d3.format(".0%") : (v => (v >= 1000 ? d3.format("~s")(v).replace("k", "K") : d3.format(",")(v)));
  const axis = d3.axisTop(nc.x).ticks(4).tickFormat(axisFmt).tickSize(-nc.rowH * NC_TOP_N);
  (dur ? nc.axisG.transition().duration(dur) : nc.axisG).call(axis);

  // headers
  d3.select("#nc-h-bar").text(metric === "share" ? `Share of arrests, ${yLabel}` : `Arrests, ${yLabel}`);
  const cmp = snap.cmp;
  d3.select("#nc-h-delta").text(cmp ? `Change vs ${cmp.year}${cmp.sameMonths ? " (same months)" : ""}` : "Change vs prior year");

  // rows
  const rows = nc.rowsG.selectAll("g.nc-row").data(display, d => d.name).join(
    enter => {
      const g = enter.append("g").attr("class", "nc-row").attr("role", "img").style("opacity", 0)
        .attr("transform", (d, i) => `translate(0, ${i * nc.rowH})`);
      g.append("title");
      g.append("text").attr("class", "nc-label").attr("x", nc.m.left - 10).attr("y", nc.rowH / 2).attr("dy", "0.35em").attr("text-anchor", "end");
      g.append("rect").attr("class", "nc-bar").attr("x", nc.m.left).attr("y", 6).attr("height", nc.rowH - 12).attr("width", 0);
      g.append("text").attr("class", "nc-val").attr("y", nc.rowH / 2).attr("dy", "0.35em");
      g.append("text").attr("class", "nc-delta").attr("x", nc.deltaX).attr("y", nc.rowH / 2).attr("dy", "0.35em");
      g.append("g").attr("class", "nc-spark").attr("transform", `translate(${nc.sparkX}, 0)`);
      return g;
    },
    update => update,
    exit => exit.transition().duration(dur).style("opacity", 0).remove()
  );
  rows.classed("nc-other", d => !!d.isOther);
  T(rows).attr("transform", (d, i) => `translate(0, ${i * nc.rowH})`).style("opacity", 1);
  rows.attr("aria-label", d => ncRowText(d, metric, yLabel));
  rows.select("title").text(d => ncRowText(d, metric, yLabel));
  rows.select(".nc-label").text(d => d.name);
  T(rows.select(".nc-bar")).attr("width", d => (d.isOther ? 0 : nc.x(val(d))));
  rows.select(".nc-val")
    .attr("x", d => (d.isOther ? nc.m.left + 6 : nc.m.left + nc.x(val(d)) + 6))
    .text(d => (metric === "share" ? `${ncPct(d.share)} (${ncFmt(d.count)})` : `${ncFmt(d.count)} (${ncPct(d.share)})`));
  rows.select(".nc-delta")
    .attr("class", d => "nc-delta " + ncDelta(d, metric, cmp).dir)
    .text(d => ncDelta(d, metric, cmp).text);

  rows.each(function (d) {
    const g = d3.select(this).select(".nc-spark");
    g.selectAll("*").remove();
    if (d.isOther) return;
    const series = ncSeries(ncIndex, ncState, d.name, metric);
    const x = d3.scaleLinear().domain([0, Math.max(1, ncIndex.years.length - 1)]).range([4, nc.sparkW - 4]);
    const y = d3.scaleLinear().domain([0, d3.max(series, s => s.value) || 1]).range([nc.rowH - 9, 9]);
    g.append("path").attr("class", "nc-spark-line")
      .attr("d", d3.line().x(s => x(s.yi)).y(s => y(s.value))(series));
    g.selectAll("circle").data(series).join("circle")
      .attr("class", s => "nc-spark-dot" + (s.partial ? " partial" : "") + (s.yi === ncYi ? " current" : ""))
      .attr("cx", s => x(s.yi)).attr("cy", s => y(s.value)).attr("r", s => (s.yi === ncYi ? 4 : 2.5));
  });

  // text
  const name = ncStateName(ncState);
  const setText = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setText("nc-title-year", yr.year);
  setText("nc-period", `${name} · ${yLabel}`);
  setText("nc-total", ncFmt(snap.total));
  d3.select("#nc-subtitle").text(snap.total === 0
    ? `${name}: no arrests recorded in ${yLabel}.`
    : `${name}: ${ncFmt(snap.total)} arrests in ${yLabel}, shown by country of citizenship.`);
  const warn = document.getElementById("nc-warning");
  const notes = [];
  if (snap.total > 0 && snap.total < 500) notes.push(`Only ${ncFmt(snap.total)} arrests in this period, so small numbers can swing a lot.`);
  if (yr.partial) notes.push(`${yLabel} is a partial year, so its totals aren't comparable with full years${cmp ? "; the change column compares the same months of " + cmp.year : ""}. Hollow dots in the trend mark partial years.`);
  if (!cmp) notes.push("There is no comparable earlier period in the data, so no change is shown.");
  warn.hidden = notes.length === 0;
  warn.textContent = notes.join(" ");
  nc.svg.attr("aria-label", `Ranked bars: top ${NC_TOP_N} countries of citizenship of people arrested by ICE in ${name}, ${yLabel}.`);
  ncRenderTable(snap, name, yLabel, cmp);
}

function ncRenderTable(snap, name, yLabel, cmp) {
  const box = document.getElementById("nc-table");
  while (box.firstChild) box.removeChild(box.firstChild);
  const table = document.createElement("table");
  const cap = document.createElement("caption");
  cap.textContent = `Arrests by country of citizenship, ${name}, ${yLabel}`;
  table.appendChild(cap);
  const thead = document.createElement("thead"), hr = document.createElement("tr");
  ["Country", "Arrests", "Share", cmp ? `Arrests ${cmp.year}${cmp.sameMonths ? " (same months)" : ""}` : "Arrests, prior period"].forEach(t => {
    const th = document.createElement("th"); th.scope = "col"; th.textContent = t; hr.appendChild(th);
  });
  thead.appendChild(hr); table.appendChild(thead);
  const tbody = document.createElement("tbody");
  snap.rows.concat(snap.other ? [snap.other] : []).forEach(d => {
    const tr = document.createElement("tr");
    [d.name, ncFmt(d.count), ncPct(d.share), d.prevCount === undefined ? "n/a" : ncFmt(d.prevCount)].forEach(t => {
      const td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  const tr = document.createElement("tr");
  ["All countries", ncFmt(snap.total), "100%", cmp ? ncFmt(cmp.total) : "n/a"].forEach(t => {
    const td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
  });
  tbody.appendChild(tr);
  table.appendChild(tbody);
  box.appendChild(table);
}

// state and/or year-index may be null to keep the current value
function ncUpdate(state, yi, animate) {
  if (state !== null && state !== undefined) ncState = ncNormalizeState(state);
  if (yi !== null && yi !== undefined) ncYi = Math.max(0, Math.min(ncIndex.years.length - 1, yi));
  if (ncState !== "ALL" && !ncIndex.byState.has(ncState)) {
    const o = document.createElement("option"); o.value = ncState; o.textContent = ncState;
    const sel = document.getElementById("nc-state"); if (sel) sel.appendChild(o);
  }
  ncDraw(animate);
}

function updateNationalityChart(state, year) {
  if (!ncReady) { ncState = ncNormalizeState(state); return; }
  let yi = null;
  if (year !== undefined && year !== null) {
    const found = ncIndex.years.findIndex(y => y.year === +year);
    if (found >= 0) yi = found;
  }
  ncStop();
  ncUpdate(state, yi, yi === null ? true : true);
}

if (typeof d3 !== "undefined" && typeof document !== "undefined") {
  window.updateNationalityChart = updateNationalityChart;
  document.addEventListener("stateSelected", e => updateNationalityChart(e.detail));
  ncStart();
}