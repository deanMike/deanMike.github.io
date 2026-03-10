/* ── Database ──────────────────────────────────────────── */
const db = new Dexie('TripTracker');
db.version(1).stores({
  destinations: '++id, name, type, tripLength, status, priority, createdAt, updatedAt',
  priceEntries: '++id, destinationId, dateChecked, createdAt'
});

/* ── Labels ────────────────────────────────────────────── */
const TYPE_LABELS    = { domestic: 'Domestic', international: 'International' };
const LENGTH_LABELS  = { 'long-weekend': 'Long Weekend', week: 'Week', extended: 'Extended (8+)' };
const STATUS_LABELS  = { dreaming: 'Dreaming', tracking: 'Tracking', booked: 'Booked', completed: 'Completed' };
const INCLUDE_LABELS = { flights: 'Flights only', 'flights-hotel': 'Flights + Hotel', 'package': 'Full Package', hotel: 'Hotel only', other: 'Other' };

/* ── State ─────────────────────────────────────────────── */
let currentDestId = null;

/* ── DOM refs ──────────────────────────────────────────── */
const $  = id => document.getElementById(id);
const cardGrid       = $('cardGrid');
const emptyState     = $('emptyState');
const searchInput    = $('searchInput');
const filterType     = $('filterType');
const filterLength   = $('filterLength');
const filterStatus   = $('filterStatus');
const sortBy         = $('sortBy');
const destForm       = $('destinationForm');
const priceForm      = $('priceForm');

/* ── Initialise ────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  await renderDashboard();
  bindEvents();
});

function bindEvents() {
  searchInput.addEventListener('input', debounce(renderDashboard, 200));
  filterType.addEventListener('change', renderDashboard);
  filterLength.addEventListener('change', renderDashboard);
  filterStatus.addEventListener('change', renderDashboard);
  sortBy.addEventListener('change', renderDashboard);

  $('addDestinationBtn').addEventListener('click', openAddDestination);
  destForm.addEventListener('submit', handleDestSubmit);
  priceForm.addEventListener('submit', handlePriceSubmit);

  $('exportBtn').addEventListener('click', exportData);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', handleImport);

  document.querySelectorAll('.modal-overlay').forEach(o =>
    o.addEventListener('click', () => o.closest('.modal').style.display = 'none')
  );
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('.modal').forEach(m => m.style.display = 'none');
  });
}

/* ── Dashboard render ──────────────────────────────────── */
async function renderDashboard() {
  const f = {
    search: searchInput.value.toLowerCase().trim(),
    type:   filterType.value,
    length: filterLength.value,
    status: filterStatus.value,
    sort:   sortBy.value,
  };

  let dests = await db.destinations.toArray();

  const allPrices = await db.priceEntries.toArray();
  const priceMap  = {};
  allPrices.forEach(p => {
    (priceMap[p.destinationId] ||= []).push(p);
  });
  Object.values(priceMap).forEach(arr =>
    arr.sort((a, b) => new Date(b.dateChecked) - new Date(a.dateChecked))
  );

  if (f.search) dests = dests.filter(d => d.name.toLowerCase().includes(f.search));
  if (f.type   !== 'all') dests = dests.filter(d => d.type       === f.type);
  if (f.length !== 'all') dests = dests.filter(d => d.tripLength  === f.length);
  if (f.status !== 'all') dests = dests.filter(d => d.status      === f.status);

  dests.sort((a, b) => {
    const aP = (priceMap[a.id]?.[0]?.pricePerPerson) ?? Infinity;
    const bP = (priceMap[b.id]?.[0]?.pricePerPerson) ?? Infinity;
    switch (f.sort) {
      case 'name':       return a.name.localeCompare(b.name);
      case 'price-low':  return aP - bP;
      case 'price-high': return bP - aP;
      case 'updated':    return new Date(b.updatedAt) - new Date(a.updatedAt);
      default:           return b.priority - a.priority || a.name.localeCompare(b.name);
    }
  });

  if (!dests.length) {
    cardGrid.style.display  = 'none';
    emptyState.style.display = 'block';
    const any = await db.destinations.count();
    emptyState.innerHTML = any
      ? '<div class="empty-state-icon">&#128270;</div><h2>No matches</h2><p>Try adjusting your filters.</p>'
      : '<div class="empty-state-icon">&#128506;</div><h2>No trips yet</h2><p>Start tracking prices for your dream destinations.</p><button class="btn btn-primary" onclick="openAddDestination()">+ Add Your First Trip</button>';
  } else {
    cardGrid.style.display   = 'grid';
    emptyState.style.display  = 'none';
    cardGrid.innerHTML = dests.map(d => renderCard(d, priceMap[d.id] || [])).join('');
  }
}

