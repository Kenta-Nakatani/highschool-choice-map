const comparisonPoints = {
  funabashi: {
    label: "船橋市",
    shortLabel: "船橋",
    municipalityCode: "12204",
    prefectureCode: "12",
    prefectureName: "千葉県",
    description: "船橋市役所を中心に、都市部での学校選択肢を確認します。",
    lat: 35.6947,
    lng: 139.9826,
    color: "#0aa35a",
  },
  teshio: {
    label: "天塩町",
    shortLabel: "天塩",
    municipalityCode: "01487",
    prefectureCode: "01",
    prefectureName: "北海道",
    description: "天塩町役場を中心に、広域分散地域での学校選択肢を確認します。",
    lat: 44.8886,
    lng: 141.7457,
    color: "#d98245",
  },
  tsukuba: {
    label: "つくば市",
    shortLabel: "つくば",
    municipalityCode: "08220",
    prefectureCode: "08",
    prefectureName: "茨城県",
    description: "つくば市役所付近を中心に、研究学園都市周辺の学校選択肢を確認します。",
    lat: 36.0835,
    lng: 140.0764,
    color: "#457b9d",
  },
  kashiwa: {
    label: "柏市",
    shortLabel: "柏",
    municipalityCode: "12217",
    prefectureCode: "12",
    prefectureName: "千葉県",
    description: "柏市役所付近を中心に、千葉県北西部での学校選択肢を確認します。",
    lat: 35.8676,
    lng: 139.9758,
    color: "#8a5fbf",
  },
  myoko: {
    label: "妙高市",
    shortLabel: "妙高",
    municipalityCode: "15217",
    prefectureCode: "15",
    prefectureName: "新潟県",
    description: "妙高市役所を中心に、中山間地域での学校選択肢を確認します。",
    lat: 37.025313645197635,
    lng: 138.25339260974044,
    color: "#c45f7f",
  },
};

const chartRanks = Array.from({ length: 20 }, (_, index) => index + 1);
const fixedZoom = 9;
const schoolTypes = {
  highschool: {
    label: "高校",
    totalLabel: "全国高校数",
    globalName: "ALL_HIGHSCHOOL_GEOJSON",
    fetchPath: "../all_highschool.geojson",
    errorName: "all_highschool.geojson",
  },
  elementary: {
    label: "小学校",
    totalLabel: "千葉県小学校数",
    globalName: "ELEMENTARY_SCHOOL_GEOJSON",
    fetchPath: "./syogakko.geojson",
    errorName: "syogakko.geojson",
  },
};
const absenteeMetrics = {
  elementaryJuniorHighRate: {
    label: "小中学生数比",
    field: "elementaryJuniorHighRate",
    unit: "%",
  },
};

const state = {
  pointKey: "funabashi",
  schoolType: "highschool",
  choiceCount: 10,
  showOutside: true,
  showAbsenteeLayer: true,
  absenteeMetric: "elementaryJuniorHighRate",
  schools: [],
  schoolsByType: {},
  schoolPrefectureCodesByType: {},
  prefectures: null,
  markerLayer: L.layerGroup(),
  prefectureLayer: null,
  radiusCircle: null,
  centerMarker: null,
};

const map = L.map("map", {
  zoomControl: true,
  preferCanvas: true,
}).setView([comparisonPoints.funabashi.lat, comparisonPoints.funabashi.lng], fixedZoom);

map.createPane("prefecturePane");
map.getPane("prefecturePane").style.zIndex = 330;
map.getPane("prefecturePane").style.pointerEvents = "auto";
map.createPane("schoolPane");
map.getPane("schoolPane").style.zIndex = 520;

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

state.markerLayer.addTo(map);

function activePoint() {
  return comparisonPoints[state.pointKey];
}

function comparisonEntries() {
  return Object.entries(comparisonPoints);
}

function absenteeRecords() {
  return window.FUTOKO_PREFECTURE_DATA || [];
}

function absenteeRecordByCode(code) {
  return absenteeRecords().find((record) => record.code === String(code).padStart(2, "0"));
}

function absenteeValue(record) {
  if (!record) return null;
  return record[absenteeMetrics[state.absenteeMetric].field];
}

