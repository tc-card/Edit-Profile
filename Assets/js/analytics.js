import { CONFIG, DOM, state } from './config.js';
import { parseStyleParams } from './renderer.js';

const ANALYTICS_METRICS = [
  { label: 'Profile visits', id: 'totalVisits', key: 'visits', icon: 'fa-eye', tone: 'text-sky-300', note: 'People who opened your profile' },
  { label: 'Link clicks', id: 'totalLinkClicks', key: 'link_clicks', icon: 'fa-arrow-pointer', tone: 'text-sky-300', note: 'Clicks on your profile links' },
  { label: 'Contact saves', id: 'totalSaves', key: 'saves', icon: 'fa-address-card', tone: 'text-sky-300', note: 'Contacts saved from your card' },
  { label: 'Shares', id: 'totalShares', key: 'shares', icon: 'fa-share-nodes', tone: 'text-sky-300', note: 'Times your profile was shared' },
  { label: 'Copies', id: 'totalCopies', key: 'copies', icon: 'fa-copy', tone: 'text-sky-300', note: 'Contact details copied' }
];

const CONTACT_ACTIONS = [
  { label: 'Phone', key: 'phone', id: 'contactPhoneCount', icon: 'fa-phone' },
  { label: 'Email', key: 'email', id: 'contactEmailCount', icon: 'fa-envelope' },
  { label: 'Address', key: 'location', id: 'contactLocationCount', icon: 'fa-location-dot' }
];

const CACHE_KEY = 'tccards_analytics_cache';
let currentAnalyticsStats = null;
let goalHintTimer = null;

export function renderAnalyticsSection() {
  if (state.profileData?.plan !== 'standard') {
    DOM.profileEditor.innerHTML = `
      <section class="dashboard-view-shell space-y-6" aria-labelledby="analyticsUpgradeHeading">
        <div class="analytics-upgrade-panel overflow-hidden rounded-3xl p-6 md:p-8">
          <div class="flex flex-wrap items-start justify-between gap-5">
            <div class="max-w-2xl">
              <span class="inline-flex items-center gap-2 rounded-full border border-blue-300/20 bg-blue-300/10 px-3 py-1 text-xs font-medium text-blue-200"><i class="fas fa-lock" aria-hidden="true"></i> Standard feature</span>
              <h2 id="analyticsUpgradeHeading" class="mt-5 text-3xl font-semibold tracking-tight text-white">Know what gets attention.</h2>
              <p class="mt-3 text-sm leading-6 text-slate-300">Standard analytics shows profile visits, popular links, and the contact actions people use.</p>
            </div>
            <div class="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-300/20 bg-blue-300/10 text-2xl text-blue-200"><i class="fas fa-chart-line" aria-hidden="true"></i></div>
          </div>
          <div class="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="rounded-2xl border border-white/10 bg-white/[.04] p-4"><i class="fas fa-eye text-sky-300" aria-hidden="true"></i><p class="mt-3 text-sm font-medium text-white">Profile visits</p><p class="mt-1 text-xs text-slate-400">See when people open your card.</p></div>
            <div class="rounded-2xl border border-white/10 bg-white/[.04] p-4"><i class="fas fa-arrow-pointer text-emerald-300" aria-hidden="true"></i><p class="mt-3 text-sm font-medium text-white">Link clicks</p><p class="mt-1 text-xs text-slate-400">Find out which links are used.</p></div>
            <div class="rounded-2xl border border-white/10 bg-white/[.04] p-4"><i class="fas fa-address-book text-amber-300" aria-hidden="true"></i><p class="mt-3 text-sm font-medium text-white">Contact actions</p><p class="mt-1 text-xs text-slate-400">Measure calls, emails, and saves.</p></div>
          </div>
          <a href="https://tccards.tn" target="_blank" rel="noopener noreferrer" class="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-400"><i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i> Explore Standard</a>
        </div>
      </section>`;
    return;
  }

  DOM.profileEditor.innerHTML = `
    <section class="dashboard-view-shell space-y-5" aria-labelledby="analyticsHeading">
      <header class="analytics-hero relative overflow-hidden rounded-3xl p-4 sm:p-6 md:p-8">
        <div class="relative flex flex-wrap items-start justify-between gap-5">
          <div>
            <h2 id="analyticsHeading" class="mt-3 text-2xl font-semibold tracking-tight text-white sm:mt-4 sm:text-3xl md:text-4xl">Your profile, in focus.</h2>
            <p class="mt-2 max-w-xl text-xs leading-5 text-slate-300 sm:text-sm sm:leading-6">A clear view of visits, link activity, and the ways people connect with you.</p>
          </div>
          <div class="flex flex-wrap gap-2"><button type="button" id="shareAchievementBtn" class="analytics-refresh-button inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition"><i class="fas fa-medal" aria-hidden="true"></i><span>Share achievement</span></button><button type="button" id="refreshAnalyticsBtn" class="analytics-refresh-button inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition disabled:cursor-wait disabled:opacity-60"><i class="fas fa-rotate" aria-hidden="true"></i><span>Refresh</span></button></div>
        </div>
      </header>

      <!-- Loading Skeleton -->
      <div id="analyticsLoader" class="hidden animate-pulse space-y-5" role="status" aria-live="polite">
        <div class="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3">
          ${Array(6).fill('<div class="rounded-2xl border border-slate-700/50 bg-slate-800/50 h-32"></div>').join('')}
        </div>
        <div class="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <div class="rounded-2xl border border-slate-700/50 bg-slate-800/50 h-80 xl:col-span-3"></div>
          <div class="rounded-2xl border border-slate-700/50 bg-slate-800/50 h-80 xl:col-span-2"></div>
        </div>
      </div>

      <!-- Content -->
      <div id="analyticsContent" class="hidden space-y-5">
        <div class="analytics-kpi-grid">
          ${[ANALYTICS_METRICS[0], ANALYTICS_METRICS[1], ANALYTICS_METRICS[2], ANALYTICS_METRICS[3]].map(renderMetricCard_).join('')}
        </div>
        ${renderDirectActions_()}
        <section id="analyticsProgressPanel" class="analytics-progress-panel" aria-label="Networking score and achievements"></section>
        <div class="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <section class="analytics-panel rounded-2xl border p-3 sm:rounded-2xl sm:p-5 md:p-6 xl:col-span-3" aria-labelledby="analyticsDailyHeading">
            <div class="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
              <div><h3 id="analyticsDailyHeading" class="text-base font-semibold text-white">Daily activity</h3><p class="mt-1 text-xs text-slate-400">Visits and link clicks · last 30 days</p></div>
              <div class="flex items-center gap-4 text-xs text-slate-400"><span class="inline-flex items-center gap-1.5"><i class="h-2 w-2 rounded-full bg-sky-400"></i>Visits</span><span class="inline-flex items-center gap-1.5"><i class="h-2 w-2 rounded-full bg-emerald-400"></i>Link clicks</span></div>
            </div>
            <div id="analyticsDailyChart" class="mt-3 w-full sm:mt-5" role="img" aria-label="Daily profile visits and link clicks for the last 30 days"></div>
            <p id="analyticsPeakDate" class="analytics-peak-caption mt-2 text-xs text-slate-400 inline-flex flex-wrap items-center gap-1" aria-live="polite"></p>
          </section>
          <section class="analytics-panel rounded-2xl border p-3 sm:rounded-2xl sm:p-5 md:p-6 xl:col-span-2" aria-labelledby="analyticsLinksHeading">
            <div><h3 id="analyticsLinksHeading" class="text-base font-semibold text-white">Popular links</h3><p class="mt-1 text-xs text-slate-400">Domains people clicked most</p></div>
            <div id="topLinksList" class="mt-5 space-y-4"></div>
          </section>
        </div>
        <p id="analyticsUpdatedAt" class="text-right text-xs text-slate-500" aria-live="polite"></p>
        ${renderAchievementPublisher_()}
      </div>
    </section>`;

  document.getElementById('refreshAnalyticsBtn')?.addEventListener('click', () => {
    sessionStorage.removeItem(CACHE_KEY);
    void fetchAndRenderAnalytics_();
  });
  bindAchievementPublisher_();

  // Check Cache first
  let cachedData = null;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (raw) cachedData = JSON.parse(raw);
  } catch (_) {}

  if (cachedData) {
    renderAnalyticsData_(cachedData);
    document.getElementById('analyticsLoader').classList.add('hidden');
    document.getElementById('analyticsContent').classList.remove('hidden');
  } else {
    void fetchAndRenderAnalytics_();
  }
}

