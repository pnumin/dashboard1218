'use strict';

const regions = ['서울', '경기', '인천', '강원', '대전', '세종', '충북', '충남', '전북',
  '전남광주', '대구', '경북', '부산', '울산', '경남', '제주'];
const fieldNames = ['인문사회', '자연과학', '예체능', '공학', '의학'];
const directTypes = new Set(['사립', '공립', '국립']);
const money = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const millions = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const byName = new Intl.Collator('ko');
const byId = id => document.getElementById(id);

const form = {
  typeButtons: [...byId('type-options').querySelectorAll('button')],
  region: byId('region-filter'),
};
const schoolRows = byId('school-rows');
let activeType = '';

function node(tag, text, cssClass) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (cssClass) element.className = cssClass;
  return element;
}

function signed(value, format) {
  if (value === 0) return format(0);
  return (value > 0 ? '+' : '−') + format(Math.abs(value));
}

function changeRate(before, after) {
  return (after - before) / before * 100;
}

const pct = value => signed(value, magnitude => magnitude.toFixed(2)) + '%';
const won = value => money.format(value) + '원';
const tenThousand = value => millions.format(value / 10000) + '만 원';

function averagePairs(pairs) {
  if (!pairs.length) return null;
  const sums = [0, 0];
  for (const [before, after] of pairs) {
    sums[0] += before;
    sums[1] += after;
  }
  return sums.map(sum => sum / pairs.length);
}

function matchesType(record) {
  if (!activeType) return true;
  if (activeType === '기타') return !directTypes.has(record.type);
  return activeType === record.type;
}