/* ── Card ──────────────────────────────────────────────── */
function renderCard(d, prices) {
  const latest   = prices[0];
  const previous = prices[1];
  const isDeal   = latest && d.budgetTarget && latest.pricePerPerson <= d.budgetTarget;
  const stars    = '\u2605'.repeat(d.priority) + '\u2606'.repeat(5 - d.priority);

  let trend = '';
  if (latest && previous) {
    const diff = latest.pricePerPerson - previous.pricePerPerson;
    if (diff < 0)      trend = `<span class="card-price-trend trend-down">\u25BC $${Math.abs(diff).toFixed(0)}</span>`;
    else if (diff > 0) trend = `<span class="card-price-trend trend-up">\u25B2 $${diff.toFixed(0)}</span>`;
    else               trend = `<span class="card-price-trend trend-stable">&mdash;</span>`;
  }

  return `
    <div class="card" onclick="openDetail(${d.id})">
      <div class="card-name">${esc(d.name)}</div>
      <div class="card-meta">
        <span class="badge badge-${d.type}">${TYPE_LABELS[d.type]}</span>
        <span class="badge">${LENGTH_LABELS[d.tripLength]}</span>
        <span class="badge badge-${d.status}">${STATUS_LABELS[d.status]}</span>
        ${isDeal ? '<span class="badge badge-deal">Deal!</span>' : ''}
      </div>
      ${latest
        ? `<div class="card-price">
             <span class="card-price-amount">$${latest.pricePerPerson.toLocaleString()}</span>
             <span class="card-price-label">/person</span>
             ${trend}
           </div>`
        : '<div class="card-no-price">No prices logged yet</div>'}
      ${d.budgetTarget ? `<div class="card-budget">Target: $${d.budgetTarget.toLocaleString()}/person</div>` : ''}
      <div class="card-footer">
        <span>${prices.length} price${prices.length !== 1 ? 's' : ''} logged</span>
        <span class="priority-stars">${stars}</span>
      </div>
    </div>`;
}

/* ── Add / Edit destination ────────────────────────────── */
function openAddDestination() {
  $('destId').value       = '';
  $('destName').value     = '';
  $('destType').value     = 'domestic';
  $('destLength').value   = 'week';
  $('destBudget').value   = '';
  $('destPriority').value = '3';
  $('destStatus').value   = 'tracking';
  $('destNotes').value    = '';
  $('destinationModalTitle').textContent = 'Add Trip';
  $('destSubmitBtn').textContent         = 'Add Trip';
  openModal('destinationModal');
}

async function openEditDestination(id) {
  const d = await db.destinations.get(id);
  if (!d) return;
  $('destId').value       = d.id;
  $('destName').value     = d.name;
  $('destType').value     = d.type;
  $('destLength').value   = d.tripLength;
  $('destBudget').value   = d.budgetTarget ?? '';
  $('destPriority').value = String(d.priority);
  $('destStatus').value   = d.status;
  $('destNotes').value    = d.notes || '';
  $('destinationModalTitle').textContent = 'Edit Trip';
  $('destSubmitBtn').textContent         = 'Save Changes';
  closeModal('detailModal');
  openModal('destinationModal');
}

async function handleDestSubmit(e) {
  e.preventDefault();
  const id = $('destId').value;
  const data = {
    name:         $('destName').value.trim(),
    type:         $('destType').value,
    tripLength:   $('destLength').value,
    budgetTarget: $('destBudget').value ? Number($('destBudget').value) : null,
    priority:     Number($('destPriority').value),
    status:       $('destStatus').value,
    notes:        $('destNotes').value.trim(),
    updatedAt:    new Date().toISOString(),
  };
  if (id) {
    await db.destinations.update(Number(id), data);
    showToast('Trip updated');
  } else {
    data.createdAt = new Date().toISOString();
    await db.destinations.add(data);
    showToast('Trip added');
  }
  closeModal('destinationModal');
  await renderDashboard();
}

async function deleteDestination(id) {
  if (!confirm('Delete this destination and all its price entries?')) return;
  await db.priceEntries.where('destinationId').equals(id).delete();
  await db.destinations.delete(id);
  closeModal('detailModal');
  showToast('Trip deleted');
  await renderDashboard();
}