function renderMetricCard_(metric) {
  return `<article class="analytics-metric-card group rounded-2xl border p-4 md:p-5 transition duration-200 hover:-translate-y-0.5">
    <div class="flex items-start justify-between gap-3"><div><p class="text-sm font-medium text-slate-300">${metric.label}</p><p class="mt-1 text-[11px] leading-4 text-slate-500">${metric.note}</p></div><span class="analytics-metric-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${metric.tone}"><i class="fas ${metric.icon}" aria-hidden="true"></i></span></div>
    <p id="${metric.id}" class="mt-5 text-3xl font-semibold tracking-tight text-white">—</p>
  </article>`;
}

function renderDirectActions_() {
  const copy = ANALYTICS_METRICS.find(metric => metric.key === 'copies');
  const actions = [...CONTACT_ACTIONS, { label: 'Copies', key: copy.key, id: copy.id, icon: copy.icon }];
  return `<section class="analytics-direct-actions analytics-panel" aria-labelledby="analyticsDirectHeading">
    <div class="analytics-direct-heading"><div><h3 id="analyticsDirectHeading" class="text-sm font-semibold text-white">Direct actions</h3><p class="mt-1 text-xs text-slate-400">Ways people chose to connect or save your details</p></div><i class="fas fa-bolt" aria-hidden="true"></i></div>
    <div class="analytics-direct-list" role="list" aria-label="Direct action totals">
      ${actions.map(action => `<div class="analytics-direct-pill" role="listitem"><i class="fas ${action.icon}" aria-hidden="true"></i><span>${action.label}</span><strong id="${action.id}">—</strong></div>`).join('')}
    </div>
  </section>`;
}

function renderAchievementPublisher_() {
  return `<div id="achievementPublisher" class="analytics-publisher-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="achievementPublisherHeading">
    <section class="analytics-publisher" role="document">
      <header class="analytics-publisher-header"><div><p class="analytics-eyebrow">Your progress, your choice</p><h3 id="achievementPublisherHeading">Share an achievement</h3></div><button type="button" class="analytics-publisher-close" data-publisher-close aria-label="Close publisher"><i class="fas fa-xmark" aria-hidden="true"></i></button></header>
      <div class="analytics-publisher-controls">
        <label>Timeframe<select id="achievementTimeframe"><option value="today">Today</option><option value="week">This week</option><option value="30days" selected>Last 30 days</option><option value="all">All time</option></select></label>
        <label>Template<select id="achievementTemplate"><option value="minimal">Minimal Dark</option><option value="bento">Bento / Wrapped</option><option value="peak">Peak Day Trophy</option><option value="badge">Badge Unlocked</option></select></label>
        <label>Format<select id="achievementAspect"><option value="square">Square · 1:1</option><option value="story">Story · 9:16</option></select></label>
        <label>Image style<select id="achievementStyle"><option value="profile">Match profile style</option><option value="dark">Dark palette</option><option value="light">Light palette</option><option value="custom">Custom accent</option></select></label>
        <label class="analytics-custom-accent">Accent color<input id="achievementAccent" type="color" value="${getProfileAchievementStyle_().accent}"></label>
        <label class="analytics-privacy-toggle"><input id="achievementPrivate" type="checkbox"><span><strong>Tier / rank only</strong><small>Turn on to hide exact counts</small></span></label>
      </div>
      <p class="analytics-style-note">Profile matching uses your saved accent and light/dark palette. Background images stay out of the export.</p>
      <div id="achievementPreview" class="analytics-publisher-preview" aria-live="polite"></div>
      <p id="achievementCaption" class="analytics-caption"></p>
      <div class="analytics-publisher-actions"><button type="button" id="copyAchievementCaption" class="analytics-secondary-button"><i class="fas fa-copy" aria-hidden="true"></i> Copy caption</button><button type="button" id="exportAchievementPng" class="analytics-primary-button"><i class="fas fa-download" aria-hidden="true"></i> Export PNG</button><button type="button" id="shareAchievementImage" class="analytics-secondary-button"><i class="fas fa-share-nodes" aria-hidden="true"></i> Share</button></div>
    </section>
  </div>`;
}

