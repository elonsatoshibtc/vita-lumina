/* Vita Lumina — rebuild i pavarur
   Të dhënat vijnë drejtpërdrejt nga ClinicalTrials.gov API v2 (falas, pa çelës):
   - Kërkimi:  GET https://clinicaltrials.gov/api/v2/studies?query.cond=...&filter.advanced=...&pageSize=50&format=json
   - Detajet:  GET https://clinicaltrials.gov/api/v2/studies/{NCT}
   API-ja v2 NUK kthen totalCount dhe NUK pranon parametrin "agg" — statistikat
   llogariten nga rezultatet e ngarkuara (shih renderStats). */

"use strict";

const API_BASE = "https://clinicaltrials.gov/api/v2/studies";
const PAGE_SIZE = 50;

/* ---------- Etiketat shqip ---------- */
const STATUS_LABELS = {
  RECRUITING: "Në rekrutim",
  NOT_YET_RECRUITING: "Ende pa rekrutim",
  ACTIVE_NOT_RECRUITING: "Aktive, pa rekrutim",
  ENROLLING_BY_INVITATION: "Regjistrim me ftesë",
  COMPLETED: "Përfunduar",
  SUSPENDED: "Pezulluar",
  TERMINATED: "Përfunduar para kohe",
  WITHDRAWN: "Tërhequr",
  UNKNOWN: "E panjohur",
  AVAILABLE: "E disponueshme",
  NO_LONGER_AVAILABLE: "Nuk disponohet",
};

const PHASE_LABELS = {
  NA: "N/A",
  EARLY_PHASE1: "Faza e hershme 1",
  PHASE1: "Faza 1",
  PHASE1_PHASE2: "Faza 1–2",
  PHASE2: "Faza 2",
  PHASE2_PHASE3: "Faza 2–3",
  PHASE3: "Faza 3",
  PHASE4: "Faza 4",
  NOT_APPLICABLE: "Nuk aplikohet",
};

/* Kategoritë e zakonshme: etiketa shqip -> termi i kërkimit në anglisht
   (API-ja kërkon terma në anglisht). */
const CATEGORIES = [
  ["Kanceri", "cancer"],
  ["Diabeti", "diabetes"],
  ["Alzheimer", "Alzheimer disease"],
  ["Zemra", "heart disease"],
  ["Astma", "asthma"],
  ["Depresioni", "depression"],
  ["Parkinson", "Parkinson disease"],
  ["Artriti", "arthritis"],
  ["Obeziteti", "obesity"],
  ["Hipertensioni", "hypertension"],
];

/* ---------- Gjendja ---------- */
const state = {
  studies: [],        // të gjitha provat e ngarkuara për kërkimin aktual
  nextPageToken: null,
  currentParams: null, // URLSearchParams bazë (pa pageToken) për "Ngarko më shumë"
  loading: false,
  activeChip: null,
};

/* ---------- Ndihmëse ---------- */
const $ = (id) => document.getElementById(id);

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function get(obj, path, fallback = undefined) {
  return path.split(".").reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj) ?? fallback;
}

function statusLabel(code) { return STATUS_LABELS[code] || code || "—"; }
function phaseLabels(phases) {
  if (!phases || !phases.length) return "—";
  return phases.map((p) => PHASE_LABELS[p] || p).join(", ");
}

/* ---------- Intro kinematografike ---------- */
(function initIntro() {
  const intro = $("intro");
  const video = $("introVideo");
  const skip = $("skipIntro");
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    intro.classList.add("done");
    video.pause();
    setTimeout(() => intro.remove(), 1300);
  }

  video.addEventListener("ended", finish);
  video.addEventListener("error", finish);
  skip.addEventListener("click", finish);

  // Autoplay i heshtur lejohet nga shfletuesit; nëse refuzohet, kalo direkt.
  const playPromise = video.play();
  if (playPromise) playPromise.catch(() => finish());
  // Siguri: nëse videoja ngec, kalo pas 12 sekondash.
  setTimeout(finish, 12000);
})();

