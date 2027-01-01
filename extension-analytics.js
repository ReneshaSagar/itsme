let activeRenderId = 0;

const RANGES = [
    { key: '5Y', label: 'Last 5 Years', days: 365 * 5 + 1 },
    { key: '1Y', label: 'Last 1 Year', days: 365 },
    { key: '90D', label: 'Last 90 Days', days: 90 },
    { key: '30D', label: 'Last 30 Days', days: 30 },
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function parseIsoDateUtc(dateStr) {
    const [y, m, d] = String(dateStr).split('-').map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
}

function formatDateLong(dateStr) {
    if (!dateStr) return '—';
    const [y, m, d] = String(dateStr).split('-').map(Number);
    const month = MONTHS_SHORT[(m || 1) - 1] || '';
    return `${month} ${d}, ${y}`;
}

function formatAxisDate(dateStr, spanDays) {
    const [y, m, d] = String(dateStr).split('-').map(Number);
    const month = MONTHS_SHORT[(m || 1) - 1] || '';
    if (spanDays <= 45) {
        return `${month} ${d}`;
    }
    return `${month} '${String(y).slice(-2)}`;
}

function formatUpdatedAt(iso) {
    if (!iso) return 'Recently synced';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'Recently synced';
    return dt.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatExactNumber(num) {
    return Math.round(Number(num) || 0).toLocaleString('en-US');
}

export function formatCompactNumber(num) {
    const n = Number(num) || 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(2).replace(/\.?0+$/, '')}K`;
    return Math.round(n).toLocaleString('en-US');
}

export function filterSeriesByRange(daily, rangeKey = '5Y') {
    if (!Array.isArray(daily) || daily.length === 0) return [];
    const sorted = [...daily].sort((a, b) => String(a.d).localeCompare(String(b.d)));
    const spec = RANGES.find((r) => r.key === rangeKey) || RANGES[0];
    if (rangeKey === '5Y') {
        const latestMs = parseIsoDateUtc(sorted[sorted.length - 1].d);
        const cutoffMs = latestMs - (spec.days - 1) * 86400000;
        return sorted.filter((pt) => parseIsoDateUtc(pt.d) >= cutoffMs);
    }
    const latestMs = parseIsoDateUtc(sorted[sorted.length - 1].d);
    const cutoffMs = latestMs - (spec.days - 1) * 86400000;
    return sorted.filter((pt) => parseIsoDateUtc(pt.d) >= cutoffMs);
}

function computeSeriesSummary(series) {
    let total = 0;
    let peak = null;
    for (const pt of series) {
        const v = Number(pt.v) || 0;
        total += v;
        if (!peak || v > peak.v || (v === peak.v && pt.d > peak.d)) {
            peak = { d: pt.d, v };
        }
    }
    return { total, peak };
}

function computeNiceMax(maxVal) {
    if (maxVal <= 0) return 10;
    const rawStep = maxVal / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    let step;
    if (norm <= 1) step = 1 * mag;
    else if (norm <= 2) step = 2 * mag;
    else if (norm <= 2.5) step = 2.5 * mag;
    else if (norm <= 5) step = 5 * mag;
    else step = 10 * mag;
    return Math.ceil(maxVal / step) * step;
}

export function buildSvgChartMarkup(series) {
    const W = 740;
    const H = 290;
    const padL = 48;
    const padR = 18;
    const padT = 20;
    const padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    if (!Array.isArray(series) || series.length === 0) {
        return {
            svg: `<div class="cws-analytics-empty">No install data points available for this range yet.</div>`,
            points: [],
            layout: { W, H, padL, padR, padT, padB, plotW, plotH },
        };
    }

    const rawMax = Math.max(...series.map((p) => Number(p.v) || 0), 0);
    const niceMax = computeNiceMax(rawMax);
    const count = series.length;

    const points = series.map((pt, i) => {
        const x = count === 1 ? padL + plotW / 2 : padL + (i / (count - 1)) * plotW;
        const val = Number(pt.v) || 0;
        const y = padT + plotH - (val / niceMax) * plotH;
        return { x, y, d: pt.d, v: val };
    });

    const linePath = points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' ');

    const areaPath = count === 1
        ? ''
        : `${linePath} L${points[points.length - 1].x.toFixed(2)},${(padT + plotH).toFixed(2)} L${points[0].x.toFixed(2)},${(padT + plotH).toFixed(2)} Z`;

    // Horizontal gridlines & Y ticks (5 lines: 0, 25%, 50%, 75%, 100%)
    const gridLines = [];
    for (let t = 0; t <= 4; t++) {
        const ratio = t / 4;
        const val = niceMax * ratio;
        const y = padT + plotH - ratio * plotH;
        const label = Number.isInteger(val) ? formatCompactNumber(val) : val.toFixed(1);
        gridLines.push(`
            <line x1="${padL}" y1="${y.toFixed(2)}" x2="${W - padR}" y2="${y.toFixed(2)}" class="cws-grid-line" />
            <text x="${padL - 8}" y="${(y + 4).toFixed(2)}" text-anchor="end" class="cws-axis-label">${label}</text>
        `);
    }

    // Smart non-overlapping X ticks
    const spanDays = count > 1
        ? Math.round((parseIsoDateUtc(series[count - 1].d) - parseIsoDateUtc(series[0].d)) / 86400000)
        : 1;
    const maxTicks = 6;
    const xTickIndices = [];
    if (count <= maxTicks) {
        for (let i = 0; i < count; i++) xTickIndices.push(i);
    } else {
        for (let i = 0; i < maxTicks; i++) {
            const idx = Math.round((i / (maxTicks - 1)) * (count - 1));
            if (!xTickIndices.includes(idx)) xTickIndices.push(idx);
        }
    }

    const xLabels = xTickIndices.map((idx, pos) => {
        const p = points[idx];
        let anchor = 'middle';
        if (pos === 0) anchor = 'start';
        else if (pos === xTickIndices.length - 1) anchor = 'end';
        return `<text x="${p.x.toFixed(2)}" y="${H - 12}" text-anchor="${anchor}" class="cws-axis-label">${escapeHtml(formatAxisDate(p.d, spanDays))}</text>`;
    });

    const singleDot = count === 1
        ? `<circle cx="${points[0].x.toFixed(2)}" cy="${points[0].y.toFixed(2)}" r="4.5" class="cws-line-dot" />`
        : '';

    const svg = `
        <svg class="cws-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chrome Web Store daily installs chart">
            <defs>
                <linearGradient id="cws-installs-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#22c55e" stop-opacity="0.34" />
                    <stop offset="100%" stop-color="#22c55e" stop-opacity="0.02" />
                </linearGradient>
            </defs>
            ${gridLines.join('')}
            ${areaPath ? `<path d="${areaPath}" fill="url(#cws-installs-grad)" />` : ''}
            <path d="${linePath}" fill="none" class="cws-line-stroke" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" />
            ${singleDot}
            ${xLabels.join('')}
            <line x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" class="cws-crosshair-line" visibility="hidden" />
            <circle cx="0" cy="0" r="4.5" class="cws-crosshair-dot" visibility="hidden" />
            <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" class="cws-hit-area" />
        </svg>
    `;

    return {
        svg,
        points,
        layout: { W, H, padL, padR, padT, padB, plotW, plotH },
    };
}

function renderFallbackImage(modalBody, fallbackImgUrl) {
    modalBody.innerHTML = `<img src="${escapeHtml(fallbackImgUrl)}" style="width:100%; max-height:600px; object-fit:contain; display:block; margin:0 auto;" alt="Extension Analytics Screenshot" />`;
}

function renderLoadingSkeleton(modalBody) {
    modalBody.innerHTML = `
        <div class="cws-analytics-shell cws-analytics-loading" aria-busy="true" aria-label="Loading install analytics">
            <div class="cws-skel cws-skel-title"></div>
            <div class="cws-skel cws-skel-sub"></div>
            <div class="cws-kpi-grid">
                <div class="cws-skel cws-skel-kpi"></div>
                <div class="cws-skel cws-skel-kpi"></div>
                <div class="cws-skel cws-skel-kpi"></div>
            </div>
            <div class="cws-skel cws-skel-chart"></div>
        </div>
    `;
}

function attachChartInteractions(chartWrap, points, layout) {
    const svg = chartWrap.querySelector('.cws-chart-svg');
    const hitArea = chartWrap.querySelector('.cws-hit-area');
    const guide = chartWrap.querySelector('.cws-crosshair-line');
    const dot = chartWrap.querySelector('.cws-crosshair-dot');
    const tooltip = chartWrap.querySelector('.cws-tooltip');
    if (!svg || !hitArea || !guide || !dot || !tooltip || points.length === 0) return;

    const showPointAtClientX = (clientX) => {
        const svgRect = svg.getBoundingClientRect();
        if (!svgRect.width) return;

        const viewX = ((clientX - svgRect.left) / svgRect.width) * layout.W;
        let nearest = points[0];
        let bestDist = Math.abs(points[0].x - viewX);
        for (let i = 1; i < points.length; i++) {
            const dist = Math.abs(points[i].x - viewX);
            if (dist < bestDist) {
                bestDist = dist;
                nearest = points[i];
            }
        }

        guide.setAttribute('x1', nearest.x.toFixed(2));
        guide.setAttribute('x2', nearest.x.toFixed(2));
        guide.setAttribute('visibility', 'visible');

        dot.setAttribute('cx', nearest.x.toFixed(2));
        dot.setAttribute('cy', nearest.y.toFixed(2));
        dot.setAttribute('visibility', 'visible');

        const plural = nearest.v === 1 ? 'install' : 'installs';
        tooltip.innerHTML = `<div class="cws-tooltip-date">${escapeHtml(formatDateLong(nearest.d))}</div><div class="cws-tooltip-val">${formatExactNumber(nearest.v)} ${plural}</div>`;
        tooltip.classList.add('is-visible');

        const wrapRect = chartWrap.getBoundingClientRect();
        const pxX = (nearest.x / layout.W) * wrapRect.width;
        const pxY = (nearest.y / layout.H) * wrapRect.height;
        const tipW = tooltip.offsetWidth || 124;
        const clampedLeft = Math.max(8, Math.min(wrapRect.width - tipW - 8, pxX - tipW / 2));
        const topPos = Math.max(6, pxY - (tooltip.offsetHeight || 48) - 12);

        tooltip.style.left = `${clampedLeft}px`;
        tooltip.style.top = `${topPos}px`;
    };

    const hideCrosshair = () => {
        guide.setAttribute('visibility', 'hidden');
        dot.setAttribute('visibility', 'hidden');
        tooltip.classList.remove('is-visible');
    };

    hitArea.addEventListener('pointermove', (e) => showPointAtClientX(e.clientX));
    hitArea.addEventListener('pointerdown', (e) => showPointAtClientX(e.clientX));
    hitArea.addEventListener('pointerleave', hideCrosshair);
}

function renderDashboard(modalBody, data, item) {
    let activeRangeKey = '5Y';
    const allDaily = Array.isArray(item.daily) ? item.daily : [];

    // Precompute latest 30-day installs from full series
    const last30Series = filterSeriesByRange(allDaily, '30D');
    const last30Total = typeof item.last30DaysInstalls === 'number' && last30Series.length === 0
        ? item.last30DaysInstalls
        : last30Series.reduce((acc, p) => acc + (Number(p.v) || 0), 0);

    const draw = () => {
        const rangeMeta = RANGES.find((r) => r.key === activeRangeKey) || RANGES[0];
        const series = filterSeriesByRange(allDaily, activeRangeKey);
        const { total, peak } = computeSeriesSummary(series);
        const chart = buildSvgChartMarkup(series);
        const storeUrl = item.storeUrl || `https://chromewebstore.google.com/detail/${encodeURIComponent(item.itemId || '')}`;

        modalBody.innerHTML = `
            <div class="cws-analytics-shell">
                <div class="cws-analytics-header">
                    <div class="cws-analytics-heading">
                        <div class="cws-badge-row">
                            <span class="cws-live-badge"><span class="cws-live-dot"></span>LIVE INSTALLS</span>
                            <span class="cws-updated-text">Updated ${escapeHtml(formatUpdatedAt(data.updatedAt))}</span>
                        </div>
                        <h3 class="cws-analytics-title">${escapeHtml(item.name || 'Chrome Extension')}</h3>
                        <p class="cws-analytics-subtitle">Chrome Web Store &bull; Installs Only &bull; Last 5 Years</p>
                    </div>
                    <a href="${escapeHtml(storeUrl)}" target="_blank" rel="noopener" class="cws-store-link" title="Open in Chrome Web Store" aria-label="Open in Chrome Web Store">
                        <i class="fas fa-external-link-alt"></i>
                    </a>
                </div>

                <div class="cws-kpi-grid">
                    <div class="cws-kpi-card">
                        <span class="cws-kpi-label">Total Installs</span>
                        <strong class="cws-kpi-value">${formatExactNumber(total)}</strong>
                        <span class="cws-kpi-meta">${escapeHtml(rangeMeta.label)}</span>
                    </div>
                    <div class="cws-kpi-card">
                        <span class="cws-kpi-label">Last 30 Days</span>
                        <strong class="cws-kpi-value cws-kpi-accent">+${formatExactNumber(last30Total)}</strong>
                        <span class="cws-kpi-meta">Recent daily installs</span>
                    </div>
                    <div class="cws-kpi-card">
                        <span class="cws-kpi-label">Peak Day</span>
                        <strong class="cws-kpi-value">${peak ? formatExactNumber(peak.v) : '—'}</strong>
                        <span class="cws-kpi-meta">${peak ? escapeHtml(formatDateLong(peak.d)) : 'No data'}</span>
                    </div>
                </div>

                <div class="cws-toolbar">
                    <span class="cws-toolbar-label">Daily Installs</span>
                    <div class="cws-range-pills" role="tablist" aria-label="Date range">
                        ${RANGES.map(
                            (r) => `<button type="button" class="cws-range-pill${r.key === activeRangeKey ? ' is-active' : ''}" data-range="${r.key}" role="tab" aria-selected="${r.key === activeRangeKey}">${r.key}</button>`
                        ).join('')}
                    </div>
                </div>

                <div class="cws-chart-wrap">
                    ${chart.svg}
                    <div class="cws-tooltip" aria-hidden="true"></div>
                </div>

                <p class="cws-analytics-footer">Source: Chrome Web Store API v2 (Installs only) &bull; Auto-synced every 6h (Google reporting ~1&ndash;2d lag)</p>
            </div>
        `;

        const chartWrap = modalBody.querySelector('.cws-chart-wrap');
        if (chartWrap && chart.points.length > 0) {
            attachChartInteractions(chartWrap, chart.points, chart.layout);
        }

        modalBody.querySelectorAll('.cws-range-pill').forEach((btn) => {
            btn.addEventListener('click', () => {
                const nextKey = btn.getAttribute('data-range');
                if (!nextKey || nextKey === activeRangeKey) return;
                activeRangeKey = nextKey;
                draw();
            });
        });
    };

    draw();
}

export async function openExtensionAnalyticsModal(targetKey, modal, modalBody, fallbackImgUrl) {
    if (!modal || !modalBody) return;
    const renderId = ++activeRenderId;

    modal.style.display = 'block';
    renderLoadingSkeleton(modalBody);

    let data = null;
    try {
        const cacheBucket = Math.floor(Date.now() / 300000);
        const res = await fetch(`data/extension-analytics.json?t=${cacheBucket}`, {
            cache: 'no-store',
        });
        if (res.ok) {
            data = await res.json();
        }
    } catch (_err) {
        data = null;
    }

    if (renderId !== activeRenderId || modal.style.display === 'none') {
        return;
    }

    const item = data && data.items ? data.items[targetKey] : null;
    const isLive = Boolean(
        data &&
        data.status === 'live' &&
        item &&
        Array.isArray(item.daily) &&
        item.daily.length > 0
    );

    if (!isLive) {
        renderFallbackImage(modalBody, fallbackImgUrl);
        return;
    }

    renderDashboard(modalBody, data, item);
}
