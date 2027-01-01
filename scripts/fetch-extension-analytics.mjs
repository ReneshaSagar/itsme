import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PUBLISHER_ID = '40692c2f-72f3-4bb6-ae20-9b077669a717';
export const SCOPE = 'https://www.googleapis.com/auth/chromewebstore.readonly';
export const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const OUTPUT_PATH = path.resolve(process.cwd(), 'data', 'extension-analytics.json');

export const EXTENSIONS = {
    analytics_yt: {
        key: 'analytics_yt',
        itemId: 'nahancjbbjkjilfghcpjnbopbgnhodaa',
        name: 'YouTube Super Mode',
        launchDate: '2026-03-26',
        storeUrl: 'https://chromewebstore.google.com/detail/youtube-super-mode-%F0%9F%9A%80/nahancjbbjkjilfghcpjnbopbgnhodaa',
    },
    analytics_tomato: {
        key: 'analytics_tomato',
        itemId: 'bocdplakapeancdbodickffegkkipjda',
        name: 'Tomato Smasher Stress Buster',
        launchDate: '2026-06-15',
        storeUrl: 'https://chromewebstore.google.com/detail/tomato-smasher-stress-bus/bocdplakapeancdbodickffegkkipjda',
    },
};

function pad2(n) {
    return String(n).padStart(2, '0');
}

export function formatDateObj(dateObj) {
    return `${dateObj.year}-${pad2(dateObj.month)}-${pad2(dateObj.day)}`;
}

function toUtcMs(dateObj) {
    return Date.UTC(dateObj.year, dateObj.month - 1, dateObj.day);
}

function fromUtcMs(ms) {
    const dt = new Date(ms);
    return {
        year: dt.getUTCFullYear(),
        month: dt.getUTCMonth() + 1,
        day: dt.getUTCDate(),
    };
}