function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString("ja-JP") : "-";
}

function formatPercent(value) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(2)}%` : "-";
}

function activeSchoolType() {
  return schoolTypes[state.schoolType];
}

function activeSchoolPrefectureCodes() {
  return state.schoolPrefectureCodesByType[state.schoolType] || new Set();
}

function isPointCovered(pointKey) {
  if (state.schoolType === "highschool") return true;
  const point = comparisonPoints[pointKey];
  return activeSchoolPrefectureCodes().has(point.prefectureCode);
}

function coverageText() {
  if (state.schoolType === "highschool") return "";
  const codes = Array.from(activeSchoolPrefectureCodes()).sort();
  if (codes.length === 1 && codes[0] === "12") {
    return "現在の小学校データは千葉県のみです。船橋市・柏市は比較できますが、天塩町・つくば市・妙高市は小学校データ範囲外です。";
  }
  return "現在の小学校データに含まれる都道府県内の地点のみ比較できます。";
}

function schoolName(properties) {
  return properties.P29_005 || properties.name || properties["学校名"] || "名称不明";
}

function schoolAddress(properties) {
  return properties.P29_006 || properties.address || properties["住所"] || "";
}

function normalizeFeature(feature) {
  if (!feature.geometry || feature.geometry.type !== "Point") return null;
  const [lng, lat] = feature.geometry.coordinates || [];
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  const properties = feature.properties || {};
  const municipalityCode = String(properties.P29_001 || "");
  return {
    id: `${municipalityCode}-${schoolName(properties)}-${lat}-${lng}`,
    name: schoolName(properties),
    address: schoolAddress(properties),
    municipalityCode,
    prefectureCode: municipalityCode.slice(0, 2),
    latlng: L.latLng(lat, lng),
    properties,
  };
}

async function loadSchoolTypeGeoJson(typeKey) {
  const type = schoolTypes[typeKey];
  let geojson = window[type.globalName];
  if (!geojson) {
    const response = await fetch(type.fetchPath);
    if (!response.ok) throw new Error(`${type.errorName} を読み込めませんでした`);
    geojson = await response.json();
  }
  const schools = (geojson.features || []).map(normalizeFeature).filter(Boolean);
  state.schoolsByType[typeKey] = schools;
  state.schoolPrefectureCodesByType[typeKey] = new Set(schools.map((school) => school.prefectureCode).filter(Boolean));
}

async function loadGeoJson() {
  await Promise.all(Object.keys(schoolTypes).map(loadSchoolTypeGeoJson));
  updateActiveSchools();
}

function updateActiveSchools() {
  state.schools = state.schoolsByType[state.schoolType] || [];
  const type = activeSchoolType();
  document.querySelector("#nationalTotal").textContent = state.schools.length.toLocaleString("ja-JP");
  document.querySelector("#totalLabel").textContent = type.totalLabel;
  document.querySelector("#showOutsideLabel").textContent = `選択外の${type.label}も薄く表示`;
  document.querySelector("#legendSchoolLabel").textContent = state.schoolType === "highschool" ? "全国高校" : "小学校";
  document.querySelector("#schoolListTitle").textContent = `近い順の${type.label}`;
  document.querySelector("#chartTitle").textContent = `${type.label}順位別の距離`;
  const coverageNote = document.querySelector("#coverageNote");
  const note = coverageText();
  coverageNote.textContent = note;
  coverageNote.classList.toggle("visible", Boolean(note));
}

async function loadPrefectureGeoJson() {
  let geojson = window.PREFECTURES_GEOJSON;
  if (!geojson) {
    const response = await fetch("../prefectures.geojson");
    if (!response.ok) throw new Error("prefectures.geojson を読み込めませんでした");
    geojson = await response.json();
  }
  state.prefectures = geojson;
}

function distanceFromPoint(school, pointKey) {
  const point = comparisonPoints[pointKey];
  return L.latLng(point.lat, point.lng).distanceTo(school.latlng) / 1000;
}

function schoolsForPoint(pointKey) {
  if (!isPointCovered(pointKey)) return [];
  return state.schools
    .map((school) => ({ ...school, distance: distanceFromPoint(school, pointKey) }))
    .sort((a, b) => a.distance - b.distance);
}

function rankedSchoolsForPoint(pointKey) {
  return schoolsForPoint(pointKey).map((school, index) => ({
    ...school,
    rank: index + 1,
  }));
}

function selectedSchoolsForPoint(pointKey, count = state.choiceCount) {
  return rankedSchoolsForPoint(pointKey).slice(0, count);
}

function distanceToChoiceCount(pointKey, count = state.choiceCount) {
  const selected = selectedSchoolsForPoint(pointKey, count);
  return selected[selected.length - 1]?.distance ?? null;
}

function interpolateColor(start, end, ratio) {
  const parse = (hex) => hex.match(/\w\w/g).map((value) => parseInt(value, 16));
  const [sr, sg, sb] = parse(start);
  const [er, eg, eb] = parse(end);
  const mix = (a, b) => Math.round(a + (b - a) * ratio).toString(16).padStart(2, "0");
  return `#${mix(sr, er)}${mix(sg, eg)}${mix(sb, eb)}`;
}