function bindAchievementPublisher_() {
  const modal = document.getElementById('achievementPublisher');
  if (!modal) return;
  const openButton = document.getElementById('shareAchievementBtn');
  const closePublisher = () => {
    modal.classList.add('hidden');
    openButton?.focus();
  };
  openButton?.addEventListener('click', () => {
    modal.classList.remove('hidden');
    updateAchievementPublisher_();
    modal.querySelector('[data-publisher-close]')?.focus();
  });
  modal.addEventListener('click', event => {
    if (event.target === modal || event.target.closest('[data-publisher-close]')) closePublisher();
  });
  modal.addEventListener('keydown', event => {
    if (event.key === 'Escape') closePublisher();
  });
  document.getElementById('achievementAccent')?.addEventListener('input', updateAchievementPublisher_);
  ['achievementTimeframe', 'achievementTemplate', 'achievementAspect', 'achievementStyle', 'achievementPrivate'].forEach(id => document.getElementById(id)?.addEventListener('change', updateAchievementPublisher_));
  document.getElementById('copyAchievementCaption')?.addEventListener('click', async () => {
    const caption = document.getElementById('achievementCaption')?.textContent || '';
    if (!await copyText_(caption)) return;
    const button = document.getElementById('copyAchievementCaption');
    if (button) button.innerHTML = '<i class="fas fa-check" aria-hidden="true"></i> Copied';
    setTimeout(() => { if (button) button.innerHTML = '<i class="fas fa-copy" aria-hidden="true"></i> Copy caption'; }, 1500);
  });
  document.getElementById('exportAchievementPng')?.addEventListener('click', async () => {
    const blob = await renderAchievementPng_();
    if (blob) downloadAchievement_(blob);
  });
  document.getElementById('shareAchievementImage')?.addEventListener('click', async () => {
    const blob = await renderAchievementPng_();
    if (!blob) return;
    const file = new File([blob], 'tccards-achievement.png', { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ title: 'My tccards achievement', text: document.getElementById('achievementCaption')?.textContent || '', files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
    }
    downloadAchievement_(blob);
  });
}

async function copyText_(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (_) {}
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch (_) {}
  field.remove();
  return copied;
}

function shareSummary_(stats, timeframe) {
  const label = { today: 'Today', week: 'This week', '30days': 'Last 30 days', all: 'All time' }[timeframe] || 'Last 30 days';
  if (timeframe === 'all') {
    const visits = Math.max(0, Number(stats.visits) || 0);
    const clicks = Math.max(0, Number(stats.link_clicks) || 0);
    return {
      label, visits, clicks, allTime: true, available: true,
      top: stats.top_links?.[0]?.label || '',
      topActivity: clicks >= visits ? 'Link clicks' : 'Profile visits',
      topValue: Math.max(clicks, visits),
      bestDay: null
    };
  }
  const totals = { visits: 0, clicks: 0 };
  const rows = Array.isArray(stats.daily) ? stats.daily : [];
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const start = new Date(now);
  if (timeframe === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  else start.setDate(start.getDate() - 29);
  let bestDay = null;
  for (const row of rows) {
    const date = new Date(`${String(row.date || '').slice(0, 10)}T00:00:00`);
    if (Number.isNaN(date.getTime()) || date < start || date > now) continue;
    if (timeframe === 'today' && date.getTime() !== now.getTime()) continue;
    const visits = Math.max(0, Number(row.visits) || 0);
    const clicks = Math.max(0, Number(row.linkClicks ?? row.link_clicks) || 0);
    totals.visits += visits;
    totals.clicks += clicks;
    if (!bestDay || visits + clicks > bestDay.visits + bestDay.clicks) bestDay = { date: row.date, visits, clicks };
  }
  if (!rows.length && timeframe === 'week' && Array.isArray(stats.weekly)) {
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const key = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(weekStart.getDate()).padStart(2, '0')}`;
    const week = stats.weekly.find(item => String(item.weekStart || '').slice(0, 10) === key);
    if (week) {
      totals.visits = Math.max(0, Number(week.visits) || 0);
      totals.clicks = Math.max(0, Number(week.linkClicks ?? week.link_clicks) || 0);
      const topActivity = totals.clicks >= totals.visits ? 'Link clicks' : 'Profile visits';
      return { label, ...totals, allTime: false, available: true, top: '', topActivity, topValue: Math.max(totals.clicks, totals.visits), bestDay: null };
    }
  }
  const topActivity = totals.clicks >= totals.visits ? 'Link clicks' : 'Profile visits';
  return { label, ...totals, allTime: false, available: rows.length > 0, top: '', topActivity, topValue: Math.max(totals.clicks, totals.visits), bestDay };
}

function networkingScore_(stats) {
  const contacts = stats.contact_actions || {};
  return Math.max(0,
    (Number(stats.visits) || 0) +
    (Number(stats.link_clicks) || 0) * 2 +
    (Number(stats.saves) || 0) * 5 +
    (Number(stats.shares) || 0) * 5 +
    (Number(stats.copies) || 0) * 2 +
    ((Number(contacts.phone) || 0) + (Number(contacts.email) || 0) + (Number(contacts.location) || 0)) * 4
  );
}

function networkingTier_(score) {
  const tiers = [
    { name: 'Newcomer', min: 0, next: 40 },
    { name: 'Connector', min: 40, next: 120 },
    { name: 'Community Builder', min: 120, next: 300 },
    { name: 'Networker', min: 300, next: 700 },
    { name: 'Super Connector', min: 700, next: null }
  ];
  const current = [...tiers].reverse().find(tier => score >= tier.min) || tiers[0];
  const progress = current.next ? Math.min(1, Math.max(0, (score - current.min) / (current.next - current.min))) : 1;
  return { ...current, progress, remaining: current.next ? Math.max(0, current.next - score) : 0 };
}

function renderNetworkingProgress_(stats) {
  const panel = document.getElementById('analyticsProgressPanel');
  if (!panel) return;
  const contacts = stats.contact_actions || {};
  const metrics = {
    visits: Math.max(0, Number(stats.visits) || 0),
    clicks: Math.max(0, Number(stats.link_clicks) || 0),
    saves: Math.max(0, Number(stats.saves) || 0),
    shares: Math.max(0, Number(stats.shares) || 0),
    contactActions: (Number(contacts.phone) || 0) + (Number(contacts.email) || 0) + (Number(contacts.location) || 0),
    copies: Math.max(0, Number(stats.copies) || 0)
  };
  const score = networkingScore_(stats);
  const tier = networkingTier_(score);
  const conversion = metrics.visits ? (metrics.clicks / metrics.visits) * 100 : 0;
  const badges = [
    { name: 'First impressions', icon: 'fa-eye', value: metrics.visits, goal: 25, label: 'profile visits' },
    { name: 'Link magnet', icon: 'fa-arrow-pointer', value: metrics.clicks, goal: 10, label: 'link clicks' },
    { name: 'Contact ready', icon: 'fa-address-card', value: metrics.saves, goal: 5, label: 'contact saves' },
    { name: 'Community builder', icon: 'fa-share-nodes', value: metrics.shares, goal: 5, label: 'shares' }
  ];
  const peak = (Array.isArray(stats.daily) ? stats.daily : []).reduce((best, day) => {
    const total = (Number(day.visits) || 0) + (Number(day.linkClicks ?? day.link_clicks) || 0);
    return total > (best?.total || 0) ? { date: day.date, total } : best;
  }, null);
  const peakDate = peak?.date ? new Date(`${String(peak.date).slice(0, 10)}T00:00:00`) : null;
  const peakLabel = peakDate && !Number.isNaN(peakDate.getTime()) ? peakDate.toLocaleDateString('en', { day: 'numeric', month: 'short' }) : 'No peak yet';
  const format = value => Math.max(0, Number(value) || 0).toLocaleString();

  panel.innerHTML = `<div class="analytics-score-header"><div><p class="analytics-eyebrow">Client-side progress</p><h3>Networking score</h3><p>Visits, clicks, saves, shares, copies, and contact actions contribute.</p></div><div class="analytics-score-value"><strong>${format(score)}</strong><span>points</span></div></div>
    <div class="analytics-tier-line"><span>Current tier <strong>${escapeHtml_(tier.name)}</strong></span><span>${tier.next ? `${format(tier.remaining)} points to ${escapeHtml_(networkingTier_(tier.next).name)}` : 'Top tier reached'}</span></div>
    <div class="analytics-score-track" role="progressbar" aria-label="Progress to next networking tier" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(tier.progress * 100)}"><i style="width:${Math.round(tier.progress * 100)}%"></i></div>
    <div class="analytics-micro-row"><span class="analytics-micro-chip"><i class="fas fa-arrow-trend-up" aria-hidden="true"></i> Link conversion <strong>${conversion.toFixed(1)}%</strong></span><span class="analytics-micro-chip"><i class="fas fa-calendar-day" aria-hidden="true"></i> Best recent day <strong>${escapeHtml_(peakLabel)}</strong>${peak ? ` · ${format(peak.total)} actions` : ''}</span></div>
    <div class="analytics-badges-heading"><h4>Achievement badges</h4><span>Progress from your existing stats</span></div>
    <div class="analytics-badge-strip">${badges.map(badge => {
      const complete = badge.value >= badge.goal;
      const progress = Math.min(100, Math.round((badge.value / badge.goal) * 100));
      return `<article class="analytics-badge${complete ? ' is-unlocked' : ''}" aria-label="${escapeHtml_(badge.name)}: ${format(badge.value)} of ${format(badge.goal)} ${escapeHtml_(badge.label)}"><span class="analytics-badge-icon"><i class="fas ${badge.icon}" aria-hidden="true"></i></span><span class="analytics-badge-copy"><strong>${escapeHtml_(badge.name)}</strong><small>${complete ? 'Unlocked' : `${format(badge.value)} / ${format(badge.goal)} ${escapeHtml_(badge.label)}`}</small><i class="analytics-badge-track" aria-hidden="true"><b style="width:${progress}%"></b></i></span></article>`;
    }).join('')}</div>
    <p class="analytics-goal-hint" id="analyticsGoalHint" aria-live="polite"></p>`;

  const incomplete = badges.filter(badge => badge.value < badge.goal).sort((a, b) => (a.value / a.goal) - (b.value / b.goal));
  const hints = [
    incomplete.length ? `${format(Math.max(0, incomplete[0].goal - incomplete[0].value))} more ${incomplete[0].label} unlocks ${incomplete[0].name}.` : 'Every badge is unlocked. Keep your network growing.',
    metrics.contactActions + metrics.copies ? `${format(metrics.contactActions + metrics.copies)} direct contact actions so far.` : 'A clear contact link can help turn visits into conversations.',
    `Your current link conversion is ${conversion.toFixed(1)}%.`
  ];
  let hintIndex = 0;
  const hintNode = document.getElementById('analyticsGoalHint');
  const showHint = () => { if (hintNode) hintNode.textContent = hints[hintIndex % hints.length]; hintIndex += 1; };
  showHint();
  if (goalHintTimer) clearInterval(goalHintTimer);
  goalHintTimer = setInterval(() => {
    if (!document.getElementById('analyticsGoalHint')) {
      clearInterval(goalHintTimer);
      goalHintTimer = null;
      return;
    }
    showHint();
  }, 5000);
}

function updateAchievementPublisher_() {
  if (!currentAnalyticsStats) return;
  const timeframe = document.getElementById('achievementTimeframe')?.value || '30days';
  const template = document.getElementById('achievementTemplate')?.value || 'minimal';
  const aspect = document.getElementById('achievementAspect')?.value || 'square';
  const privateMode = document.getElementById('achievementPrivate')?.checked || false;
  const summary = shareSummary_(currentAnalyticsStats, timeframe);
  const tier = networkingTier_(networkingScore_(currentAnalyticsStats));
  const styleMode = document.getElementById('achievementStyle')?.value || 'profile';
  const accentInput = document.getElementById('achievementAccent');
  if (accentInput) accentInput.disabled = styleMode !== 'custom';
  const lead = !summary.available
    ? 'Daily totals are not available in the current analytics data.'
    : summary.top
      ? `Top link: ${summary.top}.`
      : summary.topValue
        ? `${summary.topActivity} led with ${summary.topValue.toLocaleString()}.`
        : 'No tracked activity yet.';
  const caption = privateMode
    ? `I reached ${tier.name} tier on tccards. ${summary.label} progress, one card at a time.`
    : summary.available
      ? `${summary.label} on tccards: ${summary.visits.toLocaleString()} profile visits and ${summary.clicks.toLocaleString()} link clicks. ${lead} ${tier.name} tier.`
      : `${summary.label} on tccards. ${lead} ${tier.name} tier.`;
  const captionNode = document.getElementById('achievementCaption');
  if (captionNode) captionNode.textContent = caption;
  const preview = document.getElementById('achievementPreview');
  if (preview) preview.innerHTML = buildAchievementSvg_(summary, tier, template, aspect, privateMode, styleMode, accentInput?.value);
}

function getProfileAchievementStyle_() {
  const { base = '', accent = '' } = parseStyleParams(state.profileData?.style || '');
  const theme = /\/light\s*$/i.test(base) ? 'light' : 'dark';
  const backgroundColors = /^url\(/i.test(base) ? [] : (base.match(/#[\da-f]{3}(?:[\da-f]{3})?\b/gi) || []);
  return { theme, accent: accent || backgroundColors[0] || '#38bdf8', backgroundColors };
}

function blendHex_(source, target, targetWeight) {
  const normalize = color => {
    const raw = String(color || '').replace('#', '');
    const full = raw.length === 3 ? raw.split('').map(char => char + char).join('') : raw;
    return /^[\da-f]{6}$/i.test(full) ? full : '38bdf8';
  };
  const from = normalize(source);
  const to = normalize(target);
  const channels = [0, 2, 4].map(index => {
    const start = parseInt(from.slice(index, index + 2), 16);
    const end = parseInt(to.slice(index, index + 2), 16);
    return Math.round(start * (1 - targetWeight) + end * targetWeight).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

function achievementPalette_(styleMode, customAccent) {
  const profileStyle = getProfileAchievementStyle_();
  const theme = styleMode === 'profile' ? profileStyle.theme : styleMode === 'light' ? 'light' : 'dark';
  const neutral = theme === 'light' ? '#f8fafc' : '#0a1422';
  const isProfileGradient = styleMode === 'profile' && profileStyle.backgroundColors.length > 1;
  const sourceStart = isProfileGradient ? profileStyle.backgroundColors[0] : neutral;
  const sourceEnd = isProfileGradient ? profileStyle.backgroundColors.at(-1) : (theme === 'light' ? '#eaf0f6' : '#101c2c');
  const backgroundStart = blendHex_(sourceStart, neutral, isProfileGradient ? .82 : 0);
  const backgroundEnd = blendHex_(sourceEnd, neutral, isProfileGradient ? .76 : 0);
  const accent = styleMode === 'profile'
    ? profileStyle.accent
    : styleMode === 'custom' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(customAccent || '')
      ? customAccent
      : '#38bdf8';
  return {
    theme,
    backgroundStart,
    backgroundEnd,
    surface: theme === 'light' ? '#ffffff' : blendHex_(backgroundEnd, accent, .12),
    surfaceAlt: theme === 'light' ? '#eef3f8' : '#142438',
    border: theme === 'light' ? '#d6dce2' : '#263d55',
    text: theme === 'light' ? '#172033' : '#f8fafc',
    detail: theme === 'light' ? '#334155' : '#d9e6f5',
    muted: theme === 'light' ? '#526174' : '#a8b8cc',
    accent,
    accentSoft: blendHex_(accent, theme === 'light' ? '#ffffff' : '#f8fafc', .28),
    barBackground: theme === 'light' ? '#dbe3ec' : '#263449'
  };
}

function buildAchievementSvg_(summary, tier, template, aspect, privateMode, styleMode = 'profile', customAccent = '') {
  const story = aspect === 'story';
  const width = 600, height = story ? 1067 : 600;
  const palette = achievementPalette_(styleMode, customAccent);
  const safeTier = escapeHtml_(tier.name);
  const titleByTemplate = { minimal: 'Networking progress', bento: 'Your connection recap', peak: summary.allTime ? 'Networking high point' : 'Best recent day', badge: 'Achievement unlocked' };
  const title = titleByTemplate[template] || titleByTemplate.minimal;
  const titleY = story ? 300 : 190;
  const tierY = story ? 480 : 310;
  const summaryY = story ? 620 : 390;
  const barY = story
    ? (template === 'bento' ? 850 : 835)
    : (template === 'bento' ? 500 : 480);
  const footerY = height - 42;
  const exact = privateMode
    ? `<text x="48" y="${summaryY}" fill="${palette.accentSoft}" font-size="${story ? 24 : 18}">Sharing tier / rank only</text>`
    : summary.available
      ? `<text x="48" y="${summaryY}" fill="${palette.detail}" font-size="${story ? 27 : 22}">${summary.visits.toLocaleString()} profile visits</text><text x="48" y="${summaryY + (story ? 46 : 34)}" fill="${palette.detail}" font-size="${story ? 27 : 22}">${summary.clicks.toLocaleString()} link clicks</text>`
      : `<text x="48" y="${summaryY}" fill="${palette.detail}" font-size="${story ? 23 : 18}">No daily totals available for this period</text>`;
  const peakValue = summary.allTime ? summary.topValue : summary.bestDay ? summary.bestDay.visits + summary.bestDay.clicks : summary.topValue;
  const peakMetricLabel = summary.allTime ? summary.topActivity : 'Visits + link clicks';
  const peakVisits = summary.bestDay && !summary.allTime ? summary.bestDay.visits : summary.visits;
  const peakClicks = summary.bestDay && !summary.allTime ? summary.bestDay.clicks : summary.clicks;
  const peakCount = privateMode || !summary.available ? '' : `<text x="48" y="${summaryY + (story ? 78 : 70)}" fill="${palette.text}" font-size="${story ? 62 : 48}" font-weight="700">${peakValue.toLocaleString()}</text><text x="48" y="${summaryY + (story ? 116 : 104)}" fill="${palette.muted}" font-size="${story ? 23 : 17}">${escapeHtml_(peakMetricLabel)}</text><text x="48" y="${summaryY + (story ? 160 : 140)}" fill="${palette.detail}" font-size="${story ? 20 : 16}">${peakVisits.toLocaleString()} visits · ${peakClicks.toLocaleString()} clicks</text>`;
  const bentoCards = template === 'bento'
    ? (() => {
      const cardY = story ? 650 : 350;
      const cardHeight = story ? 150 : 120;
      const labelY = story ? 692 : 385;
      const valueY = story ? 755 : 435;
      const visitValue = privateMode ? 'Tier only' : summary.visits.toLocaleString();
      const clickValue = privateMode ? 'Tier only' : summary.clicks.toLocaleString();
      const visitFont = visitValue.length > 8 ? (story ? 34 : 28) : (story ? 48 : 38);
      const clickFont = clickValue.length > 8 ? (story ? 34 : 28) : (story ? 48 : 38);
      const unavailable = !privateMode && !summary.available;
      return `<rect x="40" y="${cardY}" width="250" height="${cardHeight}" rx="22" fill="${palette.surfaceAlt}" stroke="${palette.border}"/><rect x="310" y="${cardY}" width="250" height="${cardHeight}" rx="22" fill="${palette.surfaceAlt}" stroke="${palette.border}"/><text x="64" y="${labelY}" fill="${palette.muted}" font-size="${story ? 19 : 16}">PROFILE VISITS</text><text x="64" y="${valueY}" fill="${palette.text}" font-size="${visitFont}" font-weight="700">${unavailable ? 'No data' : escapeHtml_(visitValue)}</text><text x="334" y="${labelY}" fill="${palette.muted}" font-size="${story ? 19 : 16}">LINK CLICKS</text><text x="334" y="${valueY}" fill="${palette.text}" font-size="${clickFont}" font-weight="700">${unavailable ? 'No data' : escapeHtml_(clickValue)}</text>`;
    })() : '';
  const peakLine = privateMode
    ? 'Tier milestone'
    : summary.bestDay
    ? `Best day · ${new Date(`${String(summary.bestDay.date).slice(0, 10)}T00:00:00`).toLocaleDateString('en', { day: 'numeric', month: 'short' })}`
    : `Top activity · ${summary.topActivity}`;
  const peakMark = template === 'peak' ? `<circle cx="${story ? 500 : 490}" cy="${story ? 170 : 104}" r="${story ? 64 : 54}" fill="${palette.surfaceAlt}" stroke="${palette.accent}" stroke-width="3"/><text x="${story ? 500 : 490}" y="${story ? 190 : 121}" text-anchor="middle" fill="${palette.accentSoft}" font-size="${story ? 58 : 52}">✦</text>` : '';
  const badgeMark = template === 'badge' ? `<circle cx="300" cy="${story ? 760 : 420}" r="${story ? 108 : 62}" fill="${palette.surfaceAlt}" stroke="${palette.accent}" stroke-width="3"/><circle cx="300" cy="${story ? 760 : 420}" r="${story ? 84 : 47}" fill="none" stroke="${palette.accentSoft}" stroke-width="3"/><text x="300" y="${story ? 780 : 438}" text-anchor="middle" fill="${palette.accentSoft}" font-size="${story ? 72 : 52}">✦</text>${privateMode ? '' : summary.available ? `<text x="300" y="${story ? 910 : 515}" text-anchor="middle" fill="${palette.detail}" font-size="${story ? 20 : 17}">${summary.visits.toLocaleString()} visits · ${summary.clicks.toLocaleString()} clicks</text>` : `<text x="300" y="${story ? 910 : 515}" text-anchor="middle" fill="${palette.detail}" font-size="${story ? 20 : 17}">No period totals</text>`}` : '';
  const backgroundAccent = `<circle cx="${story ? 520 : 520}" cy="${story ? 180 : 80}" r="${story ? 155 : 130}" fill="${palette.accent}" opacity="${palette.theme === 'light' ? '.08' : '.15'}"/>`;
  const progress = template === 'badge' || template === 'peak' || privateMode ? '' : `<rect x="48" y="${barY}" width="504" height="${story ? 16 : 12}" rx="${story ? 8 : 6}" fill="${palette.barBackground}"/><rect x="48" y="${barY}" width="${Math.max(story ? 16 : 12, 504 * tier.progress)}" height="${story ? 16 : 12}" rx="${story ? 8 : 6}" fill="url(#a)"/><text x="48" y="${barY + (story ? 46 : 38)}" fill="${palette.detail}" font-size="${story ? 20 : 16}">${Math.round(tier.progress * 100)}% to next tier</text>`;
  const content = template === 'bento'
    ? bentoCards
    : template === 'peak'
      ? `${peakMark}<text x="48" y="${summaryY}" fill="${palette.accentSoft}" font-size="${story ? 23 : 18}">${escapeHtml_(peakLine)}</text>${peakCount}`
      : template === 'badge'
        ? badgeMark
        : exact;
  const tierSize = story ? (tier.name.length > 14 ? 54 : 66) : (tier.name.length > 14 ? 40 : 48);
  const footerPrivacy = privateMode ? 'Tier share · exact stats hidden' : 'Built from your profile activity';
  const titleSize = story ? 44 : 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml_(title)}: ${safeTier} tier"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${palette.backgroundStart}"/><stop offset="1" stop-color="${palette.backgroundEnd}"/></linearGradient><linearGradient id="a" x1="0" x2="1"><stop stop-color="${palette.accent}"/><stop offset="1" stop-color="${palette.accentSoft}"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#g)"/>${backgroundAccent}<g font-family="Inter,Arial,sans-serif"><text x="48" y="${story ? 125 : 76}" fill="${palette.accent}" font-size="${story ? 20 : 16}" font-weight="700" letter-spacing="2">TOTAL CONNECT</text><text x="48" y="${titleY}" fill="${palette.text}" font-size="${titleSize}" font-weight="700">${escapeHtml_(title)}</text><text x="48" y="${titleY + (story ? 54 : 42)}" fill="${palette.muted}" font-size="${story ? 22 : 17}">${escapeHtml_(summary.label.toUpperCase())}</text><text x="48" y="${tierY}" fill="${palette.text}" font-size="${tierSize}" font-weight="700">${safeTier}</text>${content}${progress}<text x="48" y="${footerY}" fill="${palette.muted}" font-size="${story ? 17 : 15}">${footerPrivacy}</text><text x="552" y="${footerY}" text-anchor="end" fill="${palette.accent}" font-size="${story ? 17 : 15}">tccards.tn</text></g></svg>`;
}

async function renderAchievementPng_() {
  const svg = document.getElementById('achievementPreview')?.querySelector('svg');
  if (!svg) return null;
  const source = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = image.width * 2; canvas.height = image.height * 2;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

function downloadAchievement_(blob) {
  if (!blob) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = 'tccards-achievement.png';
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function fetchAndRenderAnalytics_() {
  const loader = document.getElementById('analyticsLoader');
  const content = document.getElementById('analyticsContent');
  const refreshBtn = document.getElementById('refreshAnalyticsBtn');
  const buttonText = refreshBtn?.querySelector('span');
  if (!loader || !content) return;

  try {
    if (refreshBtn) refreshBtn.disabled = true;
    if (buttonText) buttonText.textContent = 'Refreshing';
    
    loader.classList.remove('hidden');
    content.classList.add('hidden');

    const response = await fetch(CONFIG.googleEditUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'getAnalytics', token: state.currentUser?.sessionToken })
    });
    if (!response.ok) throw new Error(`Analytics request failed (${response.status})`);
    const result = await response.json();
    if (result.status !== 'success' || !result.data) throw new Error(result.message || 'Failed to load analytics data');

    // Save to session storage
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(result.data));
    } catch (_) {}

    renderAnalyticsData_(result.data);
    loader.classList.add('hidden');
    content.classList.remove('hidden');
  } catch (error) {
    console.error('Analytics Error:', error);
    const message = error.message === 'SESSION_EXPIRED'
      ? 'Your session expired. Sign in again to view analytics.'
      : 'We couldn’t load your analytics. Try refreshing.';
      
    loader.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700/70 bg-slate-900/70 p-5"><p class="text-sm text-rose-300"><i class="fas fa-circle-exclamation mr-2" aria-hidden="true"></i>${message}</p><button type="button" id="retryAnalyticsBtn" class="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/5">Try again</button></div>`;
    loader.classList.remove('hidden', 'animate-pulse');
    document.getElementById('retryAnalyticsBtn')?.addEventListener('click', fetchAndRenderAnalytics_);
  } finally {
    if (refreshBtn) refreshBtn.disabled = false;
    if (buttonText) buttonText.textContent = 'Refresh';
  }
}