/* ── Detail view ───────────────────────────────────────── */
async function openDetail(id) {
  currentDestId = id;
  const d = await db.destinations.get(id);
  if (!d) return;

  const prices = await db.priceEntries.where('destinationId').equals(id).toArray();
  prices.sort((a, b) => new Date(b.dateChecked) - new Date(a.dateChecked));

  const lowest = prices.length ? Math.min(...prices.map(p => p.pricePerPerson)) : null;
  const stars  = '\u2605'.repeat(d.priority) + '\u2606'.repeat(5 - d.priority);

  $('detailTitle').textContent   = d.name;
  $('editDestBtn').onclick       = () => openEditDestination(id);
  $('deleteDestBtn').onclick     = () => deleteDestination(id);

  const pricesHtml = prices.length
    ? prices.map(p => {
        const isLow = p.pricePerPerson === lowest;
        return `
          <div class="price-entry ${isLow ? 'price-entry-lowest' : ''}">
            <div class="price-entry-main">
              <div class="price-entry-amount">$${p.pricePerPerson.toLocaleString()}/person${isLow ? ' <span class="badge badge-deal">Lowest</span>' : ''}</div>
              <div class="price-entry-meta">${p.source ? esc(p.source) : 'No source'} &middot; ${INCLUDE_LABELS[p.includes] || p.includes}</div>
              ${p.notes ? `<div class="price-entry-notes">${esc(p.notes)}</div>` : ''}
            </div>
            <div style="text-align:right">
              <div class="price-entry-date">${fmtDate(p.dateChecked)}</div>
              <button class="price-entry-delete" onclick="event.stopPropagation();deletePriceEntry(${p.id},${id})" title="Delete">&times;</button>
            </div>
          </div>`;
      }).join('')
    : '<div class="no-prices">No prices logged yet. Add one to start tracking!</div>';

  $('detailBody').innerHTML = `
    <div class="detail-info">
      <div class="detail-badges">
        <span class="badge badge-${d.type}">${TYPE_LABELS[d.type]}</span>
        <span class="badge">${LENGTH_LABELS[d.tripLength]}</span>
        <span class="badge badge-${d.status}">${STATUS_LABELS[d.status]}</span>
      </div>
      <div class="detail-stat"><span class="detail-stat-label">Priority</span><span class="detail-stat-value priority-stars">${stars}</span></div>
      <div class="detail-stat"><span class="detail-stat-label">Budget Target</span><span class="detail-stat-value">${d.budgetTarget ? '$' + d.budgetTarget.toLocaleString() + '/person' : 'Not set'}</span></div>
      <div class="detail-stat"><span class="detail-stat-label">Prices Logged</span><span class="detail-stat-value">${prices.length}</span></div>
      ${lowest !== null ? `<div class="detail-stat"><span class="detail-stat-label">Lowest Price</span><span class="detail-stat-value" style="color:var(--success)">$${lowest.toLocaleString()}/person</span></div>` : ''}
      ${d.notes ? `<div class="detail-notes">${esc(d.notes)}</div>` : ''}
    </div>
    <div class="detail-prices-header">
      <h3>Price History</h3>
      <button class="btn btn-primary btn-sm" onclick="openAddPrice(${id})">+ Log Price</button>
    </div>
    ${pricesHtml}`;

  openModal('detailModal');
}

/* ── Price entries ─────────────────────────────────────── */
function openAddPrice(destId) {
  $('priceDestId').value   = destId;
  $('priceAmount').value   = '';
  $('priceDate').value     = new Date().toISOString().split('T')[0];
  $('priceSource').value   = '';
  $('priceIncludes').value = 'flights';
  $('priceNotes').value    = '';
  openModal('priceModal');
}

async function handlePriceSubmit(e) {
  e.preventDefault();
  const destId = Number($('priceDestId').value);
  await db.priceEntries.add({
    destinationId: destId,
    pricePerPerson: Number($('priceAmount').value),
    dateChecked:    $('priceDate').value,
    source:         $('priceSource').value.trim(),
    includes:       $('priceIncludes').value,
    notes:          $('priceNotes').value.trim(),
    createdAt:      new Date().toISOString(),
  });
  await db.destinations.update(destId, { updatedAt: new Date().toISOString() });
  closeModal('priceModal');
  showToast('Price logged');
  await openDetail(destId);
  await renderDashboard();
}

async function deletePriceEntry(priceId, destId) {
  if (!confirm('Delete this price entry?')) return;
  await db.priceEntries.delete(priceId);
  showToast('Price entry deleted');
  await openDetail(destId);
  await renderDashboard();
}

/* ── Export / Import ───────────────────────────────────── */
async function exportData() {
  const data = {
    version: 1,
    exportedAt:   new Date().toISOString(),
    destinations: await db.destinations.toArray(),
    priceEntries: await db.priceEntries.toArray(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `trip-tracker-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Data exported');
}

async function handleImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data.destinations || !data.priceEntries) throw new Error('Invalid format');
    if (!confirm(`Import ${data.destinations.length} destinations and ${data.priceEntries.length} price entries?\n\nThis will REPLACE all existing data.`)) {
      e.target.value = '';
      return;
    }
    await db.destinations.clear();
    await db.priceEntries.clear();

    const idMap = {};
    for (const d of data.destinations) {
      const old = d.id; delete d.id;
      idMap[old] = await db.destinations.add(d);
    }
    for (const p of data.priceEntries) {
      delete p.id;
      p.destinationId = idMap[p.destinationId] ?? p.destinationId;
      await db.priceEntries.add(p);
    }
    showToast(`Imported ${data.destinations.length} trips`);
    await renderDashboard();
  } catch (err) {
    alert('Import failed: ' + err.message);
  }
  e.target.value = '';
}

/* ── Helpers ───────────────────────────────────────────── */
function openModal(id)  { $(id).style.display = 'flex'; }
function closeModal(id) { $(id).style.display = 'none'; }

function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

function fmtDate(s) {
  return new Date(s + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function showToast(msg) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function debounce(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