function barChart(listId, entries) {
  const list = byId(listId);
  if (!entries.length) {
    list.replaceChildren(node('li', '비교 가능한 금액이 없습니다.', 'chart-empty'));
    return;
  }
  const max = Math.max(...entries.map(row => row.value));
  const rows = entries.map(({ name, value, count, old }) => {
    const label = node('div', undefined, 'bar-text');
    const left = node('span');
    left.append(node('b', name));
    if (count !== undefined) left.append(' ', node('small', `· ${money.format(count)}곳`));
    label.append(left, node('b', tenThousand(value)));
    const fill = node('div', undefined, old ? 'bar-fill is-old' : 'bar-fill');
    fill.style.width = `${value / max * 100}%`;
    const track = node('div', undefined, 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    track.append(fill);
    const row = node('li');
    row.append(label, track);
    return row;
  });
  list.replaceChildren(...rows);
}

function renderChange(counts, total) {
  const labels = [
    ['인상', 'tone-up', counts.up],
    ['동결', 'tone-flat', counts.flat],
    ['인하', 'tone-down', counts.down],
  ];
  const segments = [];
  const legend = [];
  for (const [text, tone, count] of labels) {
    const item = node('li');
    const dot = node('span', undefined, `change-dot ${tone}`);
    dot.setAttribute('aria-hidden', 'true');
    item.append(dot, text, node('b', `${count}곳`), node('span', `${(count / total * 100).toFixed(1)}%`));
    legend.push(item);
    if (count) {
      const segment = node('span', undefined, tone);
      segment.style.flexGrow = count;
      segments.push(segment);
    }
  }
  byId('change-stack').replaceChildren(...segments);
  byId('change-legend').replaceChildren(...legend);
}

function renderSchools(records) {
  byId('school-count').textContent = `선택한 조건에 해당하는 ${money.format(records.length)}곳`;
  if (!records.length) {
    const row = node('tr');
    const cell = node('td', '선택한 조건에 해당하는 학교가 없습니다.');
    cell.colSpan = 6;
    row.append(cell);
    schoolRows.replaceChildren(row);
    return;
  }
  const rows = [...records].sort((a, b) => byName.compare(a.name, b.name)).map(record => {
    const [before, after] = record.tuition;
    const row = node('tr');
    row.append(
      node('td', record.name),
      node('td', record.type),
      node('td', record.region),
      node('td', money.format(before)),
      node('td', money.format(after)),
      node('td', pct(changeRate(before, after)), after > before ? 'positive' : after < before ? 'negative' : '')
    );
    return row;
  });
  schoolRows.replaceChildren(...rows);
}

function render() {
  const region = form.region.value;
  const records = tuitionRecords.filter(record => matchesType(record) && (!region || record.region === region));
  for (const button of form.typeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.type === activeType));
  }
  byId('filter-status').textContent = `${activeType || '전체 설립유형'} · ${region || '전체 지역'} · ${money.format(records.length)}곳`;
  byId('results').hidden = !records.length;
  byId('empty-results').hidden = Boolean(records.length);
  renderSchools(records);
  if (!records.length) return;

  const [oldMean, newMean] = averagePairs(records.map(record => record.tuition));
  const counts = { up: 0, flat: 0, down: 0 };
  for (const { tuition: [before, after] } of records) {
    if (after > before) counts.up++;
    else if (after < before) counts.down++;
    else counts.flat++;
  }
  const rate = changeRate(oldMean, newMean);
  byId('current-mean').textContent = won(newMean);
  byId('previous-mean').textContent = `2025년 ${won(oldMean)}`;
  const change = byId('change-rate');
  change.textContent = pct(rate);
  change.className = rate > 0 ? 'positive' : rate < 0 ? 'negative' : '';
  byId('change-value').textContent = `전년 대비 ${signed(newMean - oldMean, won)}`;
  byId('higher-count').textContent = `${counts.up}곳`;
  byId('higher-share').textContent = `비교 대상의 ${(counts.up / records.length * 100).toFixed(1)}%`;
  byId('sample-count').textContent = `${records.length}곳`;

  barChart('year-bars', [{ name: '2025년', value: oldMean, old: true }, { name: '2026년', value: newMean }]);
  renderChange(counts, records.length);

  const byRegion = new Map();
  for (const record of records) {
    if (!byRegion.has(record.region)) byRegion.set(record.region, []);
    byRegion.get(record.region).push(record.tuition);
  }
  const regionalEntries = [...byRegion].map(([name, pairs]) => ({
    name, value: averagePairs(pairs)[1], count: pairs.length,
  })).sort((a, b) => b.value - a.value || byName.compare(a.name, b.name));
  barChart('region-bars', regionalEntries);

  const fields = [];
  for (const [index, name] of fieldNames.entries()) {
    const pairs = records.map(record => record.fields[index]).filter(([before, after]) => before > 0 && after > 0);
    if (pairs.length) fields.push({ name, value: averagePairs(pairs)[1], count: pairs.length });
  }
  barChart('field-bars', fields);
}

for (const region of regions) {
  const option = node('option', region);
  option.value = region;
  form.region.append(option);
}
for (const button of form.typeButtons) {
  button.addEventListener('click', () => {
    activeType = button.dataset.type;
    render();
  });
}
form.region.addEventListener('change', render);
byId('reset-filters').addEventListener('click', () => {
  activeType = '';
  form.region.value = '';
  render();
});

const player = byId('report-video');
const pdfViewer = byId('report-pdf');
const videoButton = byId('show-video');
const pdfButton = byId('show-pdf');

function openMedia(kind) {
  const showPdf = kind === 'pdf';
  byId('video-panel').hidden = showPdf;
  byId('pdf-panel').hidden = !showPdf;
  videoButton.setAttribute('aria-pressed', String(!showPdf));
  pdfButton.setAttribute('aria-pressed', String(showPdf));
  if (showPdf) {
    player.pause();
    if (!pdfViewer.hasAttribute('src')) pdfViewer.src = pdfViewer.dataset.src;
  }
  const file = showPdf ? pdfViewer.dataset.src : player.getAttribute('src');
  byId('media-open').href = file;
  byId('media-download').href = file;
}

videoButton.addEventListener('click', () => openMedia('video'));
pdfButton.addEventListener('click', () => openMedia('pdf'));
document.querySelectorAll('[data-open-media]').forEach(link => {
  link.addEventListener('click', () => openMedia(link.dataset.openMedia));
});

render();