/* ---------- Kategoritë ---------- */
(function initCategories() {
  const box = $("categories");
  CATEGORIES.forEach(([label, term]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = label;
    btn.addEventListener("click", () => {
      document.querySelectorAll("#categories .chip").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      state.activeChip = term;
      $("q").value = term;
      runSearch();
    });
    box.appendChild(btn);
  });
})();

/* ---------- Kërkimi ---------- */
$("searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  document.querySelectorAll("#categories .chip").forEach((c) => c.classList.remove("active"));
  state.activeChip = null;
  runSearch();
});

["fStatus", "fPhase", "fCountry", "fResults"].forEach((id) => {
  $(id).addEventListener("change", () => {
    if (state.currentParams) runSearch(); // rifresko vetëm nëse ka kërkim aktiv
  });
});

function buildParams() {
  const params = new URLSearchParams();
  const term = $("q").value.trim();
  if (term) params.set("query.cond", term);

  const areas = [];
  const status = $("fStatus").value;
  const phase = $("fPhase").value;
  const country = $("fCountry").value.trim();
  if (status) areas.push(`AREA[OverallStatus]${status}`);
  if (phase) areas.push(`AREA[Phase]${phase}`);
  if (country) areas.push(`AREA[LocationCountry]${country}`);
  if (areas.length) params.set("filter.advanced", areas.join(" AND "));

  params.set("pageSize", String(PAGE_SIZE));
  params.set("format", "json");
  return params;
}

async function runSearch() {
  const params = buildParams();
  const hasQuery = params.has("query.cond") || params.has("filter.advanced");
  if (!hasQuery) {
    setStatus(`<p class="hint">Shkruaj një sëmundje ose zgjidh një kategori — ose përdor filtrat — për të kërkuar prova klinike.</p>`);
    return;
  }
  state.currentParams = params;
  state.studies = [];
  state.nextPageToken = null;
  $("results").innerHTML = "";
  $("loadMoreRow").hidden = true;
  $("stats").hidden = true;
  showSkeletons();
  setStatus(`<p class="count">Duke kërkuar prova klinike…</p>`);
  await fetchPage(params, false);
}

async function fetchPage(params, append) {
  if (state.loading) return;
  state.loading = true;
  const btn = document.querySelector("#searchForm button[type=submit]");
  if (btn) btn.disabled = true;
  try {
    const url = API_BASE + "?" + params.toString();
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const page = Array.isArray(data.studies) ? data.studies : [];
    state.nextPageToken = data.nextPageToken || null;
    state.studies = append ? state.studies.concat(page) : page;
    renderAll(page.length === 0 && state.studies.length === 0);
  } catch (err) {
    console.error("ClinicalTrials.gov error:", err);
    if (!append) {
      $("results").innerHTML = "";
      $("stats").hidden = true;
      setStatus(`<p class="error">Nuk u lidh dot me ClinicalTrials.gov. Kontrollo lidhjen me internetin dhe provo përsëri.</p>
        <button class="btn-secondary retry" type="button" onclick="document.getElementById('searchForm').requestSubmit()">Provo përsëri</button>`);
    }
  } finally {
    state.loading = false;
    if (btn) btn.disabled = false;
    document.querySelectorAll(".skeleton").forEach((el) => el.remove());
  }
}

$("loadMore").addEventListener("click", () => {
  if (!state.nextPageToken || !state.currentParams) return;
  const params = new URLSearchParams(state.currentParams);
  params.set("pageToken", state.nextPageToken);
  fetchPage(params, true);
});

/* ---------- Paraqitja e rezultateve ---------- */
function setStatus(html) { $("statusLine").innerHTML = html; }

function showSkeletons() {
  const box = $("results");
  for (let i = 0; i < 6; i++) {
    const d = document.createElement("div");
    d.className = "skeleton";
    box.appendChild(d);
  }
}

