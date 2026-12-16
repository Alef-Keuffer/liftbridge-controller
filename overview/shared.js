"use strict";

const byId = id => document.getElementById(id);
byId("scene").innerHTML = `
      <!-- Implements: J1, J2, C4. Elevation with one road entry on the left. -->
      <svg viewBox="0 0 760 340" role="img" aria-label="Lift bridge elevation" aria-describedby="indications">
        <defs>
          <linearGradient id="horizon" x2="0" y2="1">
            <stop stop-color="var(--sky)"/><stop offset="1" stop-color="#fff1cd"/>
          </linearGradient>
          <linearGradient id="canal" x2="0" y2="1">
            <stop stop-color="#347f80"/><stop offset="1" stop-color="#144559"/>
          </linearGradient>
          <pattern id="grid" width="38" height="38" patternUnits="userSpaceOnUse">
            <path d="M38 0H0V38" stroke="#326266" stroke-opacity=".2" fill="none"/>
          </pattern>
          <pattern id="quay" width="104" height="70" patternUnits="userSpaceOnUse">
            <path d="M0 70V39L25 22V39L50 22V39H64V12H73V39H97V70" fill="#466f74"/>
            <path d="M7 47h38m10 0h36" stroke="#f8dfa7" stroke-width="5" stroke-dasharray="5 4"/>
          </pattern>
          <pattern id="bracing" width="36" height="42" patternUnits="userSpaceOnUse">
            <path d="M0 0L36 42M0 42L36 0" stroke="currentColor" stroke-width="3"/>
          </pattern>
          <pattern id="truss" width="50" height="32" patternUnits="userSpaceOnUse">
            <path d="M0 0L25 31L50 0" stroke="#923b22" stroke-width="5" fill="none"/>
          </pattern>
          <pattern id="waves" width="119" height="30" patternUnits="userSpaceOnUse">
            <path d="M2 5h40m18 13h55m-98 5h11" stroke="#c3e7df" stroke-width="2" opacity=".55"/>
          </pattern>
          <g id="tower" fill="currentColor">
            <rect x="-7" y="215" width="54" height="71" rx="3"/>
            <rect x="2" y="42" width="36" height="181" fill="url(#bracing)" stroke="currentColor" stroke-width="6"/>
            <path d="M-6 39h52v10H-6zM-6 111h52v6H-6zM-6 177h52v6H-6z"/>
            <rect x="-4" y="24" width="48" height="18" rx="3"/>
            <path d="M3 29h10m4 0h8m4 0h8" stroke="#93c9c4" stroke-width="5"/>
            <path d="M-17 215H57V232H-17ZM-12 273H52V289H-12Z"/>
            <path d="M0 235V268M9 235V268M18 235V268M27 235V268M36 235V268" stroke="#55737a" stroke-width="4"/>
            <path d="M-12 222H51M-8 280H48" stroke="#91aaa8" stroke-dasharray="3 7" stroke-width="3"/>
            <circle cx="20" cy="21" r="13"/><circle cx="20" cy="21" r="7" fill="#809ca1"/>
          </g>
          <g id="boat">
            <path d="M-43 -17H46L33 0H-30Z" fill="#183949"/>
            <path d="M-25 -17v-15h35v-12h14v27" fill="#fff3cd" stroke="#193947" stroke-width="2"/>
            <path d="M-19 -25h7m4 0h7m4 0h5m5 -12h5" stroke="#264955" stroke-width="6"/>
            <path d="M-40 -14H42" stroke="#e46532" stroke-width="4"/>
          </g>
        </defs>
        <path fill="url(#horizon)" d="M0 0H760V268H0Z"/>
        <path fill="url(#grid)" d="M0 0H760V268H0Z"/>
        <circle cx="594" cy="92" r="55" fill="#f3ae54"/>
        <path d="M0 87L110 145L193 114L330 175L460 128L560 143L760 73V270H0" fill="#83a6a4" opacity=".45"/>
        <path d="M0 160L115 134L310 218L490 172L650 143L760 171V270H0" fill="#487b7e" opacity=".5"/>
        <path d="M0 140H760V210H0Z" fill="url(#quay)" opacity=".55"/>
        <path d="M0 268H760V340H0" fill="url(#canal)"/>
        <path d="M555 276h77m-66 7h57m-75 7h52m-31 9h43m-24 8h19" stroke="#f3ae54" stroke-width="3" opacity=".8"/>
        <path d="M0 270H760V340H0" fill="url(#waves)"/>
        <g fill="currentColor">
          <path d="M0 215H220V235H0M540 215H760V235H540M80 230H102V273H80M658 230H680V273H658"/>
          <path d="M0 195H178M582 195H760M10 195v20m30 0v-20m30 0v20m30 0v-20m30 0v20m482 0v-20m30 0v20m30 0v-20m30 0v20m30 0v-20" stroke="currentColor" stroke-width="3"/>
          <use href="#tower" x="170"/><use href="#tower" x="550"/>
        </g>
        <path d="M190 21L222 43V215M570 21L538 43V215" fill="none" stroke="currentColor" stroke-width="3"/>
        <g id="span">
          <path d="M210 216H550V247H210Z" fill="url(#truss)" stroke="#d95824" stroke-width="6"/>
          <path d="M212 242H548" stroke="#ffb057" stroke-width="3" stroke-dasharray="3 9"/>
          <path d="M210 215H550" stroke="#fa8542" stroke-width="8"/>
        </g>
        <g id="car" visibility="hidden">
          <path d="M344 209v-15l11 -2 9 -14h25l12 14 14 4v13Z" fill="#ffbd45" stroke="#183440" stroke-width="3"/>
          <path d="M362 191l6 -9h18l8 9Z" fill="#224557"/>
          <circle cx="359" cy="208" r="7"/><circle cx="400" cy="208" r="7"/>
        </g>
        <path d="M151 215V145M602 282V237" stroke="#122d3a" stroke-width="7"/>
        <g id="barrier"><path d="M151 172V111" id="arm" stroke="#fff" stroke-width="8"/>
        <path d="M151 172V111" id="stripes" stroke="#c53924" stroke-width="8" stroke-dasharray="10 10"/></g>
        <g stroke="#122d3a" stroke-width="7">
          <circle id="road" cx="151" cy="181" r="13"/>
          <circle id="signal" cx="602" cy="248" r="13"/>
        </g>
        <use href="#boat" id="approach" x="678" y="305" visibility="hidden"/>
        <use href="#boat" id="channel" x="380" y="287" visibility="hidden"/>
      </svg>
`;