function absenteeScale() {
  const values = absenteeRecords().map(absenteeValue).filter(Number.isFinite);
  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

function absenteeColor(value) {
  if (!Number.isFinite(value)) return "#d8ded8";
  const { min, max } = absenteeScale();
  const ratio = max === min ? 0.5 : (value - min) / (max - min);
  if (ratio < 0.5) {
    return interpolateColor("#2563eb", "#f7f7f2", ratio * 2);
  }
  return interpolateColor("#f7f7f2", "#d73027", (ratio - 0.5) * 2);
}

function prefecturePopup(feature) {
  const code = String(feature.properties.pref).padStart(2, "0");
  const record = absenteeRecordByCode(code);
  const value = absenteeValue(record);
  return `
    <div class="popup">
      <h3>${feature.properties.name}</h3>
      <p>不登校割合（小中学生数比）: ${formatPercent(value)}</p>
      <p>不登校者数: ${formatNumber(record?.elementaryJuniorHigh)}人</p>
      <p>小中学生数: ${formatNumber(record?.elementaryJuniorHighStudents)}人</p>
      <p>割合が高い地域ほど赤、低い地域ほど青で表示しています。</p>
    </div>
  `;
}

function renderAbsenteeLegend() {
  const target = document.querySelector("#absenteeLegend");
  if (!target) return;
  const { min, max } = absenteeScale();
  target.innerHTML = `
    <div class="absentee-legend-title">不登校割合（小中学生数比）</div>
    <div class="absentee-gradient"></div>
    <div class="absentee-legend-scale">
      <span>低 ${formatPercent(min)}</span>
      <span>高 ${formatPercent(max)}</span>
    </div>
  `;
}

function renderPrefectureLayer() {
  if (state.prefectureLayer) {
    state.prefectureLayer.removeFrom(map);
    state.prefectureLayer = null;
  }
  renderAbsenteeLegend();
  if (!state.showAbsenteeLayer || !state.prefectures) return;

  state.prefectureLayer = L.geoJSON(state.prefectures, {
    pane: "prefecturePane",
    style(feature) {
      const code = String(feature.properties.pref).padStart(2, "0");
      const value = absenteeValue(absenteeRecordByCode(code));
      return {
        color: "#27362f",
        fillColor: absenteeColor(value),
        fillOpacity: 0.62,
        opacity: 0.9,
        weight: 0.8,
      };
    },
    onEachFeature(feature, layer) {
      layer.bindPopup(prefecturePopup(feature));
      layer.on({
        mouseover(event) {
          event.target.setStyle({ weight: 2, fillOpacity: 0.78 });
        },
        mouseout(event) {
          state.prefectureLayer.resetStyle(event.target);
        },
      });
    },
  }).addTo(map);
}

function renderPointSwitch() {
  const container = document.querySelector("#pointSwitch");
  container.innerHTML = "";
  for (const [key, point] of comparisonEntries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.point = key;
    button.textContent = point.shortLabel;
    button.classList.toggle("active", key === state.pointKey);
    button.addEventListener("click", () => {
      state.pointKey = key;
      render();
    });
    container.appendChild(button);
  }
}

function updateCircle() {
  const point = activePoint();
  const choiceDistance = distanceToChoiceCount(state.pointKey);
  if (state.radiusCircle) state.radiusCircle.removeFrom(map);
  if (Number.isFinite(choiceDistance)) {
    state.radiusCircle = L.circle([point.lat, point.lng], {
      pane: "schoolPane",
      radius: choiceDistance * 1000,
      color: point.color,
      fillColor: point.color,
      fillOpacity: 0.08,
      weight: 3,
    }).addTo(map);
  }

  if (state.centerMarker) state.centerMarker.removeFrom(map);
  state.centerMarker = L.circleMarker([point.lat, point.lng], {
    pane: "schoolPane",
    radius: 8,
    color: "#ffffff",
    fillColor: point.color,
    fillOpacity: 1,
    weight: 2,
  })
    .bindPopup(`${point.label}の中心点`)
    .addTo(map);
}

function popupTemplate(school, isSelected) {
  const type = activeSchoolType();
  return `
    <div class="popup">
      <h3>${school.name}</h3>
      <p>${school.address || "住所情報なし"}</p>
      <p>${activePoint().label}から ${school.distance.toFixed(1)}km</p>
      <p>${school.rank}番目に近い${type.label}</p>
      <p>${isSelected ? "選択校に含まれます" : "選択校には含まれません"}</p>
    </div>
  `;
}

function renderMarkers() {
  state.markerLayer.clearLayers();
  const rankedSchools = rankedSchoolsForPoint(state.pointKey);
  const selectedSchools = rankedSchools.slice(0, state.choiceCount);
  const selectedIds = new Set(selectedSchools.map((school) => school.id));
  const visibleSchools = rankedSchools;
  const displayedSchools = state.showOutside ? visibleSchools : selectedSchools;

  for (const school of displayedSchools.filter((school) => !selectedIds.has(school.id))) {
    const isSelected = selectedIds.has(school.id);
    L.circleMarker(school.latlng, {
      pane: "schoolPane",
      radius: isSelected ? 7.5 : 5,
      color: isSelected ? "#ffffff" : "#e8f4ea",
      fillColor: isSelected ? "#08b65b" : "#0a8f55",
      fillOpacity: isSelected ? 0.98 : 0.22,
      opacity: isSelected ? 1 : 0.42,
      weight: isSelected ? 1.8 : 1.1,
    })
      .bindPopup(popupTemplate(school, isSelected))
      .addTo(state.markerLayer);
  }

  for (const school of selectedSchools) {
    L.circleMarker(school.latlng, {
      pane: "schoolPane",
      radius: 7.5,
      color: "#ffffff",
      fillColor: "#08b65b",
      fillOpacity: 0.98,
      opacity: 1,
      weight: 1.8,
    })
      .bindPopup(popupTemplate(school, true))
      .addTo(state.markerLayer);
  }

  document.querySelector("#visibleTotal").textContent = displayedSchools.length.toLocaleString("ja-JP");
  updateStats(selectedSchools);
  updateList(selectedSchools);
}

function updateStats(selectedSchools) {
  const type = activeSchoolType();
  const choiceDistance = selectedSchools[selectedSchools.length - 1]?.distance;
  document.querySelector("#inRangeCount").textContent = Number.isFinite(choiceDistance)
    ? `${choiceDistance.toFixed(1)}km`
    : "-";
  document.querySelector("#inRangeLabel").textContent = `近い順に${state.choiceCount}校の${type.label}`;
  updateCompareCards();
  renderDistanceChart();
}

function updateList(selectedSchools) {
  const list = document.querySelector("#schoolList");
  list.innerHTML = "";
  document.querySelector("#listHint").textContent = `${state.choiceCount}校まで`;
  if (!selectedSchools.length) {
    const type = activeSchoolType();
    const point = activePoint();
    const empty = document.createElement("li");
    empty.innerHTML = isPointCovered(state.pointKey)
      ? `<strong>該当する${type.label}がありません</strong><span>学校データを確認してください</span>`
      : `<strong>${point.label}は小学校データ範囲外です</strong><span>現在の小学校データには${point.prefectureName}の学校が含まれていません</span>`;
    list.appendChild(empty);
    return;
  }

  for (const school of selectedSchools) {
    const item = document.createElement("li");
    item.innerHTML = `<strong>${school.rank}番目　${school.name}</strong><span>${school.distance.toFixed(1)}km｜${school.address || "住所情報なし"}</span>`;
    item.addEventListener("click", () => {
      map.setView(school.latlng, Math.max(map.getZoom(), 13));
    });
    list.appendChild(item);
  }
}

function updateCompareCards() {
  const type = activeSchoolType();
  const container = document.querySelector("#compareGrid");
  container.innerHTML = "";
  for (const [key, point] of comparisonEntries()) {
    const covered = isPointCovered(key);
    const schools = rankedSchoolsForPoint(key);
    const choiceDistance = distanceToChoiceCount(key);
    const nearest = schools[0]?.distance;
    const button = document.createElement("button");
    button.className = "compare-card";
    button.type = "button";
    button.dataset.point = key;
    button.classList.toggle("active", key === state.pointKey);
    button.innerHTML = `
      <div>
        <span>${point.label}</span>
        <small>${point.prefectureName}${point.municipalityCode ? `｜自治体コード ${point.municipalityCode}` : ""}</small>
        <small>${covered ? `最寄り ${Number.isFinite(nearest) ? nearest.toFixed(1) : "-"}km` : "小学校データ範囲外"}</small>
      </div>
      <strong>${covered && Number.isFinite(choiceDistance) ? `${choiceDistance.toFixed(1)}km` : "-"}</strong>
    `;
    button.addEventListener("click", () => {
      state.pointKey = key;
      render();
    });
    container.appendChild(button);
  }
  document.querySelector("#compareNote").textContent = state.schoolType === "elementary"
    ? `近い順に${state.choiceCount}校の${type.label}へ到達する距離を比較しています。小学校は現在、千葉県データのみ表示しています。`
    : `近い順に${state.choiceCount}校の${type.label}へ到達する距離を同じ条件で比較しています。`;
}

function renderDistanceChart() {
  const type = activeSchoolType();
  const target = document.querySelector("#distanceChart");
  const width = 318;
  const height = 230;
  const left = 38;
  const right = 20;
  const top = 20;
  const bottom = 46;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const series = comparisonEntries().map(([key, point]) => {
    const rankedSchools = rankedSchoolsForPoint(key);
    const values = chartRanks.map((rank) => ({ rank, distance: rankedSchools[rank - 1]?.distance ?? null }));
    return { key, point, values };
  });
  const distances = series.flatMap((item) => item.values.map((value) => value.distance)).filter(Number.isFinite);
  const maxY = Math.max(1, Math.ceil(Math.max(...distances) / 10) * 10);
  const sx = (rank) => left + ((rank - 1) / 19) * plotW;
  const sy = (distance) => top + plotH - (distance / maxY) * plotH;
  const yTicks = [0, Math.ceil(maxY / 2), maxY];

  const parts = [
    `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" role="img" aria-label="${type.label}順位別の距離">`,
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`,
  ];

  for (const rank of chartRanks) {
    parts.push(`<line x1="${sx(rank)}" y1="${top}" x2="${sx(rank)}" y2="${top + plotH}" stroke="#e3e8df"/>`);
    parts.push(`<text x="${sx(rank)}" y="${height - 20}" text-anchor="middle" class="chart-axis">${rank}</text>`);
  }
  for (const tick of yTicks) {
    parts.push(`<line x1="${left}" y1="${sy(tick)}" x2="${left + plotW}" y2="${sy(tick)}" stroke="#e3e8df"/>`);
    parts.push(`<text x="${left - 8}" y="${sy(tick) + 4}" text-anchor="end" class="chart-axis">${tick}</text>`);
  }
  parts.push(`<line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" stroke="#42534b"/>`);
  parts.push(`<line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" stroke="#42534b"/>`);
  parts.push(`<line x1="${sx(state.choiceCount)}" y1="${top}" x2="${sx(state.choiceCount)}" y2="${top + plotH}" stroke="#083b2d" stroke-width="2" stroke-dasharray="4 4"/>`);

  for (const item of series) {
    const path = item.values
      .filter((value) => Number.isFinite(value.distance))
      .map((value, index) => `${index === 0 ? "M" : "L"} ${sx(value.rank).toFixed(1)} ${sy(value.distance).toFixed(1)}`)
      .join(" ");
    const selected = item.values.find((value) => value.rank === state.choiceCount);
    if (path) {
      parts.push(`<path d="${path}" fill="none" stroke="${item.point.color}" stroke-width="${item.key === state.pointKey ? 3 : 2}" opacity="${item.key === state.pointKey ? 1 : 0.72}"/>`);
    }
    if (selected && Number.isFinite(selected.distance)) {
      parts.push(`<circle cx="${sx(selected.rank)}" cy="${sy(selected.distance)}" r="4" fill="${item.point.color}" stroke="#fff" stroke-width="1.5"/>`);
    }
  }

  let legendX = left;
  for (const item of series) {
    parts.push(`<circle cx="${legendX}" cy="12" r="4" fill="${item.point.color}"/>`);
    parts.push(`<text x="${legendX + 8}" y="15" class="chart-label">${item.point.shortLabel}</text>`);
    legendX += item.point.shortLabel.length > 2 ? 66 : 54;
  }
  parts.push(`<text x="${left + plotW}" y="${height - 6}" text-anchor="end" class="chart-axis">${type.label}順位</text>`);
  parts.push(`<text x="${left + 2}" y="${top + 10}" class="chart-axis">km</text>`);
  parts.push(`</svg>`);
  target.innerHTML = parts.join("");
}

function render() {
  const point = activePoint();
  updateActiveSchools();
  renderPointSwitch();
  document.querySelector("#pointDescription").textContent = point.description;
  document.querySelector("#showOutside").checked = state.showOutside;
  document.querySelector("#showAbsenteeLayer").checked = state.showAbsenteeLayer;
  map.invalidateSize();
  map.setView([point.lat, point.lng], fixedZoom);
  renderPrefectureLayer();
  updateCircle();
  renderMarkers();
}

function showLoadError(message) {
  const type = activeSchoolType();
  document.querySelector("#inRangeCount").textContent = "0";
  document.querySelector("#schoolList").innerHTML = `
    <li>
      <strong>${type.label}データを読み込めませんでした</strong>
      <span>${message}</span>
      <span>VS Code Live Server または http://127.0.0.1:8000/webmap/index.html から開いてください。</span>
    </li>
  `;
}

function bindControls() {
  document.querySelectorAll("[data-school-type]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-school-type]").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      state.schoolType = button.dataset.schoolType;
      render();
    });
  });

  document.querySelectorAll("[data-choice-count]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-choice-count]").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      state.choiceCount = Number(button.dataset.choiceCount);
      render();
    });
  });

  document.querySelector("#showOutside").addEventListener("change", (event) => {
    state.showOutside = event.target.checked;
    renderMarkers();
  });

  document.querySelector("#showAbsenteeLayer").addEventListener("change", (event) => {
    state.showAbsenteeLayer = event.target.checked;
    renderPrefectureLayer();
  });

  document.querySelector("#resetView").addEventListener("click", () => {
    const point = activePoint();
    map.setView([point.lat, point.lng], fixedZoom);
  });

  map.on("contextmenu", (event) => {
    comparisonPoints.custom = {
      label: "任意地点",
      shortLabel: "任意",
      municipalityCode: "",
      prefectureCode: "",
      prefectureName: "右クリック地点",
      description: "地図上で右クリックして設定した任意の中心点です。",
      lat: event.latlng.lat,
      lng: event.latlng.lng,
      color: "#2f4858",
    };
    state.pointKey = "custom";
    render();
  });

  window.addEventListener("resize", () => map.invalidateSize());
  window.addEventListener("load", () => setTimeout(() => map.invalidateSize(), 100));
}

bindControls();
renderPointSwitch();
Promise.all([loadGeoJson(), loadPrefectureGeoJson()])
  .then(render)
  .catch((error) => {
    updateCircle();
    showLoadError(error.message);
    console.error(error);
  });