function renderAnalyticsData_(stats) {
  currentAnalyticsStats = stats;
  const format = value => (Number(value) || 0).toLocaleString();
  const contacts = stats.contact_actions || {};
  const values = {
    totalVisits: stats.visits,
    totalLinkClicks: stats.link_clicks,
    totalSaves: stats.saves,
    totalShares: stats.shares,
    totalCopies: stats.copies,
    contactPhoneCount: contacts.phone,
    contactEmailCount: contacts.email,
    contactLocationCount: contacts.location
  };
  Object.entries(values).forEach(([id, value]) => {
    const target = document.getElementById(id);
    if (target) target.textContent = format(value);
  });

  renderNetworkingProgress_(stats);
  updateAchievementPublisher_();

  renderPopularLinks_(stats.top_links, format);
  if (Array.isArray(stats.daily) && stats.daily.length) renderDailyChart_(stats.daily, format);
  else renderWeeklyFallback_(stats.weekly, format);

  const updatedAt = document.getElementById('analyticsUpdatedAt');
  const date = stats.updated_at ? new Date(stats.updated_at) : null;
  if (updatedAt) updatedAt.textContent = date && !Number.isNaN(date.getTime()) ? `Updated ${date.toLocaleString()}` : '';
}

function renderPopularLinks_(links, format) {
  const container = document.getElementById('topLinksList');
  if (!container) return;
  const items = Array.isArray(links) ? links : [];
  if (!items.length) {
    container.innerHTML = '<div class="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-500">Link activity will appear here as people explore your profile.</div>';
    return;
  }

  const max = Math.max(1, ...items.map(item => Number(item.count) || 0));
  container.innerHTML = items.map((item, index) => {
    const count = Math.max(0, Number(item.count) || 0);
    const width = Math.max(count ? 6 : 0, Math.round((count / max) * 100));
    const label = escapeHtml_(item.label || 'Link');
    return `<div><div class="mb-2 flex items-center justify-between gap-3"><span class="flex min-w-0 items-center gap-2 text-sm text-slate-200"><span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[.05] text-[10px] font-semibold text-slate-400">${index + 1}</span><span class="truncate" title="${label}">${label}</span></span><span class="shrink-0 text-xs font-medium text-slate-400">${format(count)}</span></div><div class="h-1.5 overflow-hidden rounded-full bg-slate-800"><div class="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-300" style="width:${width}%"></div></div></div>`;
  }).join('');
}