function daysInUtcMonth(year, month1Based) {
    return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function base64UrlEncode(input) {
    const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
    return buf
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
}

/**
 * Compute inclusive rolling 5-year UTC date range ending at `now`.
 * Safely clamps Feb 29 -> Feb 28 when the start year is not a leap year.
 */
export function getRollingFiveYearRange(now = new Date()) {
    const endYear = now.getUTCFullYear();
    const endMonth = now.getUTCMonth() + 1;
    const endDay = now.getUTCDate();

    const startYear = endYear - 5;
    const maxStartDay = daysInUtcMonth(startYear, endMonth);
    const startDay = Math.min(endDay, maxStartDay);

    return {
        firstDate: { year: startYear, month: endMonth, day: startDay },
        lastDate: { year: endYear, month: endMonth, day: endDay },
    };
}

/**
 * Split an inclusive UTC date range into sequential <= 1-year inclusive chunks.
 */
export function splitIntoYearlyChunks(firstDate, lastDate) {
    const chunks = [];
    const endMs = toUtcMs(lastDate);
    let cursorMs = toUtcMs(firstDate);
    const DAY_MS = 24 * 60 * 60 * 1000;

    while (cursorMs <= endMs) {
        const start = fromUtcMs(cursorMs);
        // Chunk covers up to +1 year minus 1 day (365 or 366 days inclusive max)
        const nextYear = start.year + 1;
        const clampedDay = Math.min(start.day, daysInUtcMonth(nextYear, start.month));
        const oneYearLaterMs = Date.UTC(nextYear, start.month - 1, clampedDay);
        const chunkEndMs = Math.min(endMs, oneYearLaterMs - DAY_MS);

        chunks.push({
            firstDate: start,
            lastDate: fromUtcMs(chunkEndMs),
        });

        cursorMs = chunkEndMs + DAY_MS;
    }

    return chunks;
}

/**
 * Create an RS256-signed OAuth 2.0 JWT assertion for a Google Cloud Service Account.
 */
export function createServiceAccountJwt(creds, nowSec = Math.floor(Date.now() / 1000)) {
    if (!creds || !creds.client_email || !creds.private_key) {
        throw new Error('Service account credentials must include client_email and private_key.');
    }

    const header = { alg: 'RS256', typ: 'JWT' };
    const claimSet = {
        iss: creds.client_email,
        scope: SCOPE,
        aud: creds.token_uri || TOKEN_ENDPOINT,
        iat: nowSec,
        exp: nowSec + 3600,
    };

    const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(claimSet))}`;
    const privateKey = String(creds.private_key).replace(/\\n/g, '\n');

    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = signer.sign(privateKey);

    return `${signingInput}.${base64UrlEncode(signature)}`;
}

/**
 * Exchange a signed Service Account JWT for a short-lived Google OAuth 2.0 access token.
 */
export async function getAccessToken(creds) {
    const assertion = createServiceAccountJwt(creds);
    const tokenUri = creds.token_uri || TOKEN_ENDPOINT;

    const body = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
    });

    const res = await fetch(tokenUri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`OAuth token exchange failed (HTTP ${res.status}): ${text}`);
    }

    const data = await res.json();
    if (!data.access_token) {
        throw new Error('OAuth token response did not include access_token.');
    }
    return data.access_token;
}

/**
 * Query Chrome Web Store API v2 for `installs` ONLY over an inclusive date range.
 */
export async function queryInstallsRange(accessToken, publisherId, itemId, firstDate, lastDate) {
    const rows = [];
    let pageToken = '';

    do {
        const url = new URL(
            `https://chromewebstore.googleapis.com/v2/publishers/${encodeURIComponent(publisherId)}/items/${encodeURIComponent(itemId)}:queryMetrics`
        );
        url.searchParams.set('metrics', 'installs');
        url.searchParams.set('timeSpec.firstDate.year', String(firstDate.year));
        url.searchParams.set('timeSpec.firstDate.month', String(firstDate.month));
        url.searchParams.set('timeSpec.firstDate.day', String(firstDate.day));
        url.searchParams.set('timeSpec.lastDate.year', String(lastDate.year));
        url.searchParams.set('timeSpec.lastDate.month', String(lastDate.month));
        url.searchParams.set('timeSpec.lastDate.day', String(lastDate.day));
        url.searchParams.set('pageSize', '1000');
        if (pageToken) {
            url.searchParams.set('pageToken', pageToken);
        }

        const res = await fetch(url.toString(), {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/json',
            },
        });

        if (!res.ok) {
            const text = await res.text();
            const err = new Error(`CWS queryMetrics failed for ${itemId} (HTTP ${res.status}): ${text}`);
            err.status = res.status;
            throw err;
        }

        const payload = await res.json();
        if (Array.isArray(payload.metricRows)) {
            rows.push(...payload.metricRows);
        }
        pageToken = payload.nextPageToken || '';
    } while (pageToken);

    return rows;
}

/**
 * Fetch item installs for the full 5-year range, automatically falling back to
 * sequential <= 1-year chunks if the API returns HTTP 400 for a long range.
 */
export async function fetchItemInstalls(accessToken, publisherId, itemId, firstDate, lastDate) {
    try {
        return await queryInstallsRange(accessToken, publisherId, itemId, firstDate, lastDate);
    } catch (err) {
        if (err && err.status === 400) {
            console.warn(`Full 5-year query rejected with HTTP 400 for ${itemId}; falling back to yearly chunks.`);
            const chunks = splitIntoYearlyChunks(firstDate, lastDate);
            const mergedByDate = new Map();

            for (const chunk of chunks) {
                const chunkRows = await queryInstallsRange(
                    accessToken,
                    publisherId,
                    itemId,
                    chunk.firstDate,
                    chunk.lastDate
                );
                for (const row of chunkRows) {
                    const key = row && row.date && row.date.year
                        ? formatDateObj(row.date)
                        : JSON.stringify(row);
                    mergedByDate.set(key, row);
                }
            }

            return Array.from(mergedByDate.values());
        }
        throw err;
    }
}

/**
 * Normalize raw MetricRow entries strictly for `installs`, deduplicate/sort by date,
 * trim leading zero days strictly before min(launchDate, firstNonZeroDate), and compute summary KPIs.
 */
