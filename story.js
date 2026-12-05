const stateControls = [...document.querySelectorAll("[data-shared-state]")];
let selectedState = null;
let arrestRows;

for (const control of stateControls) {
    // Faith's chart stores postal codes; the other charts use full state names.
    const code = control.id === "lc-state";
    const national = code || control.id === "nc-state" ? "ALL" : "";
    control.replaceChildren(new Option("United States", national));
    for (const name of arrestSankeyStates) {
        control.add(new Option(name, code ? normalizeState(name) : name));
    }
    control.disabled = false;
    control.addEventListener("change", () => {
        const name = control.selectedIndex > 0 ? control.selectedOptions[0].text : null;
        if (name === selectedState) return;
        selectedState = name;
        for (const peer of stateControls) peer.selectedIndex = control.selectedIndex;
        document.dispatchEvent(new CustomEvent("stateSelected", {detail: name}));
        updateArrestCalendar(name).catch(console.error);
        if (arrestRows) updateArrestSankey(arrestRows, name, "2026-04");
    });
}

d3.csv("data/brian-data/arrest-episodes-2026-04.csv").then(rows => {
    arrestRows = rows;
    updateArrestSankey(rows, selectedState, "2026-04");
}).catch(error => {
    const chart = document.querySelector("#arrest-sankey");
    chart.hidden = false;
    chart.querySelector(".chart-scroll").hidden = true;
    chart.querySelector(".detail").textContent = "Could not load the April 2026 arrest records.";
    console.error(error);
});
