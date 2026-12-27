/**
 * Real-Time GitHub & LeetCode Sync + Folksite-Style Animated Mobile Card
 * Syncs live from public GitHub & LeetCode endpoints with zero dummy hardcoded stats.
 */
(() => {
    const GITHUB_USER = 'ReneshaSagar';
    const LEETCODE_USER = 'Renesha_Sagar';
    const CACHE_KEY = 'renesha_live_pulse_v1';
    const REFRESH_INTERVAL_MS = 180000; // 3 minutes

    let lastFetchTime = 0;
    let isSyncing = false;
    let toastTimer = null;

    const $ = (id) => document.getElementById(id);

    function showToast(message) {
        const toast = $('fs-toast');
        if (!toast) return;
        toast.textContent = message;
        toast.classList.add('is-visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove('is-visible');
        }, 2500);
    }

    function updateScaleSpacer() {
        const shell = $('fs-mobile-shell');
        const spacer = $('fs-scale-spacer');
        if (!shell || !spacer) return;
        const scale = window.innerWidth <= 560 ? 0.518 : 0.671;
        spacer.style.height = `${Math.ceil(shell.offsetHeight * scale)}px`;
    }

    function animateNumber(el, target, prefix = '', suffix = '') {
        if (!el || target === null || target === undefined || Number.isNaN(Number(target))) return;
        const end = Number(target);
        const startText = el.dataset.currentVal !== undefined ? Number(el.dataset.currentVal) : 0;
        if (startText === end && el.textContent.trim() !== '--' && !el.querySelector('.fs-skeleton')) {
            return;
        }
        el.dataset.currentVal = String(end);
        const duration = 650;
        const startTime = performance.now();

        function step(now) {
            const p = Math.min(1, (now - startTime) / duration);
            const eased = 1 - Math.pow(1 - p, 3);
            const val = Math.round(startText + (end - startText) * eased);
            el.textContent = `${prefix}${val.toLocaleString('en-US')}${suffix}`;
            if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
    }

    function getLocalDateISO(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function getUTCDateISO(dateObj) {
        return dateObj.toISOString().slice(0, 10);
    }

    function computeGitHubMetrics(contributions) {
        const sorted = [...contributions].sort((a, b) => a.date.localeCompare(b.date));
        const byDate = new Map(sorted.map((c) => [c.date, c]));

        let longestStreak = 0;
        let run = 0;
        let activeDays = 0;

        for (const item of sorted) {
            if (item.count > 0) {
                run += 1;
                activeDays += 1;
                if (run > longestStreak) longestStreak = run;
            } else {
                run = 0;
            }
        }

        const now = new Date();
        const todayUTC = getUTCDateISO(now);
        const todayLocal = getLocalDateISO(now);
        const contributedToday = (byDate.get(todayUTC)?.count || 0) > 0 || (byDate.get(todayLocal)?.count || 0) > 0;

        let cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        if ((byDate.get(getUTCDateISO(cursor))?.count || 0) === 0) {
            cursor.setUTCDate(cursor.getUTCDate() - 1);
        }

        let currentStreak = 0;
        while ((byDate.get(getUTCDateISO(cursor))?.count || 0) > 0) {
            currentStreak += 1;
            cursor.setUTCDate(cursor.getUTCDate() - 1);
        }

        const last7Total = sorted.slice(-7).reduce((sum, d) => sum + (d.count || 0), 0);

        return {
            sorted,
            currentStreak,
            longestStreak,
            activeDays,
            contributedToday,
            last7Total
        };
    }

    function renderHeatmap(sortedContributions) {
        const grid = $('fs-gh-heatmap');
        const tooltip = $('fs-gh-heatmap-tip');
        if (!grid) return;

        const recent = sortedContributions.slice(-140);
        grid.innerHTML = '';

        recent.forEach((day) => {
            const cell = document.createElement('div');
            cell.className = 'fs-hm-cell';
            const level = Math.min(4, Math.max(0, Number(day.level ?? (day.count > 0 ? 1 : 0))));
            cell.dataset.level = String(level);
            const label = `${day.count} contribution${day.count === 1 ? '' : 's'} on ${day.date}`;
            cell.title = label;
            cell.setAttribute('aria-label', label);

            cell.addEventListener('mouseenter', () => {
                if (tooltip) tooltip.textContent = label;
            });
            cell.addEventListener('click', () => {
                if (tooltip) tooltip.textContent = label;
            });

            grid.appendChild(cell);
        });

        if (tooltip && recent.length > 0) {
            const latest = recent[recent.length - 1];
            tooltip.textContent = `Latest (${latest.date}): ${latest.count} contribution${latest.count === 1 ? '' : 's'}`;
        }
    }

    function computeLeetCodeMetrics(submissionCalendar) {
        const entries = Object.entries(submissionCalendar || {});
        const nowSec = Math.floor(Date.now() / 1000);
        const oneYearAgoSec = nowSec - 365 * 86400;

        let submissionsYear = 0;
        let activeDaysYear = 0;
        const activeDayNumbers = new Set();

        for (const [tsStr, rawCount] of entries) {
            const ts = Number(tsStr);
            const count = Number(rawCount);
            if (!Number.isFinite(ts) || !Number.isFinite(count) || count <= 0) continue;
            if (ts >= oneYearAgoSec) {
                submissionsYear += count;
                activeDaysYear += 1;
            }
            activeDayNumbers.add(Math.floor(ts / 86400));
        }

        const sortedDays = Array.from(activeDayNumbers).sort((a, b) => a - b);
        let bestStreak = 0;
        let run = 0;
        let prev = null;
        for (const dayNum of sortedDays) {
            if (prev !== null && dayNum === prev + 1) {
                run += 1;
            } else {
                run = 1;
            }
            if (run > bestStreak) bestStreak = run;
            prev = dayNum;
        }

        return { bestStreak, submissionsYear, activeDaysYear };
    }

    async function fetchJSONWithTimeout(url, timeoutMs = 8000) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, {
                signal: controller.signal,
                cache: 'no-store'
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
        } finally {
            clearTimeout(timer);
        }
    }

    async function fetchGitHubLive() {
        const [contribRes, userRes, reposRes] = await Promise.allSettled([
            fetchJSONWithTimeout(`https://github-contributions-api.jogruber.de/v4/${GITHUB_USER}?y=last`),
            fetchJSONWithTimeout(`https://api.github.com/users/${GITHUB_USER}`),
            fetchJSONWithTimeout(`https://api.github.com/users/${GITHUB_USER}/repos?sort=pushed&per_page=1`)
        ]);

        if (contribRes.status !== 'fulfilled' && userRes.status !== 'fulfilled') {
            throw new Error('GitHub unreachable');
        }

        const contribData = contribRes.status === 'fulfilled' ? contribRes.value : null;
        const userData = userRes.status === 'fulfilled' ? userRes.value : null;
        const reposData = reposRes.status === 'fulfilled' && Array.isArray(reposRes.value) ? reposRes.value[0] : null;

        return {
            contributions: contribData?.contributions || [],
            totalLastYear: contribData?.total?.lastYear ?? null,
            publicRepos: userData?.public_repos ?? null,
            followers: userData?.followers ?? null,
            latestRepoName: reposData?.name ?? null,
            latestRepoUrl: reposData?.html_url ?? null
        };
    }

    async function fetchLeetCodeLive() {
        try {
            const data = await fetchJSONWithTimeout(`https://leetcode-api-faisalshohag.vercel.app/${LEETCODE_USER}`);
            if (typeof data?.totalSolved === 'number') {
                return {
                    totalSolved: data.totalSolved,
                    easySolved: data.easySolved,
                    totalEasy: data.totalEasy || 900,
                    mediumSolved: data.mediumSolved,
                    totalMedium: data.totalMedium || 2000,
                    hardSolved: data.hardSolved,
                    totalHard: data.totalHard || 900,
                    ranking: data.ranking,
                    submissionCalendar: data.submissionCalendar || {},
                    recentAccepted: (data.recentSubmissions || []).find((s) => s.statusDisplay === 'Accepted') || null
                };
            }
        } catch (_) {
            // Fall through to secondary mirror
        }

        const [profile, solved, calendar] = await Promise.all([
            fetchJSONWithTimeout(`https://alfa-leetcode-api.onrender.com/${LEETCODE_USER}`, 12000),
            fetchJSONWithTimeout(`https://alfa-leetcode-api.onrender.com/${LEETCODE_USER}/solved`, 12000),
            fetchJSONWithTimeout(`https://alfa-leetcode-api.onrender.com/${LEETCODE_USER}/calendar`, 12000)
        ]);

        let parsedCal = {};
        if (calendar?.submissionCalendar) {
            parsedCal = typeof calendar.submissionCalendar === 'string'
                ? JSON.parse(calendar.submissionCalendar)
                : calendar.submissionCalendar;
        }

        return {
            totalSolved: solved.solvedProblem,
            easySolved: solved.easySolved,
            totalEasy: 982,
            mediumSolved: solved.mediumSolved,
            totalMedium: 2166,
            hardSolved: solved.hardSolved,
            totalHard: 1003,
            ranking: profile.ranking,
            submissionCalendar: parsedCal,
            recentAccepted: null
        };
    }

    function applyGitHubUI(gh) {
        if (!gh) return;
        if (gh.contributions && gh.contributions.length > 0) {
            const metrics = computeGitHubMetrics(gh.contributions);
            animateNumber($('fs-gh-cur-streak'), metrics.currentStreak);
            animateNumber($('fs-gh-longest-streak'), metrics.longestStreak, '', ' days');
            animateNumber($('fs-gh-active-days'), metrics.activeDays);
            animateNumber($('fs-gh-week-count'), metrics.last7Total);
            renderHeatmap(metrics.sorted);

            const todayPill = $('fs-gh-today-pill');
            if (todayPill) {
                if (metrics.contributedToday) {
                    todayPill.textContent = 'Active Today ✓';
                    todayPill.classList.remove('is-pending');
                } else {
                    todayPill.textContent = 'Streak Alive · Push Today';
                    todayPill.classList.add('is-pending');
                }
            }
        }

        if (gh.totalLastYear !== null) {
            animateNumber($('fs-gh-total-contrib'), gh.totalLastYear);
        }
        if (gh.publicRepos !== null) {
            animateNumber($('fs-gh-repos'), gh.publicRepos);
        }
        if (gh.followers !== null) {
            animateNumber($('fs-gh-followers'), gh.followers);
            const fLabel = $('fs-gh-followers-label');
            if (fLabel) fLabel.textContent = Number(gh.followers) === 1 ? 'follower' : 'followers';
        }
        const latestRepoEl = $('fs-gh-latest-repo');
        if (latestRepoEl && gh.latestRepoName) {
            latestRepoEl.textContent = gh.latestRepoName;
            if (gh.latestRepoUrl) latestRepoEl.href = gh.latestRepoUrl;
        }
        updateScaleSpacer();
    }

    function applyLeetCodeUI(lc) {
        if (!lc) return;
        animateNumber($('fs-lc-solved'), lc.totalSolved);
        const rankEl = $('fs-lc-rank');
        if (rankEl && lc.ranking) {
            rankEl.textContent = `#${Number(lc.ranking).toLocaleString('en-US')}`;
        }

        animateNumber($('fs-lc-easy'), lc.easySolved);
        animateNumber($('fs-lc-med'), lc.mediumSolved);
        animateNumber($('fs-lc-hard'), lc.hardSolved);

        const setBar = (id, solved, total) => {
            const bar = $(id);
            if (!bar || !total) return;
            const pct = Math.min(100, Math.max(4, Math.round((solved / total) * 100)));
            requestAnimationFrame(() => {
                bar.style.width = `${pct}%`;
            });
        };
        setBar('fs-lc-easy-bar', lc.easySolved, lc.totalEasy);
        setBar('fs-lc-med-bar', lc.mediumSolved, lc.totalMedium);
        setBar('fs-lc-hard-bar', lc.hardSolved, lc.totalHard);

        const calMetrics = computeLeetCodeMetrics(lc.submissionCalendar);
        animateNumber($('fs-lc-best-streak'), calMetrics.bestStreak, '', ' days');
        animateNumber($('fs-lc-subs-yr'), calMetrics.submissionsYear);
        animateNumber($('fs-lc-active-yr'), calMetrics.activeDaysYear);

        const recentWrap = $('fs-lc-recent-wrap');
        const recentTitle = $('fs-lc-recent-title');
        const recentLang = $('fs-lc-recent-lang');
        if (recentWrap && recentTitle && lc.recentAccepted) {
            recentWrap.style.display = 'flex';
            recentTitle.textContent = lc.recentAccepted.title;
            if (recentLang) recentLang.textContent = (lc.recentAccepted.lang || '').toUpperCase();
        }
        updateScaleSpacer();
    }

    function setSyncStatus(state, label) {
        const dot = $('fs-pulse-dot');
        const text = $('fs-live-text');
        const footerNote = $('fs-sync-timestamp');
        if (dot) {
            dot.classList.remove('is-syncing', 'is-offline');
            if (state === 'syncing') dot.classList.add('is-syncing');
            if (state === 'offline') dot.classList.add('is-offline');
        }
        if (text && label) text.textContent = label;
        if (footerNote && state === 'live') {
            const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            footerNote.textContent = `Real-time GitHub & LeetCode sync • Updated ${nowStr}`;
        }
    }

    async function syncAllStats(isManual = false) {
        if (isSyncing) return;
        isSyncing = true;
        const refreshBtn = $('fs-refresh-btn');
        if (refreshBtn) refreshBtn.classList.add('is-spinning');
        setSyncStatus('syncing', 'SYNCING LIVE...');

        const [ghRes, lcRes] = await Promise.allSettled([fetchGitHubLive(), fetchLeetCodeLive()]);

        let cached = null;
        try {
            cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        } catch (_) {
            cached = null;
        }

        const ghData = ghRes.status === 'fulfilled' ? ghRes.value : cached?.gh || null;
        const lcData = lcRes.status === 'fulfilled' ? lcRes.value : cached?.lc || null;

        if (ghData) applyGitHubUI(ghData);
        if (lcData) applyLeetCodeUI(lcData);

        const bothLive = ghRes.status === 'fulfilled' && lcRes.status === 'fulfilled';
        const anyLive = ghRes.status === 'fulfilled' || lcRes.status === 'fulfilled';

        if (anyLive) {
            lastFetchTime = Date.now();
            try {
                localStorage.setItem(CACHE_KEY, JSON.stringify({
                    gh: ghData,
                    lc: lcData,
                    savedAt: lastFetchTime
                }));
            } catch (_) {}
            setSyncStatus('live', bothLive ? 'LIVE · GITHUB & LEETCODE' : 'LIVE · PARTIAL SYNC');
            if (isManual) showToast('Synced live GitHub & LeetCode stats!');
        } else if (cached) {
            setSyncStatus('offline', 'OFFLINE · CACHED SNAPSHOT');
            if (isManual) showToast('Network unavailable — showing last live cache');
        } else {
            setSyncStatus('offline', 'SYNC UNAVAILABLE · RETRY');
            if (isManual) showToast('Could not reach GitHub/LeetCode APIs');
        }

        if (refreshBtn) refreshBtn.classList.remove('is-spinning');
        isSyncing = false;
    }

    function downloadVCard() {
        const vcf = [
            'BEGIN:VCARD',
            'VERSION:3.0',
            'N:Sagar;Renesha;;;',
            'FN:Renesha Sagar',
            'ORG:JIIT Noida',
            'TITLE:B.Tech ECE | AI-ML & Full-Stack Builder',
            'TEL;TYPE=CELL:+919810556215',
            'EMAIL:reneshasagar@gmail.com',
            'URL:https://reneshasagar.github.io',
            'END:VCARD'
        ].join('\r\n');

        const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Renesha_Sagar.vcf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Saved Renesha_Sagar.vcf!');
    }

    function setupInteractiveUI() {
        const miniStage = $('fs-mini-stage');
        if (miniStage && 'IntersectionObserver' in window) {
            const obs = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        miniStage.classList.add('fs-in-view');
                        obs.disconnect();
                    }
                });
            }, { threshold: 0.1 });
            obs.observe(miniStage);
        } else if (miniStage) {
            miniStage.classList.add('fs-in-view');
        }

        updateScaleSpacer();
        window.addEventListener('resize', updateScaleSpacer);
        if ('ResizeObserver' in window && $('fs-mobile-shell')) {
            new ResizeObserver(updateScaleSpacer).observe($('fs-mobile-shell'));
        }

        const shareBtn = $('fs-share-btn');
        if (shareBtn) {
            shareBtn.addEventListener('click', async () => {
                const shareUrl = window.location.href;
                try {
                    if (navigator.share) {
                        await navigator.share({ title: 'Renesha Sagar — Live Developer Pulse', url: shareUrl });
                    } else if (navigator.clipboard) {
                        await navigator.clipboard.writeText(shareUrl);
                        showToast('Portfolio link copied to clipboard!');
                    }
                } catch (_) {
                    if (navigator.clipboard) {
                        await navigator.clipboard.writeText(shareUrl);
                        showToast('Portfolio link copied to clipboard!');
                    }
                }
            });
        }

        const refreshBtn = $('fs-refresh-btn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => syncAllStats(true));
        }

        const vcardBtn = $('fs-save-vcard');
        if (vcardBtn) {
            vcardBtn.addEventListener('click', downloadVCard);
        }

        const backdrop = $('fs-sheet-backdrop');
        const sheetTitle = $('fs-sheet-title');
        const sheetOpen = $('fs-sheet-open');
        const sheetCopy = $('fs-sheet-copy');
        const sheetShare = $('fs-sheet-share');
        const sheetClose = $('fs-sheet-close');
        let activeUrl = '';
        let activeLabel = '';

        document.querySelectorAll('[data-fs-menu]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                activeUrl = btn.getAttribute('data-fs-url') || '';
                activeLabel = btn.getAttribute('data-fs-menu') || 'Profile';
                if (sheetTitle) sheetTitle.textContent = activeLabel;
                if (sheetOpen) sheetOpen.href = activeUrl;
                if (backdrop) backdrop.classList.add('is-open');
            });
        });

        const closeSheet = () => backdrop && backdrop.classList.remove('is-open');
        if (sheetClose) sheetClose.addEventListener('click', closeSheet);
        if (backdrop) {
            backdrop.addEventListener('click', (e) => {
                if (e.target === backdrop) closeSheet();
            });
        }
        if (sheetCopy) {
            sheetCopy.addEventListener('click', async () => {
                if (activeUrl && navigator.clipboard) {
                    await navigator.clipboard.writeText(activeUrl);
                    showToast(`${activeLabel} link copied!`);
                }
                closeSheet();
            });
        }
        if (sheetShare) {
            sheetShare.addEventListener('click', async () => {
                if (navigator.share && activeUrl) {
                    try {
                        await navigator.share({ title: activeLabel, url: activeUrl });
                    } catch (_) {}
                } else if (activeUrl && navigator.clipboard) {
                    await navigator.clipboard.writeText(activeUrl);
                    showToast(`${activeLabel} link copied!`);
                }
                closeSheet();
            });
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        setupInteractiveUI();
        syncAllStats(false);

        setInterval(() => {
            if (!document.hidden) syncAllStats(false);
        }, REFRESH_INTERVAL_MS);

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && Date.now() - lastFetchTime > 60000) {
                syncAllStats(false);
            }
        });
    });
})();
