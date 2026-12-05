(/* Derive the chart value or handle the local interaction at this call site. */ () => {
    const paletteStyles = getComputedStyle(document.documentElement);
    /* Resolve a shared showcase color without changing the episode data or category mapping. */
    function chartColor(name) { return paletteStyles.getPropertyValue('--chart-' + name).trim(); }
    const states = "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming".split("|");
    window.arrestSankeyStates = Object.freeze(states);
    const stateKeys = new Set(states.map(/* Transform each input into the value used by this chart. */ state => state.toUpperCase()));
    let playbackTimer = null;
    const stages = ["Arrest", "Detention match", "First facility", "Stay outcome"];


    /* Format the recorded first-facility name, retaining fallback codes when needed. */ function facilityName(row) {
        return row.detention_facility_first.toLowerCase().replace(/\b\w/g, /* Derive the chart value or handle the local interaction at this call site. */ letter => letter.toUpperCase())
            || row.detention_facility_code_first || "Facility not recorded";
    }

    /* Describe an episode’s recorded outcome, including unmatched or ongoing stays. */ function outcomeLabel(row) {
        if (row.has_detention_stay !== "true") return "No matched stay";
        if (row.stay_release_reason_simple === "Not released as of 2026-08-05") return "Not released as of August 2026";
        return row.stay_release_reason_simple || "Outcome not recorded";
    }

    /* Aggregate arrest episodes into staged Sankey nodes and weighted links. */ function buildGraph(rows) {
        const nodes = new Map();
        const links = new Map();
        const episodes = [];

        const facilities = new Map();
        for (const row of rows) {
            if (row.has_detention_stay !== "true") continue;
            const name = facilityName(row);
            const key = row.detention_facility_code_first || name;
            if (!facilities.has(key)) facilities.set(key, {key, name, count: 0});
            facilities.get(key).count++;
        }
        const ranked = Array.from(facilities.values()).sort(/* Order records deterministically for the visualization. */ (a, b) =>
            b.count - a.count || d3.ascending(a.key, b.key));
        const grouped = ranked.length > 7 ? ranked.slice(6) : [];
        const groupedKeys = new Set(grouped.map(/* Transform each input into the value used by this chart. */ f => f.key));

        /* Create a unique node for a stage and category. */ function addNode(stage, key, label) {
            const id = stage + ":" + key;
            if (!nodes.has(id)) nodes.set(id, {id, stage, label});
            return id;
        }

        /* Accumulate one episode on a source-to-target flow. */ function countLink(source, target, episode) {
            const key = JSON.stringify([source, target]);
            if (!links.has(key)) links.set(key, {source, target, value: 0, episodes: []});
            const link = links.get(key);
            link.value += 1;
            link.episodes.push(episode);
            episode.links.push(link);
        }

        for (const row of rows) {
            const episode = {row, links: [], offsets: new Map()};
            episodes.push(episode);
            const arrest = addNode(0, "arrest", "Arrested");
            const matched = row.has_detention_stay === "true";
            const match = addNode(1, matched ? "matched" : "unmatched",
                matched ? "Matched stay" : "No matched stay");
            countLink(arrest, match, episode);
            if (!matched) continue;

            const code = row.detention_facility_code_first;
            const name = facilityName(row);
            const facility = groupedKeys.has(code || name)
                ? addNode(2, "other-facilities", "Other facilities")
                : addNode(2, code || name, name);
            const reason = outcomeLabel(row);
            const outcome = addNode(3, reason, reason);
            countLink(match, facility, episode);
            countLink(facility, outcome, episode);
        }
        return {nodes: Array.from(nodes.values()), links: Array.from(links.values()), episodes};
    }

    // Call on every state or month change. Pass a full state name and YYYY-MM;
    // use null for the national map view.
    /* Filter arrest episodes by location and month, then redraw flows and paths. */ function updateArrestSankey(allRows, state, month) {
        const panel = d3.select("#arrest-sankey");
        const svg = panel.select("svg");
        const detail = panel.select(".detail").text("");
        const selectedState = (state || "").trim().toUpperCase();
        playbackTimer?.stop();
        playbackTimer = null;
        panel.classed("has-episodes", false).property("hidden", false);
        panel.select(".flow-control").property("hidden", true);
        svg.selectAll("*").remove();
        const location = selectedState ? state : "United States";

        const rows = allRows.filter(/* Keep only records matching this chart’s selection or visibility condition. */ row =>
            row.apprehension_date.slice(0, 7) === month &&
            (selectedState ? row.apprehension_state_filled_in.trim().toUpperCase() === selectedState
                : stateKeys.has(row.apprehension_state_filled_in.trim().toUpperCase()))
        );
        panel.select(".chart-scroll").property("hidden", !rows.length);
        svg.attr("aria-label", location + " · " + month + " · " + rows.length + " arrest episodes");
        if (!rows.length) {
            detail.text("No records in the loaded data for " + location + " · " + month + ".");
            return;
        }

        const graph = buildGraph(rows);
        const layout = d3.sankey()
            .nodeId(/* Derive the chart value or handle the local interaction at this call site. */ d => d.id)
            .nodeAlign(d3.sankeyLeft)
            .nodeSort(/* Derive the chart value or handle the local interaction at this call site. */ (a, b) => d3.descending(a.value, b.value) || d3.ascending(a.label, b.label))
            .nodeWidth(12)
            .nodePadding(23)
            .extent([[24, 62], [824, 332]]);
        layout(graph);

        // Preserve the four stage positions even when every episode ends at detention match.
        const stageX = d3.scalePoint().domain(stages).range([24, 812]);
        for (const node of graph.nodes) {
            node.x0 = stageX(stages[node.stage]);
            node.x1 = node.x0 + layout.nodeWidth();
        }

        /* Color Sankey stages with the shared rose palette and outcomes with their cross-chart colors. */ function nodeColor(node) {
            if (node.stage === 3 || node.id === "1:unmatched") return destinationColor(node.label);
            return chartColor(node.stage === 2 ? 'facility' : 'arrest');
        }
        /* Keep terminal flows consistent with outcome colors and intermediate flows in the rose family. */ function bandColor(link) {
            return link.target.stage === 3 ? nodeColor(link.target) : chartColor('flow');
        }
        /* Provide an accessible flow label with its exact episode count. */ function describe(link) {
            return link.source.label + " → " + link.target.label + " · " +
                link.value + (link.value === 1 ? " arrest episode" : " arrest episodes");
        }

        svg.selectAll(".stage").data(stages).join("text")
            .attr("class", "stage").attr("x", stageX).attr("y", 34).text(/* Provide the displayed data label or readout. */ d => d);

        svg.selectAll(".band").data(graph.links, /* Supply stable bound data for the chart marks. */ d => d.source.id + "|" + d.target.id)
            .join("path").attr("class", "band")
            .attr("d", d3.sankeyLinkHorizontal()).attr("fill", "none")
            .attr("stroke", bandColor).attr("stroke-width", /* Derive this mark’s attribute from its bound data. */ d => d.width)
            .attr("tabindex", 0).attr("role", "img").attr("aria-label", describe)
            .on("pointerenter focus click", /* Handle this chart interaction without affecting other chapters. */ (event, d) => detail.text(describe(d)))
            .on("pointerleave blur", /* Handle this chart interaction without affecting other chapters. */ () => detail.text(""));

        svg.selectAll(".node").data(graph.nodes, /* Supply stable bound data for the chart marks. */ d => d.id).join("rect")
            .attr("class", "node")
            .attr("x", /* Derive this mark’s attribute from its bound data. */ d => d.x0).attr("y", /* Derive this mark’s attribute from its bound data. */ d => d.y0)
            .attr("width", /* Derive this mark’s attribute from its bound data. */ d => d.x1 - d.x0).attr("height", /* Derive this mark’s attribute from its bound data. */ d => d.y1 - d.y0)
            .attr("fill", nodeColor);

        svg.selectAll(".node-label").data(graph.nodes, /* Supply stable bound data for the chart marks. */ d => d.id).join("text")
            .attr("class", "node-label").attr("x", /* Derive this mark’s attribute from its bound data. */ d => d.x1 + 8)
            .attr("y", /* Derive this mark’s attribute from its bound data. */ d => (d.y0 + d.y1) / 2).attr("dy", "0.35em")
            .text(/* Provide the displayed data label or readout. */ d => (d.stage === 2 && d.label.length > 25 ? d.label.slice(0, 24) + "…" : d.label) + " · " + d.value)
            .append("title").text(/* Provide the displayed data label or readout. */ d => d.label + " · " + d.value);

        drawEpisodeFlow(panel, svg, graph);
    }

    // Divide the actual laid-out band into one lane per episode. The same
    // vertical offset at both ends keeps that lane inside the Sankey curve.
    /* Assign each episode a lane inside its aggregate flow. */ function layOutLanes(graph) {
        for (const link of graph.links) {
            const stage = link.target.stage;
            link.episodes.sort(/* Order records deterministically for the visualization. */ (a, b) => {
                // Put episodes nearest their downstream branches before the split.
                for (let i = stage; i < a.links.length && i < b.links.length; i++) {
                    const difference = a.links[i].target.y0 - b.links[i].target.y0;
                    if (difference) return difference;
                }
                return d3.ascending(a.row.episode_id, b.row.episode_id);
            });
            const spacing = link.width / link.value;
            link.episodes.forEach(/* Apply this rendering or indexing step to each entry. */ (episode, i) => {
                episode.offsets.set(link, (i + 0.5) * spacing - link.width / 2);
            });
        }
    }

    /* Trace one episode through its laid-out Sankey links. */ function episodePath(episode) {
        const path = d3.path();
        episode.links.forEach(/* Apply this rendering or indexing step to each entry. */ (link, i) => {
            const offset = episode.offsets.get(link);
            const startY = link.y0 + offset;
            const endY = link.y1 + offset;
            const fromX = link.source.x1;
            const toX = link.target.x0;
            const middleX = (fromX + toX) / 2;
            if (i === 0) path.moveTo((link.source.x0 + fromX) / 2, startY);
            // This short segment crosses the node to its outgoing lane.
            path.lineTo(fromX, startY);
            path.bezierCurveTo(middleX, startY, middleX, endY, toX, endY);
            {
                path.lineTo((toX + link.target.x1) / 2, endY);
            }
        });
        return path.toString();
    }

    /* Map recorded outcomes to the same named colors used by detention areas and legend swatches. */ function destinationColor(label) {
        if (label.startsWith("Not released as of")) return chartColor('not-released');
        const token = { 'Deported': 'deported', 'Released': 'released', 'Transferred': 'transferred',
            'No matched stay': 'unmatched', 'Outcome not recorded': 'unrecorded' }[label] || 'unrecorded';
        return chartColor(token);
    }

    /* Connect individual episode paths, animation, selection, and progress controls. */ function drawEpisodeFlow(panel, svg, graph) {
        layOutLanes(graph);
        const detail = panel.select(".detail");
        const control = panel.select(".flow-control").property("hidden", false);
        const slider = control.select("input");
        control.selectAll("button").remove();
        const pauseButton = control.append("button").attr("type", "button");
        let manuallyPaused = false;
        const total = graph.episodes.length;
        const traceHalo = svg.insert("path", ".node-label").attr("class", "episode-route-halo");
        const trace = svg.insert("path", ".node-label").attr("class", "episode-route");
        const layer = svg.insert("g", ".node-label");
        /* Describe an episode’s actual date, location, facility, and outcome. */ function describeEpisode(episode) {
            const row = episode.row;
            const steps = [row.apprehension_date + " · Arrested in " + row.apprehension_state_filled_in];
            if (row.has_detention_stay === "true") steps.push("Matched stay", facilityName(row));
            steps.push(outcomeLabel(row));
            return steps.join(" → ");
        }

        let pinned = null;
        let pinnedAge = 0;
        let held = null;
        let heldAge = 0;
        let chartHovered = svg.node().matches(":hover");
        svg.on("pointerenter.flow", /* Handle this chart interaction without affecting other chapters. */ event => { chartHovered = event.pointerType !== "touch"; })
            .on("pointerleave.flow", /* Handle this chart interaction without affecting other chapters. */ () => { chartHovered = false; });

        /* Release the held episode back into its animation schedule. */ function releaseDot() {
            if (!held) return;
            held.start = (elapsedMs - heldAge + cycleMs) % cycleMs;
            held = null;
        }
        /* Show an episode’s traced path and descriptive readout. */ function highlight(episode) {
            const route = episode ? episodePath(episode) : null;
            traceHalo.attr('d', route).classed('traced', !!episode);
            trace.attr("d", route).classed("traced", !!episode);
            layer.selectAll("circle").classed("selected", /* Derive the chart value or handle the local interaction at this call site. */ e => e === episode);
            detail.text(episode ? describeEpisode(episode) : "");
        }
        /* Toggle persistent selection of an episode. */ function pin(episode) {
            if (pinned === episode) {
                pinned.start = (elapsedMs - pinnedAge + cycleMs) % cycleMs;
                pinned = null;
            } else {
                pinned = episode;
                pinnedAge = episode === held ? heldAge : (elapsedMs - episode.start + cycleMs) % cycleMs;
            }
            // Keep the selected mark available after its normal animation lifetime.
            showProgress(elapsedMs / cycleMs);
            layer.selectAll("circle").attr("aria-pressed", /* Derive this mark’s attribute from its bound data. */ e => e === pinned);
            highlight(pinned);
        }
        /* Create accessible episode marks and attach pointer and keyboard handlers. */ function enterDots(enter) {
            return enter.append("circle").attr("class", "episode-dot")
                .attr("r", total < 60 ? 5 : 3)
                .attr("fill", /* Derive this mark’s attribute from its bound data. */ e => destinationColor(outcomeLabel(e.row)))
                .attr("tabindex", 0).attr("role", "button").attr("aria-label", describeEpisode)
                .attr("aria-pressed", /* Derive this mark’s attribute from its bound data. */ e => e === pinned)
                .on("pointerenter", /* Handle this chart interaction without affecting other chapters. */ (event, e) => {
                    if (event.pointerType !== "touch") {
                        releaseDot();
                        held = e;
                        heldAge = (elapsedMs - e.start + cycleMs) % cycleMs;
                        d3.select(event.currentTarget).raise();
                    }
                    highlight(pinned || e);
                })
                .on("pointerleave", /* Handle this chart interaction without affecting other chapters. */ (event, e) => {
                    if (held === e) releaseDot();
                    highlight(pinned);
                })
                .on("focus", /* Handle this chart interaction without affecting other chapters. */ (event, e) => highlight(pinned || e))
                .on("blur", /* Handle this chart interaction without affecting other chapters. */ () => highlight(pinned))
                .on("click", /* Handle this chart interaction without affecting other chapters. */ (event, e) => pin(e))
                .on("keydown", /* Handle this chart interaction without affecting other chapters. */ (event, e) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        pin(e);
                    } else if (event.key === "Escape" && pinned) pin(pinned);
                });
        }
        svg.selectAll(".band")
            .on("pointerenter focus click", /* Handle this chart interaction without affecting other chapters. */ function () {
                if (!pinned) detail.text(this.getAttribute("aria-label"));
            })
            .on("pointerleave blur", /* Handle this chart interaction without affecting other chapters. */ () => highlight(pinned));

        panel.classed("has-episodes", true);
        const stageMs = 1400;
        const maxLifetime = d3.max(graph.episodes, /* Derive the chart value or handle the local interaction at this call site. */ e => e.links.length) * stageMs;
        const cycleMs = Math.max(maxLifetime + 100, total * 14);
        const interval = cycleMs / total;
        const random = d3.randomLcg(0.413);
        const schedule = d3.shuffler(random)(graph.episodes.slice());
        schedule.forEach(/* Apply this rendering or indexing step to each entry. */ (episode, i) => {
            episode.start = (i + 0.1 + 0.8 * random()) * interval;
        });

        /* Place active episode marks at the selected progress through the flow. */ function showProgress(value) {
            slider.property("value", Math.round(value * 1000))
                .attr("aria-valuetext", Math.round(value * 100) + "% along arrest paths");
            const now = (value * cycleMs) % cycleMs;
            const active = schedule.filter(/* Keep only records matching this chart’s selection or visibility condition. */ episode => {
                const age = (now - episode.start + cycleMs) % cycleMs;
                return episode !== held && episode !== pinned && age < episode.links.length * stageMs;
            });
            if (held && held !== pinned) active.push(held);
            if (pinned) active.push(pinned);
            layer.selectAll("circle").data(active, /* Supply stable bound data for the chart marks. */ e => e.row.episode_id).join(enterDots)
                .each(/* Derive the chart value or handle the local interaction at this call site. */ function (e) {
                    const age = e === pinned ? pinnedAge : e === held ? heldAge : (now - e.start + cycleMs) % cycleMs;
                    const stage = Math.floor(age / stageMs);
                    const link = e.links[stage];
                    const previous = e.links[stage - 1];
                    const node = previous ? previous.target : link.source;
                    const checkpointY = previous ? previous.y1 + e.offsets.get(previous) : link.y0 + e.offsets.get(link);
                    let x = (node.x0 + node.x1) / 2;
                    let y = checkpointY;
                    const t = (age % stageMs) / stageMs;
                    const y0 = link.y0 + e.offsets.get(link);
                    const y1 = link.y1 + e.offsets.get(link);
                    if (t < 0.08) {
                        x += (node.x1 - x) * t / 0.08;
                        y += (y0 - y) * t / 0.08;
                    } else if (t < 0.96) {
                        const u = (t - 0.08) / 0.88;
                        const v = 1 - u;
                        x = node.x1 + (link.target.x0 - node.x1) * (1.5 * v * u + u ** 3);
                        y = y0 + (y1 - y0) * u * u * (3 - 2 * u);
                    } else {
                        x = link.target.x0 + (link.target.x1 - link.target.x0) * 0.5 * (t - 0.96) / 0.04;
                        y = y1;
                    }
                    this.setAttribute("cx", x);
                    this.setAttribute("cy", y);
                    this.setAttribute("opacity", e === pinned ? 1 : Math.min(1, age / 80, (e.links.length * stageMs - age) / 80));
                });
        }
        let elapsedMs = 0;

        /* Stop episode playback. */ function pause() {
            pauseButton.text("Play animation").attr("aria-pressed", "true");
            playbackTimer?.stop();
            playbackTimer = null;
        }

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        /* Advance visible episode marks while respecting the chapter’s visibility. */ function play() {
            pauseButton.text("Pause animation").attr("aria-pressed", "false");
            let previousElapsed = 0;
            playbackTimer = d3.timer(/* Derive the chart value or handle the local interaction at this call site. */ elapsed => {
                const bounds = panel.node().getBoundingClientRect();
                if (document.hidden || bounds.bottom < 0 || bounds.top > innerHeight) {
                    previousElapsed = elapsed;
                    return;
                }
                // Slow to one-sixth of normal speed while the pointer is inside the chart.
                const rate = chartHovered ? 0.1 : 0.6;
                elapsedMs = (elapsedMs + (elapsed - previousElapsed) * rate) % cycleMs;
                previousElapsed = elapsed;
                showProgress(Math.min(1, elapsedMs / cycleMs));
            });
        }

        /* Move episode playback to the requested fraction. */ function seek(value) {
            releaseDot();
            elapsedMs = value * cycleMs;
            showProgress(value);
        }

        slider.on("input", /* Handle this chart interaction without affecting other chapters. */ event => {
            pause();
            seek(Number(event.currentTarget.value) / 1000);
        }).on("change", /* Handle this chart interaction without affecting other chapters. */ () => {
            if (!reducedMotion.matches && !manuallyPaused && !playbackTimer) play();
        });
        pauseButton.on("click", /* Handle this chart interaction without affecting other chapters. */ () => {
            manuallyPaused = playbackTimer !== null;
            if (manuallyPaused) pause();
            else play();
        });
        // Stop autoplay immediately if the reader enables reduced motion.
        reducedMotion.addEventListener("change", /* Derive the chart value or handle the local interaction at this call site. */ () => {
            if (reducedMotion.matches) { manuallyPaused = true; pause(); }
        }, { once: true });
        pauseButton.text(reducedMotion.matches ? "Play animation" : "Pause animation");
        manuallyPaused = reducedMotion.matches;
        showProgress(0);
        if (!reducedMotion.matches) play();
    }

    window.updateArrestSankey = updateArrestSankey;
})();