function renderDailyChart_(days, format) {
  const heading = document.getElementById('analyticsDailyHeading');
  const description = heading?.nextElementSibling;
  const chart = document.getElementById('analyticsDailyChart');
  if (!chart) return;
  if (heading) heading.textContent = 'Daily activity';
  if (description) description.textContent = 'Visits and link clicks · last 30 days';
  chart.setAttribute('aria-label', 'Daily profile visits and link clicks for the last 30 days');
  const sourceDays = Array.isArray(days) ? days : [];
  const dataByDay = new Map(sourceDays.map(day => [String(day.date || '').slice(0, 10), day]));
  const dateKeys = [...dataByDay.keys()].filter(key => /^\d{4}-\d{2}-\d{2}$/.test(key)).sort();
  const latestKey = dateKeys[dateKeys.length - 1];
  const endDate = latestKey ? new Date(`${latestKey}T00:00:00`) : new Date();
  endDate.setHours(0, 0, 0, 0);
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const normalized = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(endDate);
    date.setDate(date.getDate() - (29 - index));
    const key = dateKey(date);
    const source = dataByDay.get(key) || {};
    return {
      date: key,
      visits: Math.max(0, Number(source.visits) || 0),
      clicks: Math.max(0, Number(source.linkClicks ?? source.link_clicks) || 0)
    };
  });

  const activeDays = normalized.filter(day => day.visits || day.clicks);
  const peakDay = activeDays.reduce((peak, day) => {
    if (!peak || day.visits + day.clicks >= peak.visits + peak.clicks) return day;
    return peak;
  }, null);
  const peakDate = document.getElementById('analyticsPeakDate');
  if (peakDate && peakDay) {
    const date = new Date(`${peakDay.date}T00:00:00`);
    const label = Number.isNaN(date.getTime()) ? peakDay.date : date.toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
    peakDate.innerHTML = `<span class="font-medium text-slate-300">Peak</span><strong class="font-semibold text-slate-100">${escapeHtml_(label)}</strong><span class="hidden sm:inline text-sky-300">${format(peakDay.visits)} visits</span><span class="hidden sm:inline text-emerald-300">${format(peakDay.clicks)} clicks</span>`;
  } else if (peakDate) {
    peakDate.textContent = '';
  }

  const width = 360;
  const height = 156;
  const left = 12;
  const right = 8;
  const top = 10;
  const bottom = 128;
  const xStep = (width - left - right) / (normalized.length - 1);
  const peak = Math.max(1, ...normalized.flatMap(day => [day.visits, day.clicks]));
  const yFor = value => bottom - ((value / peak) * (bottom - top));
  const visitPoints = normalized.map((day, index) => ({ x: left + xStep * index, y: yFor(day.visits), day, index }));
  const clickPoints = normalized.map((day, index) => ({ x: left + xStep * index, y: yFor(day.clicks), day, index }));
  const pathFor = points => points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const areaFor = points => `${pathFor(points)} L${points[points.length - 1].x.toFixed(1)},${bottom} L${points[0].x.toFixed(1)},${bottom} Z`;
  const guides = [0, 0.5, 1].map(ratio => {
    const y = bottom - ratio * (bottom - top);
    return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="currentColor" stroke-opacity=".12" stroke-dasharray="3 5" />`;
  }).join('');
  const dateLabel = day => {
    const date = new Date(`${day.date}T00:00:00`);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en', { day: 'numeric', month: 'short' });
  };
  const labelIndices = new Set([0, 7, 14, 21, 29]);
  const labels = normalized.map((day, index) => {
    if (!labelIndices.has(index)) return '';
    const x = left + xStep * index;
    const anchor = index === 0 ? 'start' : index === normalized.length - 1 ? 'end' : 'middle';
    return `<text x="${x.toFixed(1)}" y="150" text-anchor="${anchor}" fill="currentColor" fill-opacity=".6" font-size="9">${escapeHtml_(dateLabel(day))}</text>`;
  }).join('');
  const pointsFor = (points, color, series) => points.map(point => {
    const value = series === 'visits' ? point.day.visits : point.day.clicks;
    const title = `${dateLabel(point.day)}: ${format(value)} ${series === 'visits' ? 'visits' : 'link clicks'}`;
    return `<g class="analytics-chart-point" data-day-index="${point.index}" data-series="${series}" role="button" tabindex="0" aria-pressed="false" aria-describedby="analyticsChartTooltip" aria-label="${escapeHtml_(title)}"><circle class="analytics-chart-hit" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="5" fill="#fff" fill-opacity=".01"/><circle class="analytics-chart-dot" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="2.8" fill="${color}"/></g>`;
  }).join('');

  chart.innerHTML = `<div class="analytics-chart-stage relative w-full"><svg class="block h-36 w-full overflow-visible text-slate-400 sm:h-44" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Daily activity for the last 30 days. Focus or point to a node for details.">
    <defs><linearGradient id="analyticsVisitFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".22"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></linearGradient></defs>
    ${guides}
    <path d="${areaFor(visitPoints)}" fill="url(#analyticsVisitFill)" />
    <path d="${pathFor(visitPoints)}" fill="none" stroke="#38bdf8" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" />
    <path d="${pathFor(clickPoints)}" fill="none" stroke="#34d399" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" />
    ${pointsFor(visitPoints, '#38bdf8', 'visits')}
    ${pointsFor(clickPoints, '#34d399', 'clicks')}
    ${labels}
  </svg><div id="analyticsChartTooltip" class="analytics-chart-tooltip" role="tooltip" hidden></div></div>`;
  bindActivityPointInteractions_(chart, normalized, width, height, format, dateLabel);
}

function renderWeeklyFallback_(weeks, format) {
  const heading = document.getElementById('analyticsDailyHeading');
  const description = heading?.nextElementSibling;
  const chart = document.getElementById('analyticsDailyChart');
  if (!chart) return;
  if (heading) heading.textContent = 'Weekly activity';
  if (description) description.textContent = 'Visits and link clicks · latest 12 weeks';
  chart.setAttribute('aria-label', 'Weekly profile visits and link clicks');

  const sourceWeeks = Array.isArray(weeks) ? weeks : [];
  const dataByWeek = new Map(sourceWeeks.map(week => [String(week.weekStart || '').slice(0, 10), week]));
  const currentWeek = new Date();
  currentWeek.setHours(0, 0, 0, 0);
  currentWeek.setDate(currentWeek.getDate() - ((currentWeek.getDay() + 6) % 7));
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const weeksToShow = Array.from({ length: 12 }, (_, index) => {
    const start = new Date(currentWeek);
    start.setDate(start.getDate() - ((11 - index) * 7));
    const key = dateKey(start);
    const source = dataByWeek.get(key) || {};
    return {
      date: key,
      visits: Math.max(0, Number(source.visits) || 0),
      clicks: Math.max(0, Number(source.linkClicks ?? source.link_clicks) || 0)
    };
  });

  const peakDay = weeksToShow.reduce((peak, week) =>
    week.visits + week.clicks >= peak.visits + peak.clicks ? week : peak
  );
  const peakCaption = document.getElementById('analyticsPeakDate');
  if (peakCaption && weeksToShow.some(week => week.visits || week.clicks)) {
    const date = new Date(`${peakDay.date}T00:00:00`);
    const label = Number.isNaN(date.getTime()) ? peakDay.date : date.toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
    peakCaption.innerHTML = `
    <div class="inline-flex flex-col gap-1 text-sm leading-snug">
  <span class="text-xs font-medium uppercase tracking-wider opacity-60">Peak week:</span>
  <strong class="font-semibold">${escapeHtml_(label)}</strong>
  <div class="flex items-center gap-1.5 opacity-85">
    <span class="opacity-50">•</span>
    <span><strong class="font-semibold tabular-nums">${format(peakDay.visits)}</strong> visits</span>
  </div>
  <div class="flex items-center gap-1.5 opacity-85">
    <span class="opacity-50">•</span>
    <span><strong class="font-semibold tabular-nums">${format(peakDay.clicks)}</strong> clicks</span>
  </div>
</div>
`;
  } else if (peakCaption) {
    peakCaption.textContent = '';
  }

  const width = 360;
  const height = 156;
  const left = 32;
  const right = 8;
  const top = 10;
  const bottom = 128;
  const xStep = (width - left - right) / (weeksToShow.length - 1);
  const peak = Math.max(1, ...weeksToShow.flatMap(week => [week.visits, week.clicks]));
  const yFor = value => bottom - ((value / peak) * (bottom - top));
  const visitPoints = weeksToShow.map((week, index) => ({ x: left + xStep * index, y: yFor(week.visits), week, index }));
  const clickPoints = weeksToShow.map((week, index) => ({ x: left + xStep * index, y: yFor(week.clicks), week, index }));
  const pathFor = points => points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const areaFor = points => `${pathFor(points)} L${points[points.length - 1].x.toFixed(1)},${bottom} L${points[0].x.toFixed(1)},${bottom} Z`;
  const guides = [0, 0.5, 1].map(ratio => {
    const y = bottom - ratio * (bottom - top);
    return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="currentColor" stroke-opacity=".12" stroke-dasharray="3 5" />`;
  }).join('');
  const dateLabel = week => {
    const date = new Date(`${week.date}T00:00:00`);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en', { day: 'numeric', month: 'short' });
  };
  const labelIndices = new Set([0, 3, 6, 9, 11]);
  const labels = weeksToShow.map((week, index) => {
    if (!labelIndices.has(index)) return '';
    const x = left + xStep * index;
    const anchor = index === 0 ? 'start' : index === weeksToShow.length - 1 ? 'end' : 'middle';
    return `<text x="${x.toFixed(1)}" y="150" text-anchor="${anchor}" fill="currentColor" fill-opacity=".6" font-size="10">${escapeHtml_(dateLabel(week))}</text>`;
  }).join('');
  const pointsFor = (points, color, series) => points.map(point => {
    const value = series === 'visits' ? point.week.visits : point.week.clicks;
    const title = `${dateLabel(point.week)}: ${format(value)} ${series === 'visits' ? 'visits' : 'link clicks'}`;
    return `<g class="analytics-chart-point" data-day-index="${point.index}" data-series="${series}" role="button" tabindex="0" aria-pressed="false" aria-describedby="analyticsChartTooltip" aria-label="${escapeHtml_(title)}"><circle class="analytics-chart-hit" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="8" fill="#fff" fill-opacity=".01"/><circle class="analytics-chart-dot" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="3.5" fill="${color}"/></g>`;
  }).join('');

  chart.innerHTML = `<div class="analytics-chart-stage relative w-full"><svg class="block h-36 w-full overflow-visible text-slate-400 sm:h-44" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Weekly activity. Focus or point to a node for details.">
    <defs><linearGradient id="analyticsVisitFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".22"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></linearGradient></defs>
    ${guides}
    <path d="${areaFor(visitPoints)}" fill="url(#analyticsVisitFill)" />
    <path d="${pathFor(visitPoints)}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
    <path d="${pathFor(clickPoints)}" fill="none" stroke="#34d399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
    ${pointsFor(visitPoints, '#38bdf8', 'visits')}
    ${pointsFor(clickPoints, '#34d399', 'clicks')}
    ${labels}
  </svg><div id="analyticsChartTooltip" class="analytics-chart-tooltip" role="tooltip" hidden></div></div>`;
  bindActivityPointInteractions_(chart, weeksToShow, width, height, format, dateLabel);
}