// Implements: D8, J1, J2, S1. Intermediate poses mean motion, never a measured height.
function draw(state, animate) {
  const { span, barriers, roadLight, boatSignal, car, approach, channel } = state;
  const height = { down: 0, rising: 79, lowering: 61, raised: 140 };
  const angle = { up: 0, "moving-down": 40, "moving-up": 50, down: 90 };
  byId("span").classList.toggle("moving", animate && (span === "rising" || span === "lowering"));
  byId("span").setAttribute("transform", "translate(0 -" + height[span] + ")");
  byId("barrier").classList.toggle("moving", animate && barriers.startsWith("moving"));
  byId("barrier").setAttribute("transform", "rotate(" + angle[barriers] + " 151 172)");
  byId("road").setAttribute("fill", "var(--" + roadLight + ")");
  byId("signal").setAttribute("fill", "var(--" + boatSignal + ")");
  const indications = ["Road " + roadLight, "Barrier " + barriers.replace("-", " "),
    "Span " + span, "Boat signal " + boatSignal];
  for (const [id, occupancy, description] of [
    ["car", car, "Car on span"], ["approach", approach, "Boat at approach"],
    ["channel", channel, "Boat in channel"],
  ]) {
    const visible = occupancy === "occupied";
    byId(id).setAttribute("visibility", visible ? "visible" : "hidden");
    if (visible) indications.push(description);
  }
  byId("indications").textContent = indications.join(" · ");
}

const theme = byId("theme");
function setTheme(value) {
  document.documentElement.dataset.theme = value;
  theme.textContent = value === "dark" ? "Light mode" : "Dark mode";
}
const system = matchMedia("(prefers-color-scheme: dark)");
const preferred = () => system.matches ? "dark" : "light";
setTheme(localStorage.getItem("overview-theme") || preferred());
system.onchange = () => {
  if (!localStorage.getItem("overview-theme")) setTheme(preferred());
};
theme.onclick = () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  localStorage.setItem("overview-theme", document.documentElement.dataset.theme);
};