function onlyWithResults(list) {
  return $("fResults").checked
    ? list.filter((s) => get(s, "resultsSection") !== undefined)
    : list;
}

function renderAll(empty) {
  const visible = onlyWithResults(state.studies);
  const box = $("results");
  box.innerHTML = "";

  if (empty || visible.length === 0) {
    setStatus(`<p class="hint">Nuk u gjet asnjë provë për këto kritere. Provo të ndryshosh kriteret e kërkimit.</p>`);
    $("stats").hidden = true;
    $("loadMoreRow").hidden = true;
    return;
  }

  setStatus(`<p class="count">${visible.length} provë klinike të ngarkuara${state.nextPageToken ? " — ka edhe më shumë" : ""}</p>`);
  visible.forEach((study) => box.appendChild(cardFor(study)));
  $("loadMoreRow").hidden = !state.nextPageToken;
  renderStats(visible);
}

function cardFor(study) {
  const p = study.protocolSection || {};
  const id = get(p, "identificationModule", {});
  const status = get(p, "statusModule.overallStatus", "");
  const phases = get(p, "designModule.phases", []);
  const conditions = get(p, "conditionsModule.conditions", []);
  const sponsor = get(p, "sponsorCollaboratorsModule.leadSponsor.name", "—");
  const locations = get(p, "contactsLocationsModule.locations", []);
  const nctId = id.nctId || "";
  const title = id.briefTitle || id.officialTitle || "Provë klinike";

  const locText = locations.length
    ? locations.slice(0, 2).map((l) => [l.city, l.country].filter(Boolean).join(", ")).join(" · ")
      + (locations.length > 2 ? ` · +${locations.length - 2} të tjera` : "")
    : "Vendndodhja nuk është listuar";

  const card = document.createElement("article");
  card.className = "card";
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.innerHTML = `
    <div class="card-badges">
      <span class="badge badge-${esc(status)}">${esc(statusLabel(status))}</span>
      ${phases.length ? `<span class="badge badge-phase">${esc(phaseLabels(phases))}</span>` : ""}
    </div>
    <h3>${esc(title)}</h3>
    <span class="card-nct">${esc(nctId)}</span>
    <p class="card-meta"><b>Gjendja:</b> ${esc(conditions.slice(0, 3).join(", ") || "—")}</p>
    <p class="card-meta"><b>Sponsori:</b> ${esc(sponsor)}</p>
    <p class="card-loc">📍 ${esc(locText)}</p>`;
  const open = () => openDetail(nctId);
  card.addEventListener("click", open);
  card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  return card;
}

/* ---------- Statistikat (nga rezultatet e ngarkuara) ---------- */
function renderStats(list) {
  const byStatus = {};
  const byPhase = {};
  list.forEach((s) => {
    const st = get(s, "protocolSection.statusModule.overallStatus", "UNKNOWN");
    byStatus[st] = (byStatus[st] || 0) + 1;
    (get(s, "protocolSection.designModule.phases", []) || []).forEach((ph) => {
      byPhase[ph] = (byPhase[ph] || 0) + 1;
    });
  });

  $("statTotal").textContent = String(list.length);
  $("statStatus").innerHTML = Object.entries(byStatus)
    .sort((a, b) => b[1] - a[1])
    .map(([code, n]) => `<span class="stat-chip">${esc(statusLabel(code))} · <b>${n}</b></span>`)
    .join("") || "<span class='stat-chip'>—</span>";
  $("statPhase").innerHTML = Object.entries(byPhase)
    .sort((a, b) => b[1] - a[1])
    .map(([code, n]) => `<span class="stat-chip">${esc(PHASE_LABELS[code] || code)} · <b>${n}</b></span>`)
    .join("") || "<span class='stat-chip'>—</span>";
  $("stats").hidden = false;
}