function bindActivityPointInteractions_(chart, days, viewWidth, viewHeight, format, dateLabel) {
  const stage = chart.querySelector('.analytics-chart-stage');
  const svg = stage?.querySelector('svg');
  const tooltip = stage?.querySelector('.analytics-chart-tooltip');
  const points = [...(stage?.querySelectorAll('.analytics-chart-point') || [])];
  if (!stage || !svg || !tooltip || !points.length) return;

  let pinnedPoint = null;
  let hoveredPoint = null;
  const hideTooltip = () => {
    tooltip.hidden = true;
    points.forEach(point => {
      point.classList.remove('is-selected');
      point.setAttribute('aria-pressed', 'false');
    });
    pinnedPoint = null;
  };

  const showTooltip = (point, pin = false) => {
    const day = days[Number(point.dataset.dayIndex)];
    const circle = point.querySelector('.analytics-chart-dot');
    if (!day || !circle) return;

    tooltip.innerHTML = `<span class="analytics-tooltip-date">${escapeHtml_(dateLabel(day))}</span><span><i class="analytics-tooltip-visits"></i>${format(day.visits)} visits</span><span><i class="analytics-tooltip-clicks"></i>${format(day.clicks)} clicks</span>`;
    tooltip.hidden = false;

    const stageRect = stage.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    const x = Number(circle.getAttribute('cx'));
    const y = Number(circle.getAttribute('cy'));

    // Calculate scaled positions
    const scale = Math.min(svgRect.width / viewWidth, svgRect.height / viewHeight);
    const offsetX = (svgRect.width - viewWidth * scale) / 2;
    const offsetY = (svgRect.height - viewHeight * scale) / 2;

    const centerX = (svgRect.left - stageRect.left) + offsetX + (x * scale);
    const centerY = (svgRect.top - stageRect.top) + offsetY + (y * scale);

    // Force absolute positioning via inline styles to prevent off-screen bugs
    const padding = 12;
    const halfTooltip = tooltip.offsetWidth / 2;
    const left = Math.max(halfTooltip + padding, Math.min(stageRect.width - halfTooltip - padding, centerX));

    tooltip.style.left = `${left}px`;
    // If point is too high up, place below
    const placeBelow = centerY < tooltip.offsetHeight + 24;
    tooltip.style.top = `${centerY}px`;
    tooltip.style.transform = placeBelow ? 'translate(-50%, 12px)' : 'translate(-50%, calc(-100% - 12px))';
    
    // Ensure it aligns to the center
    tooltip.style.margin = '0';

    points.forEach(item => {
      const selected = item === point;
      item.classList.toggle('is-selected', selected);
      item.setAttribute('aria-pressed', String(selected && pin));
    });
    pinnedPoint = pin ? point : null;
  };

  points.forEach(point => {
    point.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch' && !pinnedPoint) {
        hoveredPoint = point;
        showTooltip(point);
      }
    });
    point.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'touch' && hoveredPoint === point) {
        hoveredPoint = null;
        if (!pinnedPoint) hideTooltip();
      }
    });
    point.addEventListener('focus', () => showTooltip(point));
    point.addEventListener('blur', () => {
      if (!pinnedPoint) hideTooltip();
    });
    point.addEventListener('click', event => {
      event.stopPropagation();
      if (pinnedPoint === point) hideTooltip();
      else showTooltip(point, true);
    });
    point.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (pinnedPoint === point) hideTooltip();
        else showTooltip(point, true);
      } else if (event.key === 'Escape') {
        hideTooltip();
      }
    });
  });

  stage.addEventListener('click', event => {
    if (!event.target.closest('.analytics-chart-point')) hideTooltip();
  });
}

function escapeHtml_(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}