export function normalizeInstallsSeries(metricRows, launchDate) {
    const byDate = new Map();

    for (const row of metricRows || []) {
        if (!row || !row.date || !row.date.year || !row.date.month || !row.date.day) continue;
        const metricValues = Array.isArray(row.metricValues) ? row.metricValues : [];
        const installEntry = metricValues.find((m) => m && m.metric === 'installs') || metricValues[0];
        if (!installEntry) continue;

        const num = Number(installEntry.value ?? 0);
        const value = Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
        const dateStr = formatDateObj(row.date);
        byDate.set(dateStr, value);
    }

    const sorted = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([d, v]) => ({ d, v }));

    const firstNonZero = sorted.find((pt) => pt.v > 0)?.d || null;
    let trimFloor = null;
    if (launchDate && firstNonZero) {
        trimFloor = launchDate < firstNonZero ? launchDate : firstNonZero;
    } else {
        trimFloor = launchDate || firstNonZero;
    }

    const trimmed = trimFloor
        ? sorted.filter((pt) => pt.d >= trimFloor || pt.v > 0)
        : sorted;

    let totalInstalls = 0;
    let peakDay = null;
    for (const pt of trimmed) {
        totalInstalls += pt.v;
        if (!peakDay || pt.v > peakDay.v || (pt.v === peakDay.v && pt.d > peakDay.d)) {
            peakDay = { d: pt.d, v: pt.v };
        }
    }

    let last30DaysInstalls = 0;
    if (trimmed.length > 0) {
        const latestDateStr = trimmed[trimmed.length - 1].d;
        const [ly, lm, ld] = latestDateStr.split('-').map(Number);
        const cutoffMs = Date.UTC(ly, lm - 1, ld) - 29 * 24 * 60 * 60 * 1000;
        const cutoffStr = formatDateObj(fromUtcMs(cutoffMs));
        for (const pt of trimmed) {
            if (pt.d >= cutoffStr) {
                last30DaysInstalls += pt.v;
            }
        }
    }

    const averageDaily = trimmed.length > 0
        ? Math.round((totalInstalls / trimmed.length) * 10) / 10
        : 0;

    return {
        totalInstalls,
        last30DaysInstalls,
        peakDay,
        averageDaily,
        daily: trimmed,
    };
}

async function main() {
    const rawCreds = process.env.CWS_SERVICE_ACCOUNT_JSON;
    if (!rawCreds || !rawCreds.trim()) {
        console.error(
            'Missing CWS_SERVICE_ACCOUNT_JSON environment variable.\n' +
            'Setup: Add your Google Cloud Service Account JSON key as the CWS_SERVICE_ACCOUNT_JSON\n' +
            'GitHub Actions repository secret (Settings -> Secrets and variables -> Actions),\n' +
            'enable the Chrome Web Store API, and link the service account email under\n' +
            'Chrome Web Store Developer Dashboard -> Account -> Service Accounts.'
        );
        process.exit(1);
    }

    let creds;
    try {
        creds = JSON.parse(rawCreds);
    } catch (err) {
        console.error('Invalid JSON in CWS_SERVICE_ACCOUNT_JSON:', err.message);
        process.exit(1);
    }

    const accessToken = await getAccessToken(creds);
    const range = getRollingFiveYearRange(new Date());
    const items = {};

    for (const [key, ext] of Object.entries(EXTENSIONS)) {
        console.log(`Fetching installs for ${ext.name} (${ext.itemId})...`);
        const rows = await fetchItemInstalls(
            accessToken,
            PUBLISHER_ID,
            ext.itemId,
            range.firstDate,
            range.lastDate
        );
        const normalized = normalizeInstallsSeries(rows, ext.launchDate);
        items[key] = {
            itemId: ext.itemId,
            name: ext.name,
            launchDate: ext.launchDate,
            storeUrl: ext.storeUrl,
            totalInstalls: normalized.totalInstalls,
            last30DaysInstalls: normalized.last30DaysInstalls,
            peakDay: normalized.peakDay,
            averageDaily: normalized.averageDaily,
            daily: normalized.daily,
        };
        console.log(
            `  -> ${normalized.daily.length} days, ${normalized.totalInstalls} total installs (last 30d: ${normalized.last30DaysInstalls})`
        );
    }

    const output = {
        status: 'live',
        source: 'Chrome Web Store API v2',
        publisherId: PUBLISHER_ID,
        updatedAt: new Date().toISOString(),
        windowYears: 5,
        range,
        items,
    };

    await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
    await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
    console.log(`Wrote ${OUTPUT_PATH}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    main().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