/* ---------- Detajet e provës ---------- */
async function openDetail(nctId) {
  const modal = $("modal");
  const body = $("modalBody");
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  body.innerHTML = `<p class="count">Duke ngarkuar detajet e provës ${esc(nctId)}…</p>`;
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(nctId)}`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const study = await res.json();
    body.innerHTML = detailHtml(study);
  } catch (err) {
    console.error("Detail error:", err);
    body.innerHTML = `<h2 id="modalTitle">Nuk u ngarkuan dot detajet</h2>
      <p>Detajet për ${esc(nctId)} nuk u ngarkuan dot. Provo përsëri ose shikoje provën direkt në ClinicalTrials.gov.</p>
      <div class="modal-actions"><a href="https://clinicaltrials.gov/study/${esc(nctId)}" target="_blank" rel="noopener">Shiko në ClinicalTrials.gov ↗</a></div>`;
  }
}

function detailHtml(study) {
  const p = study.protocolSection || {};
  const id = get(p, "identificationModule", {});
  const status = get(p, "statusModule.overallStatus", "");
  const phases = get(p, "designModule.phases", []);
  const design = get(p, "designModule", {});
  const sponsor = get(p, "sponsorCollaboratorsModule.leadSponsor.name", "—");
  const collaborators = (get(p, "sponsorCollaboratorsModule.collaborators", []) || []).map((c) => c.name);
  const conditions = get(p, "conditionsModule.conditions", []);
  const keywords = get(p, "conditionsModule.keywords", []);
  const summary = get(p, "descriptionModule.briefSummary", "");
  const detailed = get(p, "descriptionModule.detailedDescription", "");
  const enrollment = get(p, "designModule.enrollmentInfo.count", "");
  const locations = get(p, "contactsLocationsModule.locations", []);
  const contacts = get(p, "contactsLocationsModule.centralContacts", []);
  const officials = get(p, "contactsLocationsModule.overallOfficials", []);
  const eligibility = get(p, "eligibilityModule", {});
  const interventions = (get(p, "armsInterventionsModule.interventions", []) || []);
  const nctId = id.nctId || "";
  const title = id.briefTitle || id.officialTitle || "Provë klinike";

  const start = get(p, "statusModule.startDateStruct.date", "—");
  const primaryEnd = get(p, "statusModule.primaryCompletionDateStruct.date", "—");
  const end = get(p, "statusModule.completionDateStruct.date", "—");

  const criteria = (eligibility.eligibilityCriteria || "").trim();
  let criteriaHtml = "";
  if (criteria) {
    const incMatch = criteria.match(/Inclusion Criteria:([\s\S]*?)(?:Exclusion Criteria:|$)/i);
    const excMatch = criteria.match(/Exclusion Criteria:([\s\S]*)/i);
    const inc = incMatch ? incMatch[1].trim() : "";
    const exc = excMatch ? excMatch[1].trim() : "";
    if (inc || exc) {
      criteriaHtml = (inc ? `<h3>Kriteret e përfshirjes</h3><p>${esc(inc)}</p>` : "")
        + (exc ? `<h3>Kriteret e përjashtimit</h3><p>${esc(exc)}</p>` : "");
    } else {
      criteriaHtml = `<h3>Kriteret e përshtatshmërisë</h3><p>${esc(criteria)}</p>`;
    }
  }

  const locList = locations.length
    ? `<ul>${locations.slice(0, 20).map((l) => `<li>${esc([l.facility, l.city, l.country].filter(Boolean).join(", "))}</li>`).join("")}</ul>`
      + (locations.length > 20 ? `<p>Dhe ${locations.length - 20} vendndodhje të tjera.</p>` : "")
    : "<p>Vendndodhjet nuk janë listuar.</p>";

  const contactList = contacts.length || officials.length
    ? `<ul>${contacts.map((c) => `<li>${esc(c.name || "Kontakt")} — ${esc(c.phone || "")}${c.phone && c.email ? " · " : ""}${esc(c.email || "")}</li>`).join("")}
        ${officials.map((o) => `<li>${esc(o.name || "")} (${esc(o.role || "zyrtar")})</li>`).join("")}</ul>`
    : "<p>Nuk ka kontakt të listuar.</p>";

  return `
    <div class="card-badges">
      <span class="badge badge-${esc(status)}">${esc(statusLabel(status))}</span>
      ${phases.length ? `<span class="badge badge-phase">${esc(phaseLabels(phases))}</span>` : ""}
    </div>
    <h2 id="modalTitle">${esc(title)}</h2>
    <span class="modal-nct">${esc(nctId)}</span>

    ${summary ? `<h3>Përmbledhje</h3><p>${esc(summary)}</p>` : ""}
    ${detailed ? `<h3>Përshkrimi i plotë</h3><p>${esc(detailed)}</p>` : ""}

    <h3>Detaje</h3>
    <dl>
      <dt>Lloji i studimit</dt><dd>${esc(design.studyType || "—")}</dd>
      <dt>Faza</dt><dd>${esc(phaseLabels(phases))}</dd>
      <dt>Gjendja</dt><dd>${esc(statusLabel(status))}</dd>
      <dt>Sponsori</dt><dd>${esc(sponsor)}</dd>
      ${collaborators.length ? `<dt>Bashkëpunëtorë</dt><dd>${esc(collaborators.join(", "))}</dd>` : ""}
      <dt>Gjendjet</dt><dd>${esc(conditions.join(", ") || "—")}</dd>
      ${keywords.length ? `<dt>Fjalë kyçe</dt><dd>${esc(keywords.join(", "))}</dd>` : ""}
      <dt>Data e fillimit</dt><dd>${esc(start)}</dd>
      <dt>Përfundimi primar</dt><dd>${esc(primaryEnd)}</dd>
      <dt>Data e përfundimit</dt><dd>${esc(end)}</dd>
      <dt>Pjesëmarrës</dt><dd>${enrollment ? esc(enrollment) + " persona" : "—"}</dd>
      ${eligibility.minimumAge && eligibility.minimumAge !== "N/A" ? `<dt>Mosha minimale</dt><dd>${esc(eligibility.minimumAge)}</dd>` : ""}
      ${eligibility.maximumAge && eligibility.maximumAge !== "N/A" ? `<dt>Mosha maksimale</dt><dd>${esc(eligibility.maximumAge)}</dd>` : ""}
      ${eligibility.sex ? `<dt>Gjinia</dt><dd>${esc(eligibility.sex)}</dd>` : ""}
      ${eligibility.healthyVolunteers !== undefined ? `<dt>Vullnetarë të shëndetshëm</dt><dd>${eligibility.healthyVolunteers === true || eligibility.healthyVolunteers === "true" ? "Po" : "Jo"}</dd>` : ""}
    </dl>

    ${interventions.length ? `<h3>Ndërhyrjet</h3><ul>${interventions.map((i) => `<li><b>${esc(i.type || "")}:</b> ${esc(i.name || "")}</li>`).join("")}</ul>` : ""}

    ${criteriaHtml}

    <h3>Vendndodhjet (${locations.length})</h3>
    ${locList}

    <h3>Kontaktet</h3>
    ${contactList}

    <div class="modal-actions">
      <a href="https://clinicaltrials.gov/study/${esc(nctId)}" target="_blank" rel="noopener">Shiko në ClinicalTrials.gov ↗</a>
      <a class="ghost" href="#" id="modalCloseLink">Mbyll</a>
    </div>`;
}

function closeModal() {
  $("modal").hidden = true;
  document.body.style.overflow = "";
}
$("modalClose").addEventListener("click", closeModal);
$("modalBackdrop").addEventListener("click", closeModal);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("modal").hidden) closeModal(); });
$("modalBody").addEventListener("click", (e) => {
  if (e.target && e.target.id === "modalCloseLink") { e.preventDefault(); closeModal(); }
});

/* ---------- Kreu ---------- */
$("brandHome").addEventListener("click", (e) => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: "smooth" });
  $("q").focus();
});
