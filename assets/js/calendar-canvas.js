'use strict';

/*
 * Client-side calendar builder: panel state lives in memory, the
 * calendar is drawn on canvas, holidays come from pdkt-calendar-ajax.
 * Export renders the same drawing offscreen, never the full page.
 */

const SPECS = {
    'month': { w: 900, cols: 1, cellH: 88, titleH: 46, weekdayH: 30 },
    'month-side': { w: 1240, cols: 1, cellH: 84, titleH: 46, weekdayH: 30 },
    'two-months': { w: 1240, cols: 2, cellH: 80, titleH: 44, weekdayH: 28 },
    'three-months': { w: 1440, cols: 3, cellH: 68, titleH: 42, weekdayH: 26 },
    'six-months': { w: 1440, cols: 3, cellH: 54, titleH: 38, weekdayH: 24 },
    'twelve-grid': { w: 1600, cols: 4, cellH: 40, titleH: 34, weekdayH: 20 },
    'twelve-poster': { w: 1240, cols: 4, cellH: 36, titleH: 32, weekdayH: 18 },
    'descending': { w: 820, cols: 1, cellH: 76, titleH: 44, weekdayH: 28 }
};

function parseTrace(text) {
    if (!text) return '';
    const match = String(text).match(/^loc=([A-Za-z]{2})$/m);
    return match ? match[1].toLowerCase() : '';
}

function pickCountry(detected, supported, fallback) {
    return supported.indexOf(detected) !== -1 ? detected : fallback;
}


/*
 * Global canvas background: color, transparent, and an exported
 * pattern. It is never a layer element. Transparent shows as a
 * checkerboard indicator in the editor only; the checkerboard is
 * never a design pattern and never exports. PNG export keeps real
 * transparency, PDF falls back to white.
 */
const BG_PATTERNS = ['plain', 'dots', 'grid'];

function normalizeBg(state) {
    const colors = (state && state.colors) || {};
    return {
        mode: state && state.bgMode === 'transparent' ? 'transparent' : 'color',
        pattern: BG_PATTERNS.indexOf(state && state.bgPattern) !== -1
            ? state.bgPattern : 'plain',
        color: colors.bg || '#ffffff',
        patternColor: colors.bgPattern || '#d7e0ec'
    };
}

function applyBgPreset(state, preset) {
    state.colors = state.colors || {};
    if (preset === 'transparent') {
        state.bgMode = 'transparent';
    } else if (preset === 'dark') {
        state.bgMode = 'color';
        state.colors.bg = '#111827';
        state.colors.bgPattern = '#334155';
        ['text', 'day', 'friday', 'saturday'].forEach((key) => {
            state.colors[key] = '#f8fafc';
        });
    } else if (preset === 'light') {
        state.bgMode = 'color';
        state.colors.bg = '#ffffff';
        state.colors.bgPattern = '#d7e0ec';
        ['text', 'day', 'friday', 'saturday'].forEach((key) => {
            state.colors[key] = '#202b3c';
        });
    }
    return state;
}

function bgPaintPlan(state, target) {
    const bg = normalizeBg(state);
    const transparent = bg.mode === 'transparent';
    const paper = target === 'pdf';
    return {
        fill: transparent ? (paper ? '#ffffff' : null) : bg.color,
        checkerIndicator: transparent && !paper && target !== 'png',
        pattern: bg.pattern,
        patternColor: bg.patternColor,
        transparent
    };
}

function drawBgPattern(ctx, w, h, pattern, color, base) {
    if (pattern === 'checker') {
        const size = 28;
        ctx.fillStyle = color;
        for (let y = 0; y < h; y += size) {
            for (let x = 0; x < w; x += size) {
                if ((x / size + y / size) % 2 === 0) {
                    ctx.fillRect(x, y, size, size);
                }
            }
        }
    } else if (pattern === 'dots') {
        ctx.fillStyle = color;
        for (let y = 18; y < h; y += 36) {
            for (let x = 18; x < w; x += 36) {
                ctx.beginPath();
                ctx.arc(x, y, 3, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else if (pattern === 'grid') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 36; x < w; x += 36) {
            ctx.moveTo(x + 0.5, 0);
            ctx.lineTo(x + 0.5, h);
        }
        for (let y = 36; y < h; y += 36) {
            ctx.moveTo(0, y + 0.5);
            ctx.lineTo(w, y + 0.5);
        }
        ctx.stroke();
    }
    void base;
}

/*
 * Typography per text role: size is a percentage of the layout
 * base size, so every layout keeps its proportions while the
 * visitor scales title, month, weekday, day, holiday label, list,
 * footer, and added text independently.
 */
const TYPO_ROLES = ['title', 'subtitle', 'month', 'weekday', 'day',
    'holiday', 'list', 'footer', 'text'];
const TYPO_DEFAULTS = {
    title: { size: 100, lineHeight: 110, letterSpacing: 0, bold: true },
    subtitle: { size: 100, lineHeight: 130, letterSpacing: 0, bold: false },
    month: { size: 100, lineHeight: 115, letterSpacing: 0, bold: true },
    weekday: { size: 100, lineHeight: 115, letterSpacing: 1, bold: true },
    day: { size: 100, lineHeight: 115, letterSpacing: 0, bold: false },
    holiday: { size: 100, lineHeight: 120, letterSpacing: 0, bold: false },
    list: { size: 100, lineHeight: 130, letterSpacing: 0, bold: false },
    footer: { size: 100, lineHeight: 130, letterSpacing: 0, bold: false },
    text: { size: 100, lineHeight: 118, letterSpacing: 0, bold: false }
};

function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    return Number.isFinite(number)
        ? Math.max(min, Math.min(max, number)) : fallback;
}

function normalizeTypography(input) {
    const source = input || {};
    const out = {};
    TYPO_ROLES.forEach((role) => {
        const base = TYPO_DEFAULTS[role];
        const value = source[role] || {};
        out[role] = {
            size: clampNumber(value.size, 50, 220, base.size),
            lineHeight: clampNumber(value.lineHeight, 80, 220, base.lineHeight),
            letterSpacing: clampNumber(value.letterSpacing, -3, 14,
                base.letterSpacing),
            bold: value.bold === undefined ? base.bold : !!value.bold
        };
    });
    return out;
}

function typoFor(state, role) {
    return normalizeTypography(state && state.typography)[role]
        || TYPO_DEFAULTS.text;
}

function typoSize(base, typo) {
    return Math.max(6, base * typo.size / 100);
}

/*
 * The default subtitle is blank. Decree wording from old defaults
 * never comes back through a saved design, on any page.
 */
const LEGACY_SUBTITLES = [
    'public holidays and joint leave',
    'public holidays and joint leave, straight from the official decree',
    'hari libur nasional dan cuti bersama',
    'hari libur nasional dan cuti bersama, langsung dari keputusan resmi'
];

function isLegacySubtitle(text) {
    const clean = String(text || '').trim().toLowerCase()
        .replace(/\.$/, '');
    return LEGACY_SUBTITLES.indexOf(clean) !== -1;
}

function stripLegacySubtitle(state) {
    if (!state) return state;
    if (isLegacySubtitle(state.subtitle)) state.subtitle = '';
    (state.elements || []).forEach((el) => {
        if (el.type === 'subtitle' && isLegacySubtitle(el.text)) {
            el.text = '';
        }
    });
    (state.pages || []).forEach((page) => {
        if (page.state) stripLegacySubtitle(page.state);
    });
    return state;
}

function normalizeOptionDefaults(state) {
    if (!state) return state;
    /* Holiday names belong in the notes, never on the date.
     * The radio choice is off, per month, or per year; a saved
     * design with the old date-label toggle on, or the old
     * notes toggle on, migrates to per month. */
    if (['off', 'month', 'year'].indexOf(state.holidayNotesMode) === -1) {
        state.holidayNotesMode = state.showList || state.showHolidayLabel
            ? 'month' : 'off';
    }
    delete state.showHolidayLabel;
    state.showList = state.holidayNotesMode !== 'off';
    if (state.showLegend === undefined) state.showLegend = true;
    if (state.showAdjacent === undefined) state.showAdjacent = true;
    if (state.showJavanese === undefined) {
        state.showJavanese = !!state.showWeton;
    }
    if (state.colors && state.colors.joint && state.colors.holiday
        && state.colors.joint.toLowerCase()
            === state.colors.holiday.toLowerCase()) {
        state.colors.joint = '#b45309';
    }
    (state.pages || []).forEach((page) => {
        if (page.state) normalizeOptionDefaults(page.state);
    });
    return state;
}

/* Desk layouts are one month per page; the notes radio still
 * offers off, per month, and per year there. */
function monthBasedLayout(state) {
    return !!state && (state.layout === 'month'
        || state.layout === 'month-side');
}

function holidayNotesVisible(state) {
    if (!state || state.blank || state.coverPage
        || state.holidayNotesOff || !state.showHolidays
        || state.country === 'none') return false;
    return state.holidayNotesMode === 'month'
        || state.holidayNotesMode === 'year' || !!state.showList;
}

/* Notes columns follow the width the notes actually get, so a
 * side layout never squeezes three columns into half a sheet. */
function holidayNoteColumns(width) {
    return width >= 1050 ? 3 : width >= 620 ? 2 : 1;
}

/* Per month on a multi-month sheet means the notes sit under
 * each month itself, like a printed wall calendar. Per year
 * stays one list under the whole sheet. */
function monthNotesUnderMonths(state, monthCount) {
    return holidayNotesVisible(state)
        && state.holidayNotesMode === 'month' && monthCount > 1;
}

/*
 * Per month notes are one group per month with a heading, and
 * the date inside a group is just the day. Per year is one flat
 * list, so each entry carries a short month. A single month
 * page needs neither heading nor month name.
 */
function holidayNoteGroups(items, monthCount, mode, monthName, displayName) {
    const grouped = monthCount > 1 && mode !== 'year';
    const groups = [];
    (items || []).forEach((item) => {
        const month = Number(item.date.slice(5, 7));
        const name = monthName(month - 1);
        const entry = { item,
            dateLabel: grouped || monthCount === 1
                ? String(Number(item.date.slice(8)))
                : Number(item.date.slice(8)) + ' '
                    + (name.length > 4 ? name.slice(0, 3) : name),
            name: displayName(item) };
        const key = item.date.slice(0, 7);
        const last = groups[groups.length - 1];
        if (grouped && (!last || last.key !== key)) {
            groups.push({ key,
                heading: name + ' ' + item.date.slice(0, 4),
                entries: [entry] });
        } else if (grouped) {
            last.entries.push(entry);
        } else {
            groups.push({ key: item.date, heading: '', entries: [entry] });
        }
    });
    return groups;
}

/*
 * Split note units into columns in reading order, keeping each
 * unit whole and the tallest column as short as possible. A
 * month group never breaks across columns or leaves its
 * heading stranded at a column foot.
 */
function partitionHolidayNotes(units, cols) {
    const count = Math.max(1, Math.min(cols || 1, units.length || 1));
    if (!units.length) return [[]];
    const prefix = [0];
    units.forEach((unit) => {
        prefix.push(prefix[prefix.length - 1] + unit.height);
    });
    const best = [];
    const cut = [];
    for (let k = 0; k <= count; k++) {
        best.push(new Array(units.length + 1).fill(Infinity));
        cut.push(new Array(units.length + 1).fill(0));
    }
    best[0][0] = 0;
    for (let k = 1; k <= count; k++) {
        for (let i = k; i <= units.length; i++) {
            for (let j = k - 1; j < i; j++) {
                const value = Math.max(best[k - 1][j],
                    prefix[i] - prefix[j]);
                if (value < best[k][i]) {
                    best[k][i] = value;
                    cut[k][i] = j;
                }
            }
        }
    }
    const columns = [];
    let end = units.length;
    for (let k = count; k >= 1; k--) {
        const start = cut[k][end];
        columns.unshift(units.slice(start, end));
        end = start;
    }
    return columns;
}

/*
 * Legend entries for the picked language and country. Joint leave
 * is an Indonesian pack entry only; today is marked on the date
 * itself and never gets a legend row.
 */
function legendEntries(legend, language, country, colors, fallback) {
    const words = (legend && (legend[language] || legend.en)) || {};
    const national = words[country] || words.generic
        || (fallback && fallback.national)
        || 'National holiday';
    const entries = [[colors.holiday, national]];
    if (country === 'id') {
        entries.push([colors.joint, words.joint
            || (fallback && fallback.joint_leave) || 'Joint leave']);
    }
    return entries;
}

function holidayDisplayName(holiday, jointLabel, language, mode, translations) {
    if (!holiday) return '';
    let name = holiday.name;
    if (mode !== 'official' && translations && translations[name]) {
        const row = translations[name];
        name = row[mode === 'english' ? 'en' : language]
            || row.en || name;
    }
    return holiday.type === 'joint_leave'
        ? jointLabel + ' ' + name : name;
}

/*
 * Javanese (Sultan Agung) date for a Gregorian day. Anchor:
 * 1 Suro 1959 Dal is Friday Kliwon, 27 June 2025. Windu leap
 * years are Ehe, Dal, and Jimakir (355 days, Besar has 30);
 * odd months have 30 days, even months 29. The Jimakir year
 * before a new kurup (1866, 1986, ...) drops its leap day.
 */
const JAVANESE_MONTHS = ['Suro', 'Sapar', 'Mulud', 'Bakda Mulud',
    'Jumadilawal', 'Jumadilakir', 'Rejeb', 'Ruwah', 'Poso', 'Sawal',
    'Selo', 'Besar'];
const PASARAN = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];

function javaneseYearLength(year) {
    const windu = ((year - 1955) % 8 + 8) % 8;
    const leap = windu === 1 || windu === 4 || windu === 7;
    const kurupDrop = ((year - 1866) % 120 + 120) % 120 === 0;
    return leap && !kurupDrop ? 355 : 354;
}

/* Hijri day of month in Arabic-Indic numerals, the small
 * figure printed at the top right of each date cell. */
let hijriDayFormat = null;
function arabicHijriDay(year, month, day) {
    try {
        if (!hijriDayFormat) {
            hijriDayFormat = new Intl.DateTimeFormat(
                'en-u-ca-islamic-umalqura',
                { day: 'numeric', timeZone: 'UTC' });
        }
        const digits = hijriDayFormat.format(
            new Date(Date.UTC(year, month - 1, day)));
        return digits.replace(/[0-9]/g, (digit) =>
            String.fromCharCode(0x660 + Number(digit)));
    } catch (e) {
        return '';
    }
}

function javaneseDate(year, month, day) {
    const anchor = Date.UTC(2025, 5, 27);
    let offset = Math.round(
        (Date.UTC(year, month - 1, day) - anchor) / 86400000);
    const pasaran = PASARAN[((4 + offset) % 5 + 5) % 5];
    let jYear = 1959;
    while (offset >= javaneseYearLength(jYear)) {
        offset -= javaneseYearLength(jYear);
        jYear++;
    }
    while (offset < 0) {
        jYear--;
        offset += javaneseYearLength(jYear);
    }
    const leap = javaneseYearLength(jYear) === 355;
    let jMonth = 0;
    for (;;) {
        const monthLength = jMonth === 11
            ? (leap ? 30 : 29) : (jMonth % 2 === 0 ? 30 : 29);
        if (offset < monthLength) break;
        offset -= monthLength;
        jMonth++;
    }
    return { day: offset + 1, month: jMonth + 1,
        monthName: JAVANESE_MONTHS[jMonth], year: jYear, pasaran };
}

/*
 * Adjacent-month days for the partial first and last weeks, like a
 * printed calendar: the empty cells before the 1st show the tail of
 * the previous month and the empty cells after the last day show
 * the head of the next. Whole empty weeks stay empty, so a short
 * month never grows a second month underneath it.
 */
function adjacentDays(year, month, weekStart) {
    const first = new Date(Date.UTC(year, month - 1, 1));
    const lead = weekStart === 'sunday'
        ? first.getUTCDay() : (first.getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const prevDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
    const cells = [];
    for (let cell = 0; cell < lead; cell++) {
        cells.push({ cell, day: prevDays - lead + 1 + cell });
    }
    const lastCell = lead + days - 1;
    const trail = (7 - (lastCell % 7) - 1) % 7;
    for (let i = 1; i <= trail; i++) {
        cells.push({ cell: lastCell + i, day: i });
    }
    return cells;
}

/*
 * One size for every date in the month, holiday or not. The size
 * follows the cell, so a big single-month sheet gets big numbers
 * instead of stopping at a fixed cap, and the cell width bounds it
 * so two digits always fit a resized calendar element.
 */
function dayNumberSize(baseCellH, cellW, typo, elScale) {
    const byHeight = typoSize(Math.max(13, baseCellH * 0.36), typo);
    return Math.min(byHeight, Math.max(13, cellW * 0.38)) * elScale;
}

function holidayCellLayout(cellH, numSize, style, extraTop, hideMarker) {
    const numberBaseline = numSize * 1.15;
    const markerSize = Math.max(6, Math.min(16, numSize * 0.2));
    const markerY = style === 'dot' && !hideMarker
        ? numberBaseline + 7 + (extraTop || 0) : null;
    return { numberBaseline, markerY, markerSize };
}

const SIZE_PRESETS = {
    'a4-portrait': [1240, 1754],
    'a4-landscape': [1754, 1240],
    'a3-portrait': [1754, 2480],
    'a3-landscape': [2480, 1754],
    'square': [1080, 1080],
    'story': [1080, 1920]
};

function normalizeDesignSize(state) {
    const preset = SIZE_PRESETS[state && state.sizePreset];
    if (preset) return { preset: state.sizePreset, width: preset[0], height: preset[1] };
    if (state && state.sizePreset === 'custom') {
        return { preset: 'custom',
            width: Math.round(clampNumber(state.designWidth, 320, 6000, 0)),
            height: Math.round(clampNumber(state.designHeight, 320, 6000, 0)) };
    }
    return { preset: 'auto', width: 0, height: 0 };
}

function monthSequence(year, startMonth, count) {
    const months = [];
    for (let i = 0; i < count; i++) {
        const offset = startMonth - 1 + i;
        months.push([year + Math.floor(offset / 12), offset % 12 + 1]);
    }
    return months;
}

/*
 * Keep the shown months inside the admin-supported years: the start
 * year clamps into the list and the month count shrinks so the last
 * shown month never passes December of the last supported year.
 */
function clampToYears(state, years) {
    if (!years || !years.length) return state;
    const min = Math.min(...years);
    const max = Math.max(...years);
    state.year = Math.max(min, Math.min(max, Number(state.year) || min));
    state.startMonth = Math.max(1, Math.min(12, Number(state.startMonth) || 1));
    const available = (max - state.year) * 12 + (13 - state.startMonth);
    state.months = Math.max(1, Math.min(12, Number(state.months) || 1, available));
    return state;
}

/*
 * Merge a template preset into builder state: design fields only,
 * the visitor year, country, language, and texts are kept. Months
 * follow the preset layout and the result clamps to supported years.
 */
function applyTemplate(state, preset, monthCounts, years, defaults) {
    const settings = (preset && preset.settings) || {};
    Object.keys(settings).forEach((key) => {
        if (key !== 'colors' && key !== 'showHolidayLabel'
            && key !== 'showAdjacent') {
            state[key] = settings[key];
        }
    });
    delete state.showHolidayLabel;
    if (state.showAdjacent === undefined) state.showAdjacent = true;
    if (settings.holidayNotesMode === undefined
        && settings.showList !== undefined) {
        state.holidayNotesMode = settings.showList ? 'month' : 'off';
    }
    if (['off', 'month', 'year'].indexOf(state.holidayNotesMode) === -1) {
        state.holidayNotesMode = state.showList ? 'month' : 'off';
    }
    state.showList = state.holidayNotesMode !== 'off';
    delete state.holidayNotesOff;
    state.colors = { ...state.colors, ...(settings.colors || {}) };
    state.typography = normalizeTypography(settings.typography);
    if (!settings.bgMode) state.bgMode = 'color';
    if (!settings.bgPattern) state.bgPattern = 'plain';
    /* A template never inherits the previous background photo. */
    state.bgImage = false;
    /* A template owns its sheet size. Keeping a previous custom
     * size squeezed or clipped the preset composition. */
    state.blank = false;
    /* Fixed sheet per layout: every month/page of a template has
     * exactly the same height, whatever its holidays are. */
    /* Predefined print sheets at 150 dpi design size; export at
     * 2x is exactly 300 dpi. Wall: A3 portrait/landscape.
     * Desk: A4 landscape. No dynamic height, ever. */
    const sheet = {
        'month': preset.kind === 'desk'
            ? [1754, 1240, 'a4'] : [1754, 2480, 'a3'],
        'month-side': [1754, 1240, 'a4'],
        'two-months': [1754, 2480, 'a3'],
        'three-months': [2480, 1754, 'a3'],
        'six-months': [1754, 2480, 'a3'],
        'twelve-grid': [2480, 1754, 'a3'],
        'twelve-poster': [1754, 2480, 'a3'],
        'descending': [1240, 1754, 'a4']
    }[state.layout] || [1754, 2480, 'a3'];
    state.printSize = settings.printSize || sheet[2];
    state.sizePreset = settings.sizePreset || 'custom';
    state.designWidth = settings.designWidth || sheet[0];
    state.designHeight = settings.designHeight || sheet[1];
    state.months = (monthCounts && monthCounts[state.layout]) || state.months || 1;
    state.startMonth = 1;
    state.gridStyle = 'none';
    if (defaults) {
        if (!String(state.headerTitle || '').trim()) {
            state.headerTitle = defaults.headerTitle || '';
        }
        if (!String(state.subtitle || '').trim()
            && !isLegacySubtitle(defaults.subtitle)) {
            state.subtitle = defaults.subtitle || '';
        }
    }
    return clampToYears(normalizeOptionDefaults(state), years);
}

/*
 * Editor element model. Core elements mirror the printed-calendar
 * parts; visitors can move/resize them and add their own text and
 * image elements on top. Positions are design coordinates, the same
 * space the canvas draws in, so export needs no conversion.
 */
function defaultElements(state, g) {
    const pad = g.pad;
    const gap = g.gap;
    const sideW = state.layout === 'month-side' ? Math.round(g.w * 0.34) : 0;
    const gridW = g.w - pad * 2 - (sideW ? sideW + gap : 0);
    const rows = Math.ceil(g.months.length / g.cols);
    const blockH = g.titleH + g.weekdayH + 6 * g.cellH
        + (g.monthNoteH || 0);
    const monthsH = rows * blockH + (rows - 1) * gap;
    const headerY = sideW ? pad : 0;
    const calendarY = g.headerH ? g.headerH + gap : pad;
    const calendarH = monthsH + (g.legendH ? gap + g.legendH : 0);
    const listY = calendarY + calendarH + (g.listH ? gap : 0);
    const footerY = listY + (g.listH ? g.listH + gap : gap);
    const headerBoxW = sideW || g.w - pad * 2;
    const headerBoxH = sideW ? blockH : g.headerH;
    const headerInset = Math.min(36, Math.max(16, headerBoxW * 0.055));
    const textZone = { yeargrid: 0.56, modular: 0.5, blackposter: 0.52,
        redframe: 0.48, numerals: 0.56, hero: 0.56, editorial: 0.72,
        bauhaus: 0.52, neon: 0.56, pastel: 0.68, botanical: 0.54,
        ocean: 0.56, contact: 0.5,
        classicid: 0.56 }[state.designStyle] || 0.56;
    const textW = sideW ? headerBoxW - headerInset * 2
        : headerBoxW * textZone;
    const baseTitleSize = Math.max(Math.min(24, headerBoxH * 0.28),
        Math.min(64, (g.w - pad * 2) * 0.055, headerBoxH * 0.3,
            Math.max(18, headerBoxH - 106)));
    const subtitleSize = Math.max(Math.min(13, headerBoxH * 0.14),
        Math.min(20, headerBoxH * 0.105));
    const titleY = headerY + (headerBoxH >= 120
        ? Math.max(34, Math.min(
            headerBoxH - baseTitleSize - subtitleSize - 48,
            headerBoxH * 0.3))
        : headerBoxH * 0.16);
    /* A long title shrinks or wraps inside its own zone instead
     * of running past the sheet edge: the fitted size and line
     * count decide the box height the subtitle sits under. */
    const titleAvailH = Math.max(40,
        (sideW ? headerBoxH * 0.5 : headerBoxH) - (titleY - headerY)
        - (String(state.subtitle || '').trim()
            ? subtitleSize * typoFor(state, 'subtitle').size / 100 * 1.6
                + 16 : 14));
    const titleTypoScale = typoFor(state, 'title').size / 100;
    const titleFit = fitTitleSize(state.headerTitle || '', textW,
        baseTitleSize * titleTypoScale, titleAvailH);
    const titleSize = titleFit.size / titleTypoScale;
    const titleBoxH = Math.round(titleFit.size * 1.18
        + (titleFit.lines - 1) * titleFit.size * 1.1);
    const subtitleY = titleY + titleBoxH + 4;
    const headerX = sideW ? g.w - sideW : pad;
    const titleAlign = state.titleAlign || 'left';
    const textX = sideW ? headerX + headerInset
        : titleAlign === 'center'
            ? headerX + (headerBoxW - textW) / 2
            : titleAlign === 'right'
                ? headerX + headerBoxW - headerInset - textW
                : headerX + headerInset;
    const subtitleLines = Math.max(1, Math.min(3, Math.ceil(
        String(state.subtitle || '').length * subtitleSize * 0.52
        / Math.max(80, textW))));
    const subtitleAvailH = Math.max(8,
        headerBoxH - (subtitleY - headerY) - 6);
    const subtitleH = Math.min(subtitleAvailH,
        Math.max(Math.min(subtitleSize + 4, subtitleAvailH),
            subtitleLines * subtitleSize * 1.3 + 6));
    const base = { hidden: false, dirty: false, fit: 'cover', align: 'left', bold: false };
    const headSection = state.coverPage ? 'cover' : 'header';
    const elements = [
        { ...base, id: 'headerImage', type: 'headerImage', z: 0,
            sectionId: headSection,
            x: sideW ? g.w - sideW : 0, y: sideW ? 0 : headerY,
            w: sideW || g.w, h: sideW ? g.h : headerBoxH,
            hidden: !state.showHeader },
        { ...base, id: 'calendar', type: 'calendar', x: pad, y: calendarY,
            w: gridW, h: calendarH, z: 1, sectionId: 'calendar',
            hidden: !!state.blank },
        { ...base, id: 'list', type: 'list', x: pad, y: listY,
            w: gridW, h: g.listH || 60, z: 2, sectionId: 'holidays',
            hidden: !holidayNotesVisible(state)
                || monthNotesUnderMonths(state, g.months.length) },
        { ...base, id: 'title', type: 'title', z: 3, bold: true,
            sectionId: headSection,
            x: textX,
            y: titleY,
            w: textW, h: titleBoxH,
            text: state.headerTitle || '',
            fontSize: Math.floor(titleSize * 10) / 10,
            color: readableOn((state.colors && state.colors.title) || '#ffffff',
                headerSurface(state), 4.5),
            align: state.titleAlign || 'left',
            hidden: !state.showHeader },
        { ...base, id: 'subtitle', type: 'subtitle', z: 4,
            sectionId: headSection,
            x: textX,
            y: subtitleY,
            w: textW, h: Math.round(subtitleH),
            text: state.subtitle || '', fontSize: Math.round(subtitleSize),
            color: readableOn((state.colors && state.colors.subtitle) || '#e8eef7',
                headerSurface(state), 4.5),
            align: state.titleAlign || 'left',
            hidden: !state.showHeader },
        { ...base, id: 'year', type: 'year', z: 6, bold: true,
            sectionId: headSection,
            x: sideW ? g.w - sideW + headerInset
                : state.designStyle === 'editorial' ? pad
                : ['hero', 'ocean'].indexOf(state.designStyle) !== -1
                    ? pad + headerInset
                    : Math.max(pad, g.w - pad
                        - Math.min(380, headerBoxW * 0.38) - headerInset),
            y: headerY + (sideW ? headerBoxH * 0.52
                : state.designStyle === 'editorial'
                    ? Math.max(8, headerBoxH - 92)
                    : ['hero', 'ocean'].indexOf(state.designStyle) !== -1
                        ? Math.max(8, headerBoxH - 96)
                        : headerBoxH * 0.16),
            w: sideW ? headerBoxW - headerInset * 2
                : state.designStyle === 'editorial' ? gridW
                : Math.min(380, headerBoxW * 0.38),
            h: Math.round(Math.max(34,
                Math.min(118, headerBoxH * 0.58))) + 10,
            text: String(state.year),
            fontSize: Math.round(Math.max(28,
                Math.min(110, headerBoxH * 0.55, g.w * 0.085))),
            color: readableOn((state.colors && state.colors.title)
                || state.colors.text, headerSurface(state), 3),
            align: sideW || ['hero', 'ocean', 'contact']
                .indexOf(state.designStyle) !== -1 ? 'left'
                : state.designStyle === 'editorial' ? 'center' : 'right',
            hidden: !state.showHeader },
        { ...base, id: 'footer', type: 'footer', z: 5, align: 'center',
            sectionId: 'footer',
            x: pad, y: footerY, w: gridW, h: g.footerH || 34,
            text: state.footerText || '', fontSize: 17,
            color: readableOn(state.colors.text, state.colors.bg, 4.5),
            hidden: !state.footerText }
    ];
    return elements;
}

/*
 * Rough bold-text width in em units, wide enough that the fit
 * below errs on the safe side for the display fonts templates
 * use. Spaces and narrow glyphs count less than capitals.
 */
function estimateTextEm(text) {
    return String(text || '').split('').reduce((sum, ch) => {
        if (ch === ' ') return sum + 0.32;
        if ('iljtf.,:;!|\''.indexOf(ch) !== -1) return sum + 0.34;
        if ('mwMW'.indexOf(ch) !== -1) return sum + 0.92;
        if (ch >= 'A' && ch <= 'Z') return sum + 0.72;
        return sum + 0.58;
    }, 0);
}

/*
 * Largest title size at or under the template base whose wrapped
 * lines fit the title zone width and the header height left for
 * it, so a long site or custom title never paints off the sheet.
 */
function fitTitleSize(text, boxW, baseSize, availH) {
    const em = Math.max(1, estimateTextEm(text));
    const width = Math.max(60, boxW || 60);
    const height = Math.max(36, availH || 36);
    const minSize = height < 60 ? 10 : 18;
    for (let size = Math.round(baseSize); size >= minSize; size--) {
        const lines = Math.max(1, Math.ceil(em * size / (width * 0.98)));
        const needed = size * 1.18 + (lines - 1) * size * 1.1;
        if (needed <= height) return { size, lines };
    }
    const size = minSize;
    return { size, lines: Math.max(1,
        Math.ceil(em * size / (width * 0.98))) };
}

/*
 * The part of a text element that lies on the sheet. Saved or
 * resized geometry can leave a title box hanging past the edge;
 * wrapping and clipping to the visible part keeps every glyph
 * readable instead of cut off at the canvas border. The element
 * itself keeps its geometry, so the editor overflow badge and
 * clamp action still describe the real box.
 */
function textDrawBox(el, g) {
    if (!g || !g.w || !g.h || normalizeRotation(el.rotation)) {
        return { x: el.x, y: el.y, w: el.w, h: el.h };
    }
    const x = Math.max(0, el.x);
    const y = Math.max(0, el.y);
    const w = Math.min(g.w, el.x + el.w) - x;
    const h = Math.min(g.h, el.y + el.h) - y;
    if (w < 24 || h < 12) return null;
    return { x, y, w, h };
}

/* Sideways shift that brings a label rect inside its bounds. */
function labelShift(rect, bounds) {
    if (rect.left < bounds.left) return bounds.left - rect.left;
    if (rect.right > bounds.right) {
        return Math.max(bounds.left - rect.left,
            bounds.right - rect.right);
    }
    return 0;
}

function elementInsideSheet(el, g) {
    return [el.x, el.y, el.w, el.h].every(Number.isFinite)
        && el.w > 0 && el.h > 0 && el.x >= -1 && el.y >= -1
        && el.x + el.w <= g.w + 1 && el.y + el.h <= g.h + 1;
}

/* Scale an element down and move it fully inside the sheet. */
function fitElementToSheet(el, g) {
    const maxW = Math.max(24, g.w - g.pad * 2);
    const maxH = Math.max(24, g.h - g.pad * 2);
    const scale = Math.min(1, maxW / Math.max(1, el.w),
        maxH / Math.max(1, el.h));
    if (scale < 1) {
        el.w = Math.max(24, Math.round(el.w * scale));
        el.h = Math.max(24, Math.round(el.h * scale));
        if (el.fontSize) {
            el.fontSize = Math.max(10, Math.round(el.fontSize * scale));
        }
    }
    el.x = Math.max(g.pad, Math.min(g.w - g.pad - el.w, el.x));
    el.y = Math.max(g.pad, Math.min(g.h - g.pad - el.h, el.y));
    return el;
}

/*
 * A saved core composition from another sheet size can leave the
 * calendar partly outside the page. Repair the whole core bounds
 * to the current default composition, keeping visitor styling, so
 * the calendar is always complete instead of clipped.
 */
function repairCoreElements(elements, defaults, g) {
    const byId = {};
    (elements || []).forEach((el) => { byId[el.id] = el; });
    return defaults.map((def) => {
        const existing = byId[def.id];
        if (!existing) return def;
        if (!existing.dirty) {
            /* Geometry follows the layout, but visitor text is not
             * geometry: a free-text year or caption must survive the
             * swap to the fresh default element. */
            const kept = { ...def };
            if (existing.text !== undefined) kept.text = existing.text;
            if (existing.customText !== undefined) {
                kept.customText = existing.customText;
            }
            if (existing.hiddenByUser !== undefined) {
                kept.hiddenByUser = existing.hiddenByUser;
            }
            kept.hidden = def.hidden || !!existing.hiddenByUser;
            return kept;
        }
        const valid = [existing.x, existing.y, existing.w, existing.h]
            .every(Number.isFinite) && existing.w > 0 && existing.h > 0;
        if (valid && existing.sheetW && existing.sheetH) {
            if (existing.sheetW !== g.w || existing.sheetH !== g.h) {
                existing.x = Math.round(existing.x * g.w / existing.sheetW);
                existing.w = Math.max(24,
                    Math.round(existing.w * g.w / existing.sheetW));
                existing.y = Math.round(existing.y * g.h / existing.sheetH);
                existing.h = Math.max(24,
                    Math.round(existing.h * g.h / existing.sheetH));
                existing.sheetW = g.w;
                existing.sheetH = g.h;
            }
            if (!existing.sectionId && !existing.sectionOff) {
                existing.sectionId = def.sectionId;
            }
            existing.hidden = def.hidden || !!existing.hiddenByUser;
            return existing;
        }
        if (valid && elementInsideSheet(existing, g)) {
            existing.sheetW = g.w;
            existing.sheetH = g.h;
            if (!existing.sectionId && !existing.sectionOff) {
                existing.sectionId = def.sectionId;
            }
            existing.hidden = def.hidden || !!existing.hiddenByUser;
            return existing;
        }
        const repaired = { ...def };
        ['text', 'font', 'fontSize', 'color', 'textColor', 'align', 'bold',
            'italic', 'underline', 'lineHeight', 'letterSpacing', 'fit',
            'flipH', 'flipV', 'groupId', 'sectionId', 'sectionOff',
            'opacity', 'rotation', 'locked',
            'hiddenByUser', 'customText', 'z'].forEach((key) => {
            if (existing[key] !== undefined) repaired[key] = existing[key];
        });
        repaired.hidden = def.hidden || !!existing.hiddenByUser;
        repaired.dirty = false;
        return repaired;
    });
}

/*
 * An added image element without image data is editor state only:
 * it must never reach the canvas, an export, or stored designs.
 */
function pruneEmptyImages(elements, imageIds) {
    const have = imageIds instanceof Set ? imageIds
        : new Set(Array.isArray(imageIds) ? imageIds : Object.keys(imageIds || {}));
    return (elements || []).filter((el) => el.type !== 'background'
        && (el.type !== 'image' || have.has(el.id)));
}

/* The global background is not an element: drop legacy rows. */
function stripBackgroundElements(elements) {
    return (elements || []).filter((el) => el.type !== 'background'
        && el.id !== 'background');
}

/*
 * The subtitle sits just under the title: enough room for title
 * descenders, no dead band between the two lines.
 */
function subtitleGap(titleSize) {
    return Math.round(Math.max(10, Math.min(18, (titleSize || 24) * 0.28)));
}
/*
 * Layer order covers real elements only. The global background
 * sits under the sheet and has no layer, selection, or group.
 */
function normalizeLayerOrder(elements) {
    const sorted = stripBackgroundElements(elements)
        .sort((a, b) => (a.z || 0) - (b.z || 0));
    sorted.forEach((el, i) => { el.z = i; });
    if (Array.isArray(elements)) {
        elements.splice(0, elements.length, ...sorted);
    }
    return elements;
}

function moveLayerOrder(elements, id, action) {
    const sorted = stripBackgroundElements(elements)
        .sort((a, b) => (a.z || 0) - (b.z || 0));
    const index = sorted.findIndex((el) => el.id === id);
    if (index < 0) return false;
    const floor = 0;
    let target = index;
    if (action === 'front') target = sorted.length - 1;
    else if (action === 'forward') target = Math.min(sorted.length - 1, index + 1);
    else if (action === 'backward') target = Math.max(floor, index - 1);
    else if (action === 'back') target = floor;
    else return false;
    if (target === index) return false;
    const [el] = sorted.splice(index, 1);
    sorted.splice(target, 0, el);
    sorted.forEach((item, i) => {
        item.z = i;
        item.dirty = true;
    });
    return true;
}

function nextLayerZ(elements) {
    return (elements || []).reduce(
        (max, el) => Math.max(max, el.z || 0), 0) + 1;
}

/*
 * A free image element: independent of the layout background,
 * sized to its own aspect ratio, cascaded so several uploads
 * do not land exactly on top of each other.
 */
function newImageElement(id, design, naturalW, naturalH, point, index) {
    const maxW = Math.min(420, design.w * 0.45);
    const maxH = Math.min(420, design.h * 0.45);
    const scale = Math.min(maxW / Math.max(1, naturalW),
        maxH / Math.max(1, naturalH), 1);
    const w = Math.max(24, Math.round(naturalW * scale));
    const h = Math.max(24, Math.round(naturalH * scale));
    const offset = (index || 0) * 28;
    const cx = point ? point.x : design.w / 2;
    const cy = point ? point.y : design.h / 2;
    return {
        id, type: 'image',
        x: Math.round(Math.max(-w / 2,
            Math.min(design.w - w / 2, cx - w / 2 + offset))),
        y: Math.round(Math.max(-h / 2,
            Math.min(design.h - h / 2, cy - h / 2 + offset))),
        w, h, z: 0, hidden: false, dirty: true,
        fit: 'cover', align: 'left', bold: false
    };
}

function fixSubtitleGap(elements) {
    const title = (elements || []).find((el) => el.id === 'title');
    const subtitle = (elements || []).find((el) => el.id === 'subtitle');
    if (title && subtitle) {
        const minY = title.y + (title.fontSize || 64)
            + subtitleGap(title.fontSize || 64);
        if (subtitle.y < minY) subtitle.y = minY;
    }
    return elements;
}

let elementSeq = 0;
function uniqueElementId(prefix) {
    elementSeq += 1;
    return prefix + '-' + Date.now() + '-' + elementSeq + '-'
        + Math.random().toString(36).slice(2, 7);
}

function removableElementIds(members) {
    return (members || []).filter((el) => !el.locked
        && (['text', 'image', 'shape', 'line'].indexOf(el.type) !== -1
            || (el.type === 'calendar' && el.id !== 'calendar')))
        .map((el) => el.id);
}

function deleteElements(elements, ids) {
    const remove = new Set(ids || []);
    return (elements || []).filter((el) => !remove.has(el.id));
}

/*
 * A wide text box must not swallow clicks meant for the calendar
 * under it: only the rendered text rect counts as a text hit, the
 * empty part of the box falls through to the element below.
 */
function textHitRect(el) {
    const size = el.fontSize || 24;
    const lines = String(el.text || '').split('\n');
    const longest = lines.reduce((max, line) => Math.max(max, line.length), 0);
    const width = Math.min(el.w,
        longest * size * 0.62 + Math.abs(el.letterSpacing || 0) * longest + 12);
    const height = Math.min(el.h,
        lines.length * size * (el.lineHeight || 118) / 100 + 8);
    const x = el.align === 'center' ? el.x + (el.w - width) / 2
        : el.align === 'right' ? el.x + el.w - width : el.x;
    return { x, y: el.y, w: width, h: height };
}

function resolveClickElement(elements, x, y) {
    const sorted = [...(elements || [])]
        .filter((el) => !el.hidden && el.type !== 'background')
        .sort((a, b) => b.z - a.z);
    const hits = sorted.filter((el) => hitTest([el], x, y));
    if (!hits.length) return null;
    const top = hits[0];
    if (['title', 'subtitle', 'footer', 'year', 'text'].indexOf(top.type) !== -1
        && hits.length > 1) {
        const rect = textHitRect(top);
        if (x < rect.x || x > rect.x + rect.w
            || y < rect.y || y > rect.y + rect.h) {
            return hits[1];
        }
    }
    return top;
}

/*
 * Contextual toolbar sits above the selection, below it when the
 * topbar leaves no room, clamped inside the viewport and clear of
 * the rail. Coordinates are viewport pixels.
 */
function toolbarPlacement(bounds, view, viewport, toolbarSize, insets, sheet) {
    const gap = 12;
    const minX = (insets && insets.left) || 8;
    const minY = (insets && insets.top) || 8;
    const elX = view.x + bounds.x * view.scale;
    const elY = view.y + bounds.y * view.scale;
    const elW = bounds.w * view.scale;
    const elH = bounds.h * view.scale;
    const aboveY = elY - toolbarSize.h - gap;
    const belowY = elY + elH + gap;
    const placement = aboveY >= minY ? 'above' : 'below';
    const sheetLeft = sheet ? view.x + 8 : minX;
    const sheetRight = sheet
        ? view.x + sheet.w * view.scale - toolbarSize.w - 8 : Infinity;
    const clampMinX = Math.max(minX, Math.min(sheetLeft,
        viewport.w - toolbarSize.w - 8));
    const maxX = Math.max(clampMinX, Math.min(
        viewport.w - toolbarSize.w - 8, sheetRight));
    const maxY = Math.max(minY, viewport.h - toolbarSize.h - 8);
    return {
        placement,
        x: Math.round(Math.max(clampMinX,
            Math.min(maxX, elX + elW / 2 - toolbarSize.w / 2))),
        y: Math.round(Math.max(minY,
            Math.min(maxY, placement === 'above' ? aboveY : belowY)))
    };
}

function hitTest(elements, x, y) {
    const sorted = [...elements]
        .filter((el) => !el.hidden && el.type !== 'background')
        .sort((a, b) => b.z - a.z);
    return sorted.find((el) => {
        const cx = el.x + el.w / 2;
        const cy = el.y + el.h / 2;
        const radians = -normalizeRotation(el.rotation) * Math.PI / 180;
        const dx = x - cx;
        const dy = y - cy;
        const localX = cx + dx * Math.cos(radians) - dy * Math.sin(radians);
        const localY = cy + dx * Math.sin(radians) + dy * Math.cos(radians);
        return localX >= el.x && localX <= el.x + el.w
            && localY >= el.y && localY <= el.y + el.h;
    }) || null;
}

/*
 * Drag isolation: the layout background is pinned to the design
 * and can never be moved or resized, by drag, keyboard, or any
 * other path. Moving one element touches only that element.
 */
function moveElement(el, dx, dy, bounds) {
    if (el.type === 'background' || el.locked) return el;
    el.x = Math.max(-el.w / 2, Math.min(bounds.w - el.w / 2, el.x + dx));
    el.y = Math.max(-el.h / 2, Math.min(bounds.h - el.h / 2, el.y + dy));
    el.dirty = true;
    return el;
}

function resizeElement(el, handle, dx, dy, keepAspect) {
    if (el.type === 'background' || el.locked) return el;
    const min = 24;
    const ratio = el.h / el.w;
    if (handle.indexOf('e') !== -1) el.w = Math.max(min, el.w + dx);
    if (handle.indexOf('s') !== -1) el.h = Math.max(min, el.h + dy);
    if (handle.indexOf('w') !== -1) {
        const w = Math.max(min, el.w - dx);
        el.x += el.w - w;
        el.w = w;
    }
    if (handle.indexOf('n') !== -1) {
        const h = Math.max(min, el.h - dy);
        el.y += el.h - h;
        el.h = h;
    }
    if (keepAspect) el.h = Math.max(min, Math.round(el.w * ratio));
    el.dirty = true;
    return el;
}

/*
 * Sections and grouping. Core parts carry a sectionId (header or
 * cover, calendar, holidays, footer) and act as one group until
 * ungrouped (sectionOff). An arbitrary group is a shared groupId
 * and wins over the section while it exists; ungrouping it falls
 * back to the section. Both fields persist in IndexedDB/history
 * with no extra tree to keep in sync. Locked elements never move,
 * resize, rotate, align, or join a group, and the global
 * background is not an element at all.
 */
function elementGroupKey(el) {
    if (!el || el.type === 'background') return null;
    if (el.groupId) return 'group:' + el.groupId;
    if (el.sectionId && !el.sectionOff) return 'section:' + el.sectionId;
    return null;
}

function groupMemberElements(elements, el) {
    const key = elementGroupKey(el);
    if (!key) return el && el.type !== 'background' ? [el] : [];
    return (elements || []).filter((item) => !item.hidden
        && elementGroupKey(item) === key);
}

function isHomogeneousGroup(elements) {
    const members = (elements || []).filter((el) => el.type !== 'background');
    if (!members.length) return false;
    const key = elementGroupKey(members[0]);
    return !!key && members.every((el) => elementGroupKey(el) === key);
}
function normalizeRotation(value) {
    const degrees = Number(value) || 0;
    return ((degrees + 180) % 360 + 360) % 360 - 180;
}

function elementOpacity(el) {
    return clampNumber(el && el.opacity, 0, 1, 1);
}

function elementAabb(el) {
    const rotation = normalizeRotation(el.rotation) * Math.PI / 180;
    if (!rotation) {
        return { x: el.x, y: el.y, w: el.w, h: el.h };
    }
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const cos = Math.abs(Math.cos(rotation));
    const sin = Math.abs(Math.sin(rotation));
    const w = el.w * cos + el.h * sin;
    const h = el.w * sin + el.h * cos;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
}

function selectionBounds(elements) {
    const boxes = (elements || []).filter((el) => !el.hidden)
        .map(elementAabb);
    if (!boxes.length) return null;
    const x = Math.min(...boxes.map((box) => box.x));
    const y = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.w));
    const bottom = Math.max(...boxes.map((box) => box.y + box.h));
    return { x, y, w: right - x, h: bottom - y };
}

function elementsInMarquee(elements, rect) {
    const left = Math.min(rect.x, rect.x + rect.w);
    const top = Math.min(rect.y, rect.y + rect.h);
    const right = Math.max(rect.x, rect.x + rect.w);
    const bottom = Math.max(rect.y, rect.y + rect.h);
    return (elements || []).filter((el) => {
        if (el.hidden || el.locked || el.type === 'background') return false;
        const box = elementAabb(el);
        return box.x < right && box.x + box.w > left
            && box.y < bottom && box.y + box.h > top;
    }).map((el) => el.id);
}

function groupElements(elements, ids, groupId) {
    const wanted = new Set(ids || []);
    const members = (elements || []).filter((el) => wanted.has(el.id)
        && !el.locked && el.type !== 'background');
    if (members.length < 2) return 0;
    members.forEach((el) => {
        el.groupId = groupId;
        el.dirty = true;
    });
    return members.length;
}

function ungroupElements(elements, ids) {
    const wanted = new Set(ids || []);
    const picked = (elements || []).filter((el) => wanted.has(el.id)
        && el.type !== 'background');
    const groups = new Set(picked.filter((el) => el.groupId)
        .map((el) => el.groupId));
    let count = 0;
    if (groups.size) {
        (elements || []).forEach((el) => {
            if (el.groupId && groups.has(el.groupId)) {
                delete el.groupId;
                el.dirty = true;
                count++;
            }
        });
        return count;
    }
    const sections = new Set(picked
        .filter((el) => el.sectionId && !el.sectionOff)
        .map((el) => el.sectionId));
    (elements || []).forEach((el) => {
        if (el.sectionId && sections.has(el.sectionId) && !el.sectionOff) {
            el.sectionOff = true;
            el.dirty = true;
            count++;
        }
    });
    return count;
}

function editableElements(elements) {
    return (elements || []).filter((el) => !el.hidden && !el.locked
        && el.type !== 'background');
}

function moveElements(elements, dx, dy, bounds) {
    const members = editableElements(elements);
    const box = selectionBounds(members);
    if (!box) return members;
    let moveX = dx;
    let moveY = dy;
    if (bounds) {
        moveX = Math.max(-box.w / 2 - box.x,
            Math.min(bounds.w - box.w / 2 - box.x, dx));
        moveY = Math.max(-box.h / 2 - box.y,
            Math.min(bounds.h - box.h / 2 - box.y, dy));
    }
    members.forEach((el) => {
        el.x += moveX;
        el.y += moveY;
        el.dirty = true;
    });
    return members;
}

function resizeElements(elements, handle, dx, dy, keepAspect) {
    const members = editableElements(elements);
    const box = selectionBounds(members);
    if (!box || box.w <= 0 || box.h <= 0) return members;
    let scaleX = 1;
    let scaleY = 1;
    if (handle.indexOf('e') !== -1) scaleX = (box.w + dx) / box.w;
    if (handle.indexOf('w') !== -1) scaleX = (box.w - dx) / box.w;
    if (handle.indexOf('s') !== -1) scaleY = (box.h + dy) / box.h;
    if (handle.indexOf('n') !== -1) scaleY = (box.h - dy) / box.h;
    scaleX = Math.max(24 / box.w, scaleX);
    scaleY = Math.max(24 / box.h, scaleY);
    if (keepAspect) {
        const scale = Math.abs(scaleX - 1) > Math.abs(scaleY - 1)
            ? scaleX : scaleY;
        scaleX = scale;
        scaleY = scale;
    }
    const anchorX = handle.indexOf('w') !== -1 ? box.x + box.w : box.x;
    const anchorY = handle.indexOf('n') !== -1 ? box.y + box.h : box.y;
    members.forEach((el) => {
        el.x = anchorX + (el.x - anchorX) * scaleX;
        el.y = anchorY + (el.y - anchorY) * scaleY;
        el.w = Math.max(12, el.w * scaleX);
        el.h = Math.max(12, el.h * scaleY);
        /* Calendar and holiday list fontSize is a percentage of a
         * box that already scales; pixel fonts scale with the box. */
        if (el.fontSize && el.type !== 'calendar' && el.type !== 'list') {
            const fontScale = Math.sqrt(scaleX * scaleY);
            el.fontSize = Math.max(8, Math.round(el.fontSize * fontScale));
        }
        if (el.thickness) {
            el.thickness = Math.max(1,
                Math.round(el.thickness * Math.sqrt(scaleX * scaleY)));
        }
        el.dirty = true;
    });
    return members;
}

function rotateElements(elements, degrees) {
    const members = editableElements(elements);
    const box = selectionBounds(members);
    if (!box || !degrees) return members;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const radians = degrees * Math.PI / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    members.forEach((el) => {
        const ex = el.x + el.w / 2 - cx;
        const ey = el.y + el.h / 2 - cy;
        el.x = cx + ex * cos - ey * sin - el.w / 2;
        el.y = cy + ex * sin + ey * cos - el.h / 2;
        el.rotation = normalizeRotation(
            normalizeRotation(el.rotation) + degrees);
        el.dirty = true;
    });
    return members;
}

function alignElements(elements, mode, sheet, relative) {
    const members = editableElements(elements);
    if (!members.length || !sheet) return members;
    const grouped = members.length > 1 && isHomogeneousGroup(members);
    const toPage = relative === 'page' || members.length === 1
        || grouped || isHomogeneousGroup(members);
    const box = toPage ? { x: 0, y: 0, w: sheet.w, h: sheet.h }
        : selectionBounds(members);
    if (grouped) {
        /* A group aligns as one unit, keeping member offsets. */
        const own = selectionBounds(members);
        let dx = 0;
        let dy = 0;
        if (mode === 'left') dx = box.x - own.x;
        else if (mode === 'center') dx = box.x + box.w / 2 - (own.x + own.w / 2);
        else if (mode === 'right') dx = box.x + box.w - (own.x + own.w);
        else if (mode === 'top') dy = box.y - own.y;
        else if (mode === 'middle') dy = box.y + box.h / 2 - (own.y + own.h / 2);
        else if (mode === 'bottom') dy = box.y + box.h - (own.y + own.h);
        members.forEach((el) => {
            el.x += dx;
            el.y += dy;
            el.dirty = true;
        });
        return members;
    }
    members.forEach((el) => {
        const own = elementAabb(el);
        if (mode === 'left') el.x += box.x - own.x;
        else if (mode === 'center') {
            el.x += box.x + box.w / 2 - (own.x + own.w / 2);
        } else if (mode === 'right') el.x += box.x + box.w - (own.x + own.w);
        else if (mode === 'top') el.y += box.y - own.y;
        else if (mode === 'middle') {
            el.y += box.y + box.h / 2 - (own.y + own.h / 2);
        } else if (mode === 'bottom') {
            el.y += box.y + box.h - (own.y + own.h);
        }
        el.dirty = true;
    });
    return members;
}

function distributeElements(elements, axis) {
    const members = editableElements(elements);
    if (members.length < 3) return members;
    const horizontal = axis !== 'vertical';
    const sorted = [...members].sort((a, b) => horizontal
        ? (a.x + a.w / 2) - (b.x + b.w / 2)
        : (a.y + a.h / 2) - (b.y + b.h / 2));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const start = horizontal ? first.x + first.w / 2 : first.y + first.h / 2;
    const end = horizontal ? last.x + last.w / 2 : last.y + last.h / 2;
    sorted.forEach((el, i) => {
        const center = start + (end - start) * i / (sorted.length - 1);
        if (horizontal) el.x = center - el.w / 2;
        else el.y = center - el.h / 2;
        el.dirty = true;
    });
    return members;
}

function snapMoveDelta(elements, dx, dy, sheet, threshold) {
    const box = selectionBounds(editableElements(elements));
    if (!box || !sheet) return { dx, dy };
    const limit = threshold || 8;
    const moved = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
    const snapAxis = (value, size, total) => {
        const targets = [0, (total - size) / 2, total - size];
        let best = value;
        let bestDistance = limit + 1;
        targets.forEach((target) => {
            const distance = Math.abs(value - target);
            if (distance <= limit && distance < bestDistance) {
                best = target;
                bestDistance = distance;
            }
        });
        return best;
    };
    return {
        dx: snapAxis(moved.x, moved.w, sheet.w) - box.x,
        dy: snapAxis(moved.y, moved.h, sheet.h) - box.y
    };
}

function clampElementsToSheet(elements, sheet) {
    const members = editableElements(elements);
    let box = selectionBounds(members);
    if (!box || !sheet) return members;
    const scale = Math.min(1, sheet.w / Math.max(1, box.w),
        sheet.h / Math.max(1, box.h));
    if (scale < 1) {
        members.forEach((el) => {
            el.x = box.x + (el.x - box.x) * scale;
            el.y = box.y + (el.y - box.y) * scale;
            el.w = Math.max(12, el.w * scale);
            el.h = Math.max(12, el.h * scale);
            if (el.fontSize && el.type !== 'calendar'
                && el.type !== 'list') {
                el.fontSize = Math.max(8, Math.round(el.fontSize * scale));
            }
            el.dirty = true;
        });
        box = selectionBounds(members);
    }
    const dx = box.x < 0 ? -box.x
        : box.x + box.w > sheet.w ? sheet.w - box.x - box.w : 0;
    const dy = box.y < 0 ? -box.y
        : box.y + box.h > sheet.h ? sheet.h - box.y - box.h : 0;
    members.forEach((el) => {
        el.x += dx;
        el.y += dy;
        el.dirty = true;
    });
    return members;
}

/* Downscale plan for uploaded images before use or storage. */
function compressPlan(width, height, maxDimension) {
    const max = maxDimension || 1920;
    const scale = Math.min(1, max / Math.max(width, height));
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        scaled: scale < 1
    };
}

function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

/*
 * Minimal IndexedDB wrapper for the visitor design. Designs and
 * compressed images live only in the visitor browser.
 */
function createDesignStore(idb) {
    function open() {
        return new Promise((resolve, reject) => {
            const request = idb.open('pkcal-designs', 1);
            request.onupgradeneeded = () => {
                request.result.createObjectStore('designs');
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
    function run(mode, action) {
        return open().then((db) => new Promise((resolve, reject) => {
            const tx = db.transaction('designs', mode);
            const request = action(tx.objectStore('designs'));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        }));
    }
    return {
        get: (key) => run('readonly', (store) => store.get(key)),
        put: (key, value) => run('readwrite', (store) => store.put(value, key)),
        remove: (key) => run('readwrite', (store) => store.delete(key))
    };
}

/* Stage view transform: design coordinates to viewport pixels. */
function fitView(viewportW, viewportH, designW, designH, topInset,
    bottomInset, leftInset, rightInset) {
    const inset = Math.max(0, topInset || 0);
    const bottom = Math.max(0, bottomInset || 0);
    const left = Math.max(0, leftInset || 0);
    const right = Math.max(0, rightInset || 0);
    const availH = Math.max(120, viewportH - inset - bottom);
    const availW = Math.max(120, viewportW - left - right);
    const pad = viewportW < 760 ? 16 : 48;
    const scale = Math.min((availW - pad) / designW,
        (availH - pad) / designH);
    return { scale, x: left + (availW - designW * scale) / 2,
        y: inset + (availH - designH * scale) / 2 };
}

/* Pan clamp: the design can never be scrolled off the stage. */
function clampView(view, viewportW, viewportH, designW, designH) {
    const keep = 80;
    const w = designW * view.scale;
    const h = designH * view.scale;
    return { scale: view.scale,
        x: Math.min(viewportW - keep, Math.max(keep - w, view.x)),
        y: Math.min(viewportH - keep, Math.max(keep - h, view.y)) };
}

/*
 * What a pointer press on an element starts. Stage pan is only
 * for empty stage, Space held, or the middle mouse button; a
 * plain press on an element drags that element alone. The global
 * background has no element press at all.
 */
function pointerDragAction(button, spaceHeld, elementType) {
    if (button === 1 || spaceHeld) return 'pan';
    if (button !== 0) return 'none';
    if (elementType === 'background') return 'none';
    return elementType ? 'element' : 'pan';
}

/*
 * Touch has no Space key and no empty stage once a zoomed sheet
 * fills the phone, so a one-finger drag scrolls the stage unless
 * it starts on a handle or on a selected element that fits the
 * screen. A selected section larger than the viewport is a
 * scroll surface, not a drag target: dragging it would move the
 * calendar instead of reaching the far months. Tap still selects
 * an unselected element, and a selected element that fits the
 * screen still moves by dragging it.
 */
function touchDragAction(alreadySelected, coversViewport, onHandle) {
    if (onHandle) return 'element';
    if (!alreadySelected || coversViewport) return 'pan';
    return 'element';
}

/* Pointer movement in design coordinates at any zoom. */
function dragDelta(startX, startY, clientX, clientY, scale) {
    const safe = scale || 1;
    return { dx: (clientX - startX) / safe, dy: (clientY - startY) / safe,
        moved: Math.hypot(clientX - startX, clientY - startY) >= 4 };
}

/* Inline edit session: live value, commit keeps it, cancel restores. */
function createInlineEdit(original) {
    return { original: String(original || ''), value: String(original || ''),
        done: false };
}
function inlineEditInput(session, value) {
    if (!session.done) session.value = String(value);
    return session.value;
}
function inlineEditCommit(session) {
    session.done = true;
    return session.value;
}
function inlineEditCancel(session) {
    session.done = true;
    return session.original;
}

function zoomAt(view, centerX, centerY, factor) {
    const scale = Math.max(0.05, Math.min(4, view.scale * factor));
    const ratio = scale / view.scale;
    return { scale,
        x: centerX - (centerX - view.x) * ratio,
        y: centerY - (centerY - view.y) * ratio };
}

function isoDate(year, month, day) {
    return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

/*
 * Font values: system preset key ("sans"), Google family
 * ("g:Inter"), or visitor-uploaded custom font ("c:<id>").
 */
function parseFontValue(value) {
    const text = String(value || 'sans');
    if (text.indexOf('g:') === 0) return { kind: 'google', family: text.slice(2) };
    if (text.indexOf('c:') === 0) return { kind: 'custom', id: text.slice(2) };
    return { kind: 'system', key: text };
}

function googleFontUrl(family, weights) {
    const list = weights && weights.length ? weights : [400, 600, 700, 800];
    return 'https://fonts.googleapis.com/css2?family='
        + encodeURIComponent(family).replace(/%20/g, '+')
        + ':wght@' + list.join(';') + '&display=swap';
}

function fontStack(value, systemFonts, customFonts) {
    const parsed = parseFontValue(value);
    const fallback = (systemFonts && systemFonts.sans) || 'sans-serif';
    if (parsed.kind === 'google') return '"' + parsed.family + '", ' + fallback;
    if (parsed.kind === 'custom') {
        const found = (customFonts || []).some((entry) => entry.id === parsed.id);
        return found ? '"PkcalCustom-' + parsed.id + '", ' + fallback : fallback;
    }
    return (systemFonts && systemFonts[parsed.key]) || fallback;
}

const CUSTOM_FONT_MAX_BYTES = 5 * 1024 * 1024;
const CUSTOM_FONT_EXTENSIONS = ['woff2', 'woff', 'ttf', 'otf'];

function validateCustomFont(name, size) {
    const ext = String(name || '').split('.').pop().toLowerCase();
    if (CUSTOM_FONT_EXTENSIONS.indexOf(ext) === -1) return { ok: false, error: 'type' };
    if (!size) return { ok: false, error: 'type' };
    if (size > CUSTOM_FONT_MAX_BYTES) return { ok: false, error: 'size' };
    return { ok: true, error: '' };
}

function customFontDisplayName(filename) {
    const base = String(filename || 'Custom font').replace(/\.[^.]+$/, '');
    const name = base.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    return name || 'Custom font';
}

/*
 * Typed Google Fonts family: collapse whitespace, drop quotes, and
 * title-case only when the visitor typed all lower or all upper, so
 * names like "PT Serif" keep their casing. Returns '' when the name
 * cannot be a family (empty, too long, or illegal characters).
 */
function normalizeGoogleFamily(input) {
    let name = String(input || '').replace(/["']/g, ' ')
        .replace(/\s+/g, ' ').trim();
    if (!name || name.length > 60) return '';
    if (!/^[A-Za-z0-9][A-Za-z0-9 -]*$/.test(name)) return '';
    if (name === name.toLowerCase() || name === name.toUpperCase()) {
        name = name.toLowerCase().replace(/(^|[ -])([a-z])/g,
            (match, sep, letter) => sep + letter.toUpperCase());
    }
    return name;
}

/* Regular-only CSS2 URL for a fetched family: requesting weights a
 * family does not have makes Google answer 400 for a real family. */
function googleFontFetchUrl(family) {
    return 'https://fonts.googleapis.com/css2?family='
        + encodeURIComponent(family).replace(/%20/g, '+')
        + '&display=swap';
}

function filterGoogleFonts(list, query, category) {
    const needle = String(query || '').trim().toLowerCase();
    return (list || []).filter((spec) => {
        if (category && category !== 'all' && spec.category !== category) {
            return false;
        }
        return !needle || spec.family.toLowerCase().indexOf(needle) !== -1;
    });
}

function normalizeHex(input) {
    let hex = String(input || '').trim().toLowerCase();
    if (hex.charAt(0) !== '#') hex = '#' + hex;
    if (/^#[0-9a-f]{3}$/.test(hex)) {
        hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    }
    return /^#[0-9a-f]{6}$/.test(hex) ? hex : '';
}

function hexToHsl(hex) {
    const value = normalizeHex(hex) || '#000000';
    const r = parseInt(value.slice(1, 3), 16) / 255;
    const g = parseInt(value.slice(3, 5), 16) / 255;
    const b = parseInt(value.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const light = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l: Math.round(light * 100) };
    const delta = max - min;
    const sat = light > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    let hue = 0;
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue = Math.round(hue * 60);
    if (hue < 0) hue += 360;
    return { h: hue, s: Math.round(sat * 100), l: Math.round(light * 100) };
}

function hslToHex(h, s, l) {
    const hue = ((Number(h) % 360) + 360) % 360 / 360;
    const sat = Math.max(0, Math.min(100, Number(s))) / 100;
    const light = Math.max(0, Math.min(100, Number(l))) / 100;
    const channel = (n) => {
        const k = (n + hue * 12) % 12;
        const a = sat * Math.min(light, 1 - light);
        const value = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(value * 255).toString(16).padStart(2, '0');
    };
    return '#' + channel(0) + channel(8) + channel(4);
}

function colorLuminance(hex) {
    const value = normalizeHex(hex) || '#000000';
    const channel = (i) => {
        const c = parseInt(value.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3)
        + 0.0722 * channel(5);
}

function contrastRatio(a, b) {
    const first = colorLuminance(a);
    const second = colorLuminance(b);
    return (Math.max(first, second) + 0.05)
        / (Math.min(first, second) + 0.05);
}

/* Template paint guard: keep the chosen hue, move only lightness
 * until text is actually visible on the surface behind it. */
function readableOn(color, background, minimum) {
    const fg = normalizeHex(color) || '#111827';
    const bg = normalizeHex(background) || '#ffffff';
    const target = minimum || 4.5;
    if (contrastRatio(fg, bg) >= target) return fg;
    const hsl = hexToHsl(fg);
    const step = colorLuminance(bg) < 0.18 ? 2 : -2;
    let light = hsl.l;
    for (let i = 0; i < 60; i++) {
        light = Math.max(0, Math.min(100, light + step));
        const next = hslToHex(hsl.h, hsl.s, light);
        if (contrastRatio(next, bg) >= target || light === 0
            || light === 100) return next;
    }
    return step > 0 ? '#ffffff' : '#111827';
}

function headerSurface(state) {
    const colors = state.colors || {};
    return state.designStyle === 'hero' ? '#e9dcc8'
        : colors.headerBg || '#ffffff';
}

/*
 * Dropdown placement inside the visual viewport: below the
 * trigger when it fits, flipped above when below is too small,
 * height capped to the chosen side so the list scrolls instead
 * of clipping off the top or bottom edge.
 */
function dropdownPlacement(rect, menuH, viewW, viewH) {
    const gap = 6;
    const edge = 8;
    const below = viewH - rect.bottom - edge - gap;
    const above = rect.top - edge - gap;
    const up = below < menuH && above > below;
    const room = Math.max(96, up ? above : below);
    const height = Math.min(340, menuH, room);
    return { up, height,
        top: up ? Math.max(edge, rect.top - gap - height)
            : rect.bottom + gap };
}

/* Keyboard movement inside the custom dropdown list. */
function dropdownNextIndex(current, key, count) {
    if (!count) return -1;
    if (key === 'Home') return 0;
    if (key === 'End') return count - 1;
    if (key === 'ArrowDown') return current < 0 ? 0 : (current + 1) % count;
    if (key === 'ArrowUp') return current < 0 ? count - 1
        : (current - 1 + count) % count;
    return current;
}

function geometry(state, holidayCount) {
    const spec = SPECS[state.layout] || SPECS.month;
    const typo = normalizeTypography(state.typography);
    const size = normalizeDesignSize(state);
    const designW = size.width || spec.w;
    const widthScale = designW / spec.w;
    const months = monthSequence(state.year, state.startMonth, state.months);
    const pad = Math.round(designW * 0.035);
    const gap = Math.round(designW * 0.018);
    const rows = Math.ceil(months.length / spec.cols);
    let titleH = Math.round(spec.titleH * widthScale
        * Math.max(0.7, Math.min(1.9, typo.month.size / 100)));
    let weekdayH = Math.round(spec.weekdayH * widthScale
        * Math.max(0.7, Math.min(1.9, typo.weekday.size / 100)));
    const cellFactor = typo.day.size / 100;
    let cellH = Math.round(spec.cellH * widthScale
        * Math.max(0.75, Math.min(1.7, cellFactor)));
    const blockH = titleH + weekdayH + 6 * cellH;
    let monthsH = rows * blockH + (rows - 1) * gap;
    let headerH = 0;
    if (state.showHeader && state.layout !== 'month-side') {
        const styleHeader = { yeargrid: 190, modular: 220, blackposter: 250,
            redframe: 240, numerals: 250, hero: 220, editorial: 230,
            bauhaus: 240, neon: 250, pastel: 230, botanical: 240,
            ocean: 240, contact: 360,
            classicid: 210 }[state.designStyle] || 188;
        const baseHeader = widthScale * (state.layout === 'twelve-poster'
            ? (state.headerImage ? 360 : 220)
            : (state.headerImage ? 260 : styleHeader));
        const titleExtra = Math.max(0, typo.title.size - 100) * 0.9
            + Math.max(0, typo.subtitle.size - 100) * 0.35;
        headerH = Math.round(baseHeader + titleExtra);
    }
    let legendH = state.showHolidays && state.showLegend !== false
        && state.country !== 'none'
        ? Math.round(36 * Math.max(0.8, Math.min(1.8, typo.list.size / 100))) : 0;
    const listW = designW - pad * 2
        - (state.layout === 'month-side'
            ? Math.round(designW * 0.34) + gap : 0);
    const listCols = holidayNoteColumns(listW);
    const underMonths = monthNotesUnderMonths(state, months.length);
    let listH = 0;
    let monthNoteH = 0;
    if (underMonths) {
        /* Every month block keeps the same width and height:
         * the notes area under each month is one uniform height,
         * sized for the busiest month, and a dense month shrinks
         * its note type to fit instead of growing taller. */
        const monthW = (listW - (spec.cols - 1) * gap) / spec.cols;
        /* Notes flow as one compact paragraph under the month,
         * like a printed calendar, so a busy month needs a few
         * lines instead of a column of entries. */
        const chars = Math.max(16,
            monthW / (7.6 * typo.list.size / 100));
        const listLineH = 16 * typo.list.size / 100
            * typo.list.lineHeight / 100;
        const items = Array.isArray(holidayCount) ? holidayCount : null;
        let maxLines = 0;
        if (items) {
            const groups = holidayNoteGroups(items, months.length,
                'month', () => 'Month',
                (item) => item.name
                    + (item.type === 'joint_leave'
                        ? ' joint leave' : ''));
            groups.forEach((group) => {
                const total = group.entries.reduce((sum, entry) =>
                    sum + entry.dateLabel.length + entry.name.length + 3, 0);
                maxLines = Math.max(maxLines,
                    Math.ceil(total / chars));
            });
        } else {
            const perMonth = Math.ceil(holidayCount / months.length);
            maxLines = Math.ceil(perMonth * 45 / chars);
        }
        monthNoteH = maxLines
            ? Math.round(12 + maxLines * listLineH) : 0;
        monthsH += rows * monthNoteH;
    } else if (holidayNotesVisible(state)) {
        const colW = (listW - (listCols - 1) * gap) / listCols;
        /* The date sits in its own gutter and the name wraps
         * beside it, matching drawList. */
        const gutter = (months.length > 1
            && state.holidayNotesMode === 'year' ? 68 : 38)
            * typo.list.size / 100;
        const chars = Math.max(12,
            (colW - gutter) / (7.6 * typo.list.size / 100));
        const listLineH = 16 * typo.list.size / 100
            * typo.list.lineHeight / 100;
        const items = Array.isArray(holidayCount) ? holidayCount : null;
        let tallest;
        if (items) {
            const groups = holidayNoteGroups(items, months.length,
                state.holidayNotesMode, () => 'Month',
                (item) => item.name
                    + (item.type === 'joint_leave'
                        ? ' joint leave' : ''));
            const units = groups.map((group) => ({
                height: (group.heading ? 1.5 : 0)
                    + group.entries.reduce((sum, entry) => sum
                        + Math.max(1, Math.ceil(entry.name.length / chars))
                        + 0.32, 0)
            }));
            tallest = partitionHolidayNotes(units, listCols)
                .reduce((max, column) => Math.max(max,
                    column.reduce((sum, unit) => sum + unit.height, 0)), 0);
        } else {
            const headings = months.length > 1
                && state.holidayNotesMode !== 'year'
                ? Math.min(months.length, holidayCount) : 0;
            const linesPerItem = Math.max(1, Math.ceil(42 / chars));
            tallest = Math.ceil(Math.max(1, holidayCount + headings)
                / listCols) * (linesPerItem + 0.32);
        }
        listH = Math.round(44 * typo.list.size / 100
            + tallest * listLineH + 6);
    }
    let footerH = state.footerText
        ? Math.round(38 * Math.max(0.8, Math.min(1.9, typo.footer.size / 100))) : 0;
    const naturalListH = listH;
    const naturalMonthNoteH = monthNoteH;
    let baseScale = 1;
    const sections = (headerH ? 1 : 0) + (legendH ? 1 : 0) + (listH ? 1 : 0) + (footerH ? 1 : 0);
    let h = pad + (headerH ? 0 : pad) + headerH + monthsH + legendH + listH + footerH + sections * gap;
    if (size.height) {
        const contentH = Math.max(120, size.height - pad - (headerH ? 0 : pad) - sections * gap);
        const naturalH = headerH + monthsH + legendH + listH + footerH;
        if (naturalH <= contentH) {
            const available = contentH - (naturalH - monthsH);
            cellH = Math.max(12,
                ((available - (rows - 1) * gap) / rows
                    - monthNoteH - titleH - weekdayH) / 6);
        } else {
            /* Exact sheet height wins: shrink every section into
             * the sheet instead of forcing a minimum cell height
             * and pushing the list or calendar off the page. */
            const share = contentH / naturalH;
            if (headerH) {
                headerH = Math.round(Math.min(headerH,
                    Math.max(Math.min(150, contentH * 0.3),
                        headerH * share)));
            }
            if (legendH) {
                legendH = Math.round(Math.min(legendH,
                    Math.max(Math.min(36, contentH * 0.08),
                        legendH * share)));
            }
            if (footerH) {
                footerH = Math.round(Math.min(footerH,
                    Math.max(Math.min(36, contentH * 0.08),
                        footerH * share)));
            }
            const remaining = Math.max(36,
                contentH - headerH - legendH - footerH);
            /* Holiday list text stays at full readable size:
             * it gets its natural height and the month cells
             * give up the space, they have far more of it. */
            const listAlloc = listH
                ? Math.min(naturalListH, remaining * 0.5) : 0;
            const monthsAlloc = remaining - listAlloc;
            if (listH) listH = Math.round(listAlloc);
            const blockAlloc = Math.max(12,
                (monthsAlloc - (rows - 1) * gap) / rows);
            const monthScale = Math.min(1,
                blockAlloc / Math.max(1, blockH + monthNoteH));
            baseScale = monthScale;
            monthNoteH = Math.round(monthNoteH * monthScale);
            const gridAlloc = Math.max(12, blockAlloc - monthNoteH);
            titleH = Math.min(titleH * monthScale, gridAlloc * 0.2);
            weekdayH = Math.min(weekdayH * monthScale, gridAlloc * 0.16);
            cellH = Math.max(1, (gridAlloc - titleH - weekdayH) / 6);
        }
        h = size.height;
    }
    return { w: designW, h: Math.round(h), pad, gap, cols: spec.cols, cellH,
        titleH, weekdayH, headerH, legendH,
        listH, listCols, footerH, months, monthNoteH,
        monthNoteScale: naturalMonthNoteH
            ? Math.min(1, monthNoteH / naturalMonthNoteH) : 1,
        listScale: naturalListH ? Math.min(1, listH / naturalListH) : 1,
        /* Base sizes drive the month, weekday, and day fonts.
         * They shrink with the sheet, or the month title font
         * stays at natural size and overlaps the header. */
        baseCellH: spec.cellH * widthScale * baseScale,
        baseTitleH: spec.titleH * widthScale * baseScale,
        baseWeekdayH: spec.weekdayH * widthScale * baseScale };
}

/* Multi-page designs: each page keeps its own full design state. */
function pageSnapshot(state) {
    const copy = JSON.parse(JSON.stringify(state || {}));
    delete copy.pages;
    delete copy.activePage;
    delete copy.globalEdit;
    delete copy.editLocked;
    return copy;
}
function ensurePages(state) {
    if (!Array.isArray(state.pages) || !state.pages.length) {
        state.pages = [{ id: 'page-1', name: 'Page 1', state: null }];
    }
    state.activePage = Math.max(0, Math.min(state.pages.length - 1,
        state.activePage || 0));
    return state.pages;
}
function syncActivePage(state) {
    ensurePages(state);
    state.pages[state.activePage].state = pageSnapshot(state);
    return state;
}
function loadPageState(state, index) {
    syncActivePage(state);
    const pages = state.pages;
    const next = Math.max(0, Math.min(pages.length - 1, index));
    const loaded = pages[next].state
        ? JSON.parse(JSON.stringify(pages[next].state))
        : pageSnapshot(state);
    loaded.pages = pages;
    loaded.activePage = next;
    loaded.globalEdit = !!state.globalEdit;
    loaded.editLocked = !!state.editLocked;
    return loaded;
}
const STYLE_KEYS = ['font', 'colors', 'typography', 'bgMode', 'bgColor',
    'bgPattern', 'bgPatternColor', 'designStyle', 'accentStyle',
    'gridStyle', 'markerStyle', 'headerColor', 'titleColor',
    'subtitleColor', 'titleAlign', 'size', 'showHijri', 'showJavanese',
    'showArabic', 'showAdjacent',
    'showList', 'holidayNotesMode', 'showLegend'];
function applyStyleToPages(state) {
    syncActivePage(state);
    const style = {};
    STYLE_KEYS.forEach((key) => {
        if (state[key] !== undefined) {
            style[key] = JSON.parse(JSON.stringify(state[key]));
        }
    });
    state.pages.forEach((page) => {
        if (page.state) Object.assign(page.state, JSON.parse(JSON.stringify(style)));
    });
    return state;
}

const CORE_ELEMENT_IDS = ['headerImage', 'calendar', 'list', 'title',
    'subtitle', 'year', 'footer'];
/*
 * Fingerprint of the design itself for the leave confirmation.
 * View state (active page, global-edit mode, view-only lock) and
 * generated non-dirty core elements do not count as a change;
 * asset identity tokens cover replaced images and custom fonts.
 */
function editorFingerprint(state, assets) {
    function normalize(value) {
        if (Array.isArray(value)) return value.map(normalize);
        if (!value || typeof value !== 'object') return value;
        const out = {};
        Object.keys(value).sort().forEach((key) => {
            if (['activePage', 'globalEdit', 'editLocked', 'editing']
                .indexOf(key) !== -1) return;
            if (key === 'elements' && Array.isArray(value[key])) {
                out[key] = value[key]
                    .filter((el) => !el || CORE_ELEMENT_IDS.indexOf(el.id) === -1
                        || el.dirty)
                    .map((el) => {
                        const copy = { ...el };
                        delete copy.z;
                        delete copy.sheetW;
                        delete copy.sheetH;
                        return normalize(copy);
                    });
                return;
            }
            out[key] = normalize(value[key]);
        });
        return out;
    }
    const source = state || {};
    let canonical = normalize(source);
    if (Array.isArray(source.pages) && source.pages.length) {
        /* The top level is a copy of the active page. Fingerprint
         * the pages themselves so switching page is not a change. */
        const fallback = { ...source };
        delete fallback.pages;
        delete fallback.activePage;
        delete fallback.globalEdit;
        delete fallback.editLocked;
        const active = Math.max(0, Math.min(source.pages.length - 1,
            source.activePage || 0));
        canonical = { pages: source.pages.map((page, index) => ({
            id: page && page.id,
            name: page && page.name,
            state: normalize(index === active ? fallback
                : (page && page.state) || fallback)
        })) };
    }
    return JSON.stringify({ state: canonical, assets: assets || [] });
}

const URL_POPUPS = ['templates', 'fonts', 'history', 'preview'];
const URL_SHARE_KEYS = ['template', 'year', 'country', 'lang',
    'holidays', 'legend', 'hijri', 'jawa', 'arab', 'adjacent',
    'title', 'subtitle', 'footer'];
const URL_TEXT_MAX = 160;
function parseUrlState(hash, search) {
    const fromHash = new URLSearchParams(
        String(hash || '').replace(/^#/, ''));
    const fromQuery = new URLSearchParams(
        String(search || '').replace(/^\?/, ''));
    const has = (key) => fromHash.has(key) || fromQuery.has(key);
    const pick = (key) => fromHash.has(key)
        ? fromHash.get(key) : fromQuery.get(key) || '';
    const template = pick('template');
    const popup = pick('popup');
    const year = pick('year');
    const country = pick('country').toLowerCase();
    const lang = pick('lang').toLowerCase();
    const holidays = pick('holidays');
    const toggle = (key) => pick(key) === '1' ? true
        : pick(key) === '0' ? false : null;
    const text = (key) => has(key)
        ? pick(key).slice(0, URL_TEXT_MAX) : null;
    return {
        template: /^[a-z0-9][a-z0-9-]*$/i.test(template) ? template : null,
        year: /^\d{4}$/.test(year) ? Number(year) : null,
        country: country === 'auto' || country === 'none'
            || /^[a-z]{2}$/.test(country) ? country : null,
        lang: /^[a-z]{2}$/.test(lang) ? lang : null,
        holidays: ['off', 'month', 'year'].indexOf(holidays) !== -1
            ? holidays : null,
        legend: toggle('legend'),
        hijri: toggle('hijri'),
        jawa: toggle('jawa'),
        arab: toggle('arab'),
        adjacent: toggle('adjacent'),
        title: text('title'),
        subtitle: text('subtitle'),
        footer: text('footer'),
        share: URL_SHARE_KEYS.some(has),
        editor: ['1', 'true', 'open'].indexOf(pick('editor')) !== -1,
        popup: URL_POPUPS.indexOf(popup) !== -1 ? popup : null
    };
}
function pdfSafeText(text) {
    return String(text || '')
        .replace(/[\u2010-\u2015]/g, '-')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201c\u201d]/g, '"')
        .replace(/\u2026/g, '...')
        .replace(/\u00a0/g, ' ')
        .replace(/[^\x20-\xff]/g, '');
}
function formatUrlState(urlState) {
    const params = new URLSearchParams();
    if (urlState.template) params.set('template', urlState.template);
    if (urlState.year) params.set('year', String(urlState.year));
    if (urlState.country) {
        params.set('country', urlState.country === 'auto'
            || urlState.country === 'none'
            ? urlState.country : urlState.country.toUpperCase());
    }
    if (urlState.lang) params.set('lang', urlState.lang);
    if (urlState.holidays) params.set('holidays', urlState.holidays);
    ['legend', 'hijri', 'jawa', 'arab', 'adjacent'].forEach((key) => {
        if (urlState[key] === true || urlState[key] === false) {
            params.set(key, urlState[key] ? '1' : '0');
        }
    });
    ['title', 'subtitle', 'footer'].forEach((key) => {
        if (urlState[key] !== null && urlState[key] !== undefined) {
            params.set(key, String(urlState[key]).slice(0, URL_TEXT_MAX));
        }
    });
    if (urlState.popup) params.set('popup', urlState.popup);
    const text = params.toString();
    return text ? '#' + text : '';
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseTrace, pickCountry, monthSequence, clampToYears, applyTemplate,
        defaultElements, elementInsideSheet, fitElementToSheet,
        estimateTextEm, fitTitleSize, textDrawBox, labelShift,
        repairCoreElements, pruneEmptyImages, stripBackgroundElements,
        elementGroupKey, groupMemberElements, isHomogeneousGroup,
        normalizeLayerOrder,
        moveLayerOrder, nextLayerZ, newImageElement, fixSubtitleGap, hitTest, moveElement, resizeElement,
        normalizeRotation, elementOpacity, elementAabb, selectionBounds,
        elementsInMarquee, groupElements, ungroupElements, moveElements,
        resizeElements, rotateElements, alignElements, distributeElements,
        snapMoveDelta, clampElementsToSheet, uniqueElementId,
        removableElementIds, deleteElements, textHitRect,
        resolveClickElement, toolbarPlacement,
        compressPlan, formatBytes,
        createDesignStore, fitView, clampView, zoomAt, dragDelta, pointerDragAction, touchDragAction, createInlineEdit,
        inlineEditInput, inlineEditCommit, inlineEditCancel, geometry, SPECS,
        parseFontValue, googleFontUrl, fontStack, validateCustomFont,
        customFontDisplayName, CUSTOM_FONT_MAX_BYTES,
        normalizeGoogleFamily, googleFontFetchUrl, filterGoogleFonts,
        normalizeHex, hexToHsl, hslToHex, colorLuminance, contrastRatio,
        readableOn, headerSurface, dropdownNextIndex,
        dropdownPlacement,
        normalizeBg, applyBgPreset, bgPaintPlan, BG_PATTERNS,
        TYPO_ROLES, TYPO_DEFAULTS, normalizeTypography, typoFor, typoSize,
        holidayDisplayName, holidayCellLayout,
        dayNumberSize, adjacentDays, isLegacySubtitle, stripLegacySubtitle,
        normalizeOptionDefaults, monthBasedLayout, holidayNotesVisible,
        holidayNoteColumns, holidayNoteGroups, partitionHolidayNotes,
        monthNotesUnderMonths,
        javaneseDate, javaneseYearLength, arabicHijriDay,
        legendEntries,
        SIZE_PRESETS, normalizeDesignSize, pageSnapshot, ensurePages,
        syncActivePage, loadPageState, applyStyleToPages,
        parseUrlState, formatUrlState, URL_POPUPS, pdfSafeText,
        editorFingerprint };
}

function ready(fn) {
    if (document.readyState === 'interactive' || document.readyState === 'complete') {
        queueMicrotask(fn);
    } else {
        document.addEventListener('DOMContentLoaded', fn, { once: true });
    }
}

if (typeof document !== 'undefined') {
    ready(init);
}

function init() {
    document.querySelectorAll('[data-pkcal-root]').forEach(setupTool);
}

function setupTool(root) {
    const wrapper = root.closest('.padangkita-calendar-page') || root;
    const configEl = root.querySelector('[data-pkcal-config]');
    const canvas = root.querySelector('[data-pkcal-canvas]');
    if (!configEl || !canvas) return;
    const config = JSON.parse(configEl.textContent);
    const supported = Object.keys(config.countries);
    const defaults = JSON.parse(JSON.stringify(config.defaults));
    let state = freshState();
    state.editLocked = storedEditLock();
    let holidays = config.holidays || {};
    let holidaysCountry = defaults.country;
    const images = {};
    const status = root.querySelector('[data-pkcal-status]');
    const note = root.querySelector('[data-pkcal-country-note]');
    const savedNote = root.querySelector('[data-pkcal-saved]');
    let pdfPromise = null;
    let selectedId = null;
    let selectedIds = [];
    /* Id of the element being edited inline. Tracked by id, not
     * by a flag on the element object: a redraw swaps a
     * non-dirty core element for a fresh default object, and a
     * flag on the old object would leave the fresh copy painted
     * under the inline editor as a ghost duplicate. */
    let inlineEditingId = null;
    function isInlineEditing(el) {
        return !!el && (el.editing || el.id === inlineEditingId);
    }
    let enteredGroupKey = null;
    /* Selection as it was before the first touch finger landed,
     * so a pinch can put it back: the first finger selects the
     * component under it before the second finger turns the
     * press into a zoom, and zooming must not select anything. */
    let pinchSelection = null;
    let pinchEndedAt = 0;
    let elementClipboard = null;
    let design = { w: 900, h: 900 };
    let view = { scale: 1, x: 0, y: 0 };
    let viewFitted = false;
    let viewTouched = false;
    let spaceHeld = false;
    let fittedKey = '';
    let undoStack = [];
    let redoStack = [];
    let applyingHistory = false;
    let restoring = false;
    let customFonts = [];
    const googleFontPromises = {};
    let fontTargetId = null;
    let fontQuery = '';
    let fontCategory = 'all';
    let fontFetching = false;
    let recentUploads = [];
    let drawingPageThumbs = false;
    let editorReady = null;
    let editorDataReady = null;
    let editorBaseline = null;
    let editorSession = 0;
    const assetTokens = new WeakMap();
    let nextAssetToken = 1;
    let canvasPainted = false;
    let landingDirty = false;
    /* Landing and editor keep separate in-memory variables: the
     * landing preview/download design, view, selection, undo
     * stacks and image pool on one side, the editor design on
     * the other. Opening the editor seeds it from the landing
     * choice (or the saved design on first open); closing it
     * hands the landing its own variables back untouched. */
    let landingMemory = null;
    let editorMemory = null;
    /* Direct ?editor=1 documents arrive with the editor shell
     * already painted open; the first setEditorOpen(true) still
     * has to seed memory and load the saved design. */
    let editorBooted = false;
    let urlState = { template: null, year: null, country: null,
        lang: null, holidays: null, legend: null, hijri: null,
        jawa: null, arab: null, adjacent: null, title: null,
        subtitle: null, footer: null, share: false,
        editor: false, popup: null };
    let applyingUrl = false;
    let shareSyncTimer = null;
    const shareBaselines = {};
    let lastAppliedUrl = null;
    let templatePopupApi = null;
    let applyDefaultTemplate = null;
    let previewApi = null;
    const idle = window.requestIdleCallback
        ? (fn) => window.requestIdleCallback(fn, { timeout: 2000 })
        : (fn) => setTimeout(fn, 200);

    function storedEditLock() {
        try {
            return localStorage.getItem('pkcal-edit-locked') === '1';
        } catch (error) { return false; }
    }
    function storeEditLock(locked) {
        try {
            localStorage.setItem('pkcal-edit-locked', locked ? '1' : '0');
        } catch (error) { /* storage may be unavailable */ }
    }
    function editLocked() {
        return !!state.editLocked;
    }

    function freshState() {
        const s = JSON.parse(JSON.stringify(defaults));
        s.countryChoice = defaults.countryChoice || 'auto';
        s.startMonth = 1;
        s.headerImage = false;
        s.bgImage = false;
        s.elements = [];
        s.pages = [{ id: 'page-1', name: 'Page 1', state: null }];
        s.activePage = 0;
        s.globalEdit = false;
        s.editLocked = false;
        s.typography = normalizeTypography(s.typography);
        return clampToYears(s, config.years);
    }

    function elementById(id) {
        return (state.elements || []).find((el) => el.id === id) || null;
    }

    /*
     * Core elements follow layout geometry until the visitor moves
     * one (dirty); added elements are always kept as placed.
     */
    function ensureElements(g) {
        state.elements = stripBackgroundElements(state.elements);
        const defaultsForLayout = defaultElements(state, g);
        const kept = repairCoreElements(state.elements,
            defaultsForLayout, g);
        (state.elements || []).forEach((el) => {
            if (!defaultsForLayout.some((def) => def.id === el.id)) {
                kept.push(el);
            }
        });
        state.elements = kept;
        const sync = { title: state.headerTitle, subtitle: state.subtitle, footer: state.footerText };
        Object.keys(sync).forEach((id) => {
            const el = elementById(id);
            if (el) el.text = sync[id] || '';
        });
        const yearEl = elementById('year');
        if (yearEl && !yearEl.customText) yearEl.text = String(state.year);
        const footer = elementById('footer');
        if (footer && state.footerText) footer.hidden = false;
        normalizeLayerOrder(state.elements);
    }

    function monthNames() {
        const base = (config.names[state.language] || config.names.en).months;
        return base.map((name, i) => state.monthNames[i] || name);
    }

    function dayNames() {
        const base = (config.names[state.language] || config.names.en).days;
        return base.map((name, i) => state.dayNames[i] || name);
    }

    function displayHolidayName(holiday) {
        const legend = (config.legend || {})[state.language]
            || (config.legend || {}).en || {};
        return holidayDisplayName(holiday,
            legend.joint || config.labels.joint_leave,
            state.language, config.holidayNameMode || 'translate',
            config.holidayNames || {});
    }

    function visibleHolidays(months) {
        if (!state.showHolidays || state.country === 'none') return [];
        /* Per year lists every holiday of the shown year or
         * years; per month lists only the shown months. */
        const prefixes = new Set(months.map(([y, m]) =>
            state.holidayNotesMode === 'year'
                ? y + '-'
                : y + '-' + String(m).padStart(2, '0') + '-'));
        return Object.keys(holidays).sort()
            .filter((iso) => [...prefixes].some((prefix) =>
                iso.indexOf(prefix) === 0))
            .map((iso) => ({ date: iso, name: holidays[iso].name, type: holidays[iso].type }));
    }

    function draw(target, scale, opts) {
        const months = monthSequence(state.year, state.startMonth, state.months);
        const items = visibleHolidays(months);
        const g = geometry(state, items);
        ensureElements(g);
        /*
         * Design size comes from layout geometry alone. Element
         * positions never grow it: dragging an image past the
         * bottom edge must not resize the layout, refit the stage,
         * or shift the background under the pointer.
         */
        if (target === canvas) design = { w: g.w, h: g.h };
        target.width = g.w * scale;
        target.height = g.h * scale;
        const ctx = target.getContext('2d');
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        const capture = opts && opts.captureText;
        const originalFillText = capture
            ? ctx.fillText.bind(ctx) : null;
        if (capture) {
            ctx.fillText = (text, x, y, maxWidth) => {
                const value = String(text || '');
                if (value.trim()) {
                    const m = ctx.getTransform
                        ? ctx.getTransform()
                        : { a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 };
                    const fontPx = parseFloat(
                        (String(ctx.font).match(/([\d.]+)px/) || [])[1])
                        || 16;
                    const scaleX = Math.hypot(m.a, m.b) / scale;
                    const scaleY = Math.hypot(m.c, m.d) / scale;
                    const size = fontPx * scaleY;
                    let baselineY = (m.b * x + m.d * y + m.f) / scale;
                    if (ctx.textBaseline === 'middle') {
                        baselineY += size * 0.35;
                    } else if (ctx.textBaseline === 'top'
                        || ctx.textBaseline === 'hanging') {
                        baselineY += size * 0.8;
                    } else if (ctx.textBaseline === 'bottom') {
                        baselineY -= size * 0.2;
                    }
                    capture.push({
                        text: value,
                        x: (m.a * x + m.c * y + m.e) / scale,
                        y: baselineY,
                        size,
                        width: Math.min(
                            ctx.measureText(value).width * scaleX,
                            maxWidth ? maxWidth * scaleX : Infinity),
                        align: ctx.textAlign === 'center' ? 'center'
                            : ctx.textAlign === 'right'
                                || ctx.textAlign === 'end' ? 'right'
                                : 'left',
                        bold: /^(bold|[6-9]00)\b/.test(String(ctx.font)),
                        angle: -Math.atan2(m.b, m.a) * 180 / Math.PI
                    });
                }
                return originalFillText(text, x, y, maxWidth);
            };
        }
        try {
            paint(ctx, g, months, items,
                (opts && opts.target) || 'editor');
        } finally {
            if (capture) ctx.fillText = originalFillText;
        }
        return g;
    }

    function render() {
        if (!drawingPageThumbs) syncActivePage(state);
        const scale = Math.max(2, window.devicePixelRatio || 1);
        draw(canvas, scale);
        const box = root.querySelector('[data-pkcal-canvas-box]');
        if (box) {
            box.style.width = design.w + 'px';
            box.style.height = design.h + 'px';
            box.style.background = normalizeBg(state).mode === 'transparent'
                ? 'transparent' : '';
        }
        const fitKey = [state.layout, state.months, state.size, design.w, design.h].join('|');
        if (!viewFitted || fitKey !== fittedKey) {
            fittedKey = fitKey;
            fitStage();
            viewFitted = true;
            requestAnimationFrame(() => { if (!viewTouched) fitStage(); });
        }
        applyView();
        const sizeLabel = root.querySelector('[data-pkcal-design-size]');
        if (sizeLabel) {
            sizeLabel.textContent = design.w + ' x ' + design.h + ' px';
        }
        /* Helper text follows the rendered size, not the size from
         * before a preset change such as returning to Auto. */
        syncSizeInputs();
        updateNote();
        renderOverlay();
        renderPageStrip();
        renderPreviewPager();
        syncDownloadOptions();
        syncYearControl();
        syncEditLock();
        scheduleSave();
        clearCanvasSkeleton();
    }

    /*
     * The server prints a skeleton over the sheet area so the
     * landing preview is never a blank canvas while this script
     * loads. Drop it only once a rendered frame has painted, in
     * whichever mode that first frame lands.
     */
    function clearCanvasSkeleton() {
        if (canvasPainted) return;
        canvasPainted = true;
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const app = root.querySelector('[data-pkcal-app]');
            if (app) {
                app.classList.remove('is-canvas-loading');
                app.removeAttribute('aria-busy');
            }
            const skeleton = root.querySelector(
                '[data-pkcal-canvas-skeleton]');
            if (skeleton) {
                skeleton.classList.add('is-done');
                setTimeout(() => skeleton.remove(), 220);
            }
        }));
    }

    /* The zoom bar only shows while zooming or while the
     * pointer hovers its corner; sitting over the canvas
     * during normal editing just gets in the way. */
    let zoomBarTimer = null;
    let zoomBarHover = false;
    let zoomBarHeld = false;
    let lastZoomScale = null;
    function showZoomBar() {
        const app = root.querySelector('[data-pkcal-app]');
        if (!app) return;
        app.classList.add('is-zoombar-visible');
        if (zoomBarTimer) clearTimeout(zoomBarTimer);
        zoomBarTimer = null;
        if (!zoomBarHover && !zoomBarHeld) {
            zoomBarTimer = setTimeout(() => {
                app.classList.remove('is-zoombar-visible');
                zoomBarTimer = null;
            }, 1500);
        }
    }
    function scheduleZoomBarHide() {
        if (zoomBarHover || zoomBarHeld) return;
        showZoomBar();
    }

    function applyView() {
        if (lastZoomScale !== null
            && Math.abs(view.scale - lastZoomScale) > 0.0001) {
            showZoomBar();
        }
        lastZoomScale = view.scale;
        const transform = root.querySelector('[data-pkcal-transform]');
        if (transform) {
            transform.style.transform = 'translate(' + view.x + 'px,' + view.y
                + 'px) scale(' + view.scale + ')';
        }
        const label = root.querySelector('[data-pkcal-zoom-fit]');
        if (label) label.textContent = Math.round(view.scale * 100) + '%';
        const slider = root.querySelector('[data-pkcal-zoom-slider]');
        if (slider && document.activeElement !== slider) {
            slider.value = String(Math.round(view.scale * 100));
        }
        positionToolbar();
        const overlayEl = root.querySelector('[data-pkcal-overlay]');
        if (overlayEl) {
            overlayEl.style.setProperty('--pkcal-ui-scale',
                String(1 / Math.max(0.2, view.scale)));
        }
        placeSelectionLabels();
    }

    /*
     * Section and element name pills sit above their box, which
     * clips them at the canvas edge, under the topbar, or behind
     * a sidebar when the box is near a screen edge or zoomed in.
     * Flip the pill below the box when there is no room above,
     * then shift it sideways inside the visible stage area.
     */
    function placeSelectionLabels() {
        if (!overlay || !editorIsOpen()) return;
        const chips = overlay.querySelectorAll(
            '.pkcal-element.is-selected .pkcal-element__label,'
            + ' .pkcal-selection-box .pkcal-element__label');
        if (!chips.length) return;
        const viewport = root.querySelector('[data-pkcal-viewport]');
        const stage = viewport ? viewport.getBoundingClientRect()
            : { left: 0, top: 0, right: window.innerWidth,
                bottom: window.innerHeight };
        let left = Math.max(8, stage.left + 8);
        let right = Math.min(window.innerWidth - 8, stage.right - 8);
        let top = Math.max(8, stage.top + 8);
        const bottom = Math.min(window.innerHeight - 8, stage.bottom - 8);
        const topbar = root.querySelector('.pkcal-topbar');
        if (topbar && topbar.offsetParent !== null) {
            top = Math.max(top, topbar.getBoundingClientRect().bottom + 6);
        }
        ['.pkcal-rail', '[data-pkcal-drawer]', '[data-pkcal-panel]']
            .forEach((selector) => {
                const panel = root.querySelector(selector);
                if (panel && !panel.hidden
                    && panel.offsetParent !== null) {
                    left = Math.max(left,
                        panel.getBoundingClientRect().right + 6);
                }
            });
        const exportPanel = root.querySelector(
            '[data-pkcal-export-panel]');
        if (exportPanel && !exportPanel.hidden
            && exportPanel.offsetParent !== null) {
            right = Math.min(right,
                exportPanel.getBoundingClientRect().left - 6);
        }
        if (right - left < 80) {
            left = 8;
            right = window.innerWidth - 8;
        }
        chips.forEach((chip) => {
            chip.style.transform = '';
            const screenFactor = view.scale
                / Math.max(0.2, view.scale);
            chip.style.maxWidth = Math.max(80,
                (right - left) / Math.max(0.05, screenFactor)) + 'px';
            let rect = chip.getBoundingClientRect();
            if (rect.top < top
                && !chip.classList.contains('is-below')) {
                chip.classList.add('is-below');
                rect = chip.getBoundingClientRect();
            } else if (rect.bottom > bottom
                && chip.classList.contains('is-below')) {
                chip.classList.remove('is-below');
                rect = chip.getBoundingClientRect();
            }
            const shift = labelShift(rect, { left, right });
            if (shift) {
                chip.style.transform = 'translateX('
                    + (shift / Math.max(0.05, view.scale)) + 'px)'
                    + ' scale(var(--pkcal-ui-scale, 1))';
            }
        });
    }

    function fitStage() {
        const viewport = root.querySelector('[data-pkcal-viewport]');
        if (!viewport || !viewport.clientWidth || !viewport.clientHeight) return;
        const topbar = root.querySelector('.pkcal-topbar');
        const app = root.querySelector('[data-pkcal-app]');
        const collapsed = app && app.classList.contains('is-topbar-collapsed');
        const preview = app && app.classList.contains('is-preview');
        const editorOpen = app && app.classList.contains('is-editor-open');
        const topInset = editorOpen && topbar && !collapsed && !preview
            ? topbar.offsetHeight + 18 : 12;
        const rect = viewport.getBoundingClientRect();
        const pagesHidden = app && app.classList.contains('is-pages-hidden');
        const bottomInset = editorOpen && !preview
            ? Math.max(0, rect.bottom - window.innerHeight)
                + (pagesHidden ? 64 : 212) : 12;
        let leftInset = 12;
        const rightInset = 12;
        if (editorOpen && !preview) {
            const rail = root.querySelector('.pkcal-rail');
            if (rail && !collapsed) leftInset += rail.offsetWidth;
            /*
             * Drawer, settings and export panels float above the
             * canvas as overlays. Their width must never feed the
             * fit, or opening a sidebar shrinks and shifts the
             * sheet under the user.
             */
        }
        if (preview && app) {
            app.style.height = '';
            const pager = root.querySelector('[data-pkcal-preview-pager]');
            const pagerInset = pager && !pager.hidden ? 84 : 16;
            view = fitView(viewport.clientWidth, viewport.clientHeight,
                design.w, design.h, 16, pagerInset, 16, 16);
        } else if (!editorOpen && app) {
            /* Landing preview: whole design, no stage frame. */
            const availW = Math.max(1, Math.min(viewport.clientWidth,
                (root.querySelector('.pkcal-main') || viewport).clientWidth) - 2);
            const adminBar = document.body.classList.contains('admin-bar') ? 32 : 0;
            const maxH = Math.max(320, Math.min(760,
                window.innerHeight - adminBar - 96));
            const scale = Math.min(availW / design.w, maxH / design.h);
            view = { scale,
                x: Math.max(0, (viewport.clientWidth - design.w * scale) / 2),
                y: 0 };
            app.style.height = Math.ceil(design.h * scale) + 'px';
        } else {
            if (app) app.style.height = '';
            if (editorOpen && state.pages && state.pages.length > 1) {
                const availW = Math.max(200, viewport.clientWidth
                    - leftInset - rightInset
                    - (viewport.clientWidth < 760 ? 16 : 48));
                const availH = Math.max(160,
                    viewport.clientHeight - topInset - bottomInset - 24);
                const scale = Math.min(1, availW / design.w,
                    availH / design.h);
                view = { scale,
                    x: leftInset + (availW - design.w * scale) / 2,
                    y: topInset };
            } else {
                view = fitView(viewport.clientWidth, viewport.clientHeight,
                    design.w, design.h, topInset, bottomInset, leftInset, rightInset);
            }
        }
        viewTouched = false;
        if (app) app.classList.remove('is-landing-zoomed');
        applyView();
    }

    /*
     * Scroll lock: while the settings panel or any popup is open,
     * wheel and touch scrolling stay inside that surface and the
     * stage/page behind it does not move.
     */
    let scrollLocks = 0;
    function lockScroll(on) {
        scrollLocks = Math.max(0, scrollLocks + (on ? 1 : -1));
        wrapper.classList.toggle('padangkita-calendar-page--scroll-lock', scrollLocks > 0);
    }
    function guardScrollSurface(el) {
        if (!el || el.dataset.pkcalScrollGuard) return;
        el.dataset.pkcalScrollGuard = '1';
        ['wheel', 'touchmove'].forEach((name) => {
            el.addEventListener(name, (event) => event.stopPropagation(),
                { passive: true });
        });
    }

    function updateNote() {
        if (!note) return;
        note.textContent = state.country !== 'none' && config.countries[state.country]
            ? config.labels.showing + ' ' + config.countries[state.country] : '';
    }

    function font(weight, size, value) {
        return weight + ' ' + size + 'px '
            + fontStack(value || state.font, config.fonts, customFonts);
    }

    function fontLabel(value) {
        const parsed = parseFontValue(value);
        if (parsed.kind === 'google') return parsed.family;
        if (parsed.kind === 'custom') {
            const entry = customFonts.find((item) => item.id === parsed.id);
            return entry ? entry.name : config.labels.custom_fonts;
        }
        return (config.fontLabels && config.fontLabels[parsed.key]) || parsed.key;
    }

    /*
     * Load a picked font before drawing with it. Google families get
     * one stylesheet link each, cached; custom fonts register from
     * their stored blob. Failure resolves false and the canvas keeps
     * the system fallback stack, so the editor never breaks offline.
     */
    function ensureFont(value, options) {
        const opts = options || {};
        const parsed = parseFontValue(value);
        if (parsed.kind === 'system') return Promise.resolve(true);
        if (parsed.kind === 'custom') {
            const entry = customFonts.find((item) => item.id === parsed.id);
            return entry ? registerCustomFont(entry) : Promise.resolve(false);
        }
        if (googleFontPromises[parsed.family]) return googleFontPromises[parsed.family];
        const spec = (config.googleFonts || [])
            .find((item) => item.family === parsed.family);
        const weights = spec ? spec.weights : [400];
        const href = spec ? googleFontUrl(parsed.family, weights)
            : googleFontFetchUrl(parsed.family);
        googleFontPromises[parsed.family] = new Promise((resolve) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            const timer = setTimeout(() => finish(false), 6000);
            let done = false;
            function finish(ok) {
                if (done) return;
                done = true;
                clearTimeout(timer);
                if (!ok) {
                    delete googleFontPromises[parsed.family];
                    link.remove();
                    if (!opts.quiet) setStatus(config.labels.font_load_failed);
                }
                resolve(ok);
            }
            link.onload = () => {
                if (!document.fonts || !document.fonts.load) {
                    finish(true);
                    return;
                }
                Promise.all(weights.map((weight) =>
                    document.fonts.load(weight + ' 32px "' + parsed.family + '"')))
                    .then((loaded) => finish(
                        loaded.some((faces) => faces && faces.length > 0)))
                    .catch(() => finish(false));
            };
            link.onerror = () => finish(false);
            document.head.appendChild(link);
        });
        return googleFontPromises[parsed.family];
    }

    function registerCustomFont(entry) {
        if (entry.loaded) return Promise.resolve(true);
        if (typeof FontFace === 'undefined' || !document.fonts) {
            return Promise.resolve(false);
        }
        const load = entry.blob.arrayBuffer().then((buffer) => {
            const face = new FontFace('PkcalCustom-' + entry.id, buffer);
            return face.load().then((loaded) => {
                document.fonts.add(loaded);
                entry.loaded = true;
                return true;
            });
        });
        /* A font that never settles must not leave export on
         * Preparing forever; the fallback stack draws instead. */
        return Promise.race([load,
            new Promise((resolve) => setTimeout(() => resolve(false), 6000))])
            .catch(() => {
                setStatus(config.labels.font_load_failed);
                return false;
            });
    }

    function ensureDesignFonts() {
        const values = new Set([state.font]);
        (state.elements || []).forEach((el) => {
            if (el.font) values.add(el.font);
        });
        return Promise.all([...values].map(ensureFont));
    }

    function paint(ctx, g, months, items, target) {
        const plan = bgPaintPlan(state, target);
        ctx.clearRect(0, 0, g.w, g.h);
        if (plan.fill) {
            ctx.fillStyle = plan.fill;
            ctx.fillRect(0, 0, g.w, g.h);
        }
        if (plan.checkerIndicator) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, g.w, g.h);
            drawBgPattern(ctx, g.w, g.h, 'checker', '#d7dee8');
        }
        if (plan.pattern !== 'plain') {
            drawBgPattern(ctx, g.w, g.h, plan.pattern, plan.patternColor);
        }
        const bgImage = state.bgImage && images.background
            && images.background.img;
        if (bgImage) {
            drawImageFit(ctx, bgImage, { x: 0, y: 0, w: g.w, h: g.h,
                fit: 'cover' });
        }
        stripBackgroundElements(state.elements)
            .filter((el) => !el.hidden)
            .sort((a, b) => a.z - b.z)
            .forEach((el) => {
                ctx.save();
                ctx.globalAlpha = elementOpacity(el);
                const rotation = normalizeRotation(el.rotation);
                if (rotation) {
                    ctx.translate(el.x + el.w / 2, el.y + el.h / 2);
                    ctx.rotate(rotation * Math.PI / 180);
                    ctx.translate(-el.x - el.w / 2, -el.y - el.h / 2);
                }
                drawElement(ctx, el, g, months, items, plan);
                ctx.restore();
            });
    }

    function drawCaption(ctx, el, fallbackColor) {
        if (!el.text || isInlineEditing(el)) return;
        const size = Math.max(10, Math.min(72, el.fontSize || 28));
        ctx.save();
        ctx.beginPath();
        ctx.rect(el.x, el.y, el.w, el.h);
        ctx.clip();
        ctx.font = font(el.bold ? '800' : '600', size, el.font);
        ctx.fillStyle = el.textColor || fallbackColor;
        ctx.textAlign = el.align || 'center';
        const x = el.align === 'left' ? el.x + 16
            : el.align === 'right' ? el.x + el.w - 16 : el.x + el.w / 2;
        const lines = textLines(ctx, el.text, Math.max(40, el.w - 32));
        const lineHeight = size * 1.2;
        const startY = el.type === 'shape'
            ? el.y + el.h / 2 - (lines.length - 1) * lineHeight / 2 + size * 0.35
            : el.y + el.h - 18 - (lines.length - 1) * lineHeight;
        lines.forEach((line, i) => {
            ctx.fillText(line, x, startY + i * lineHeight);
        });
        ctx.restore();
        ctx.textAlign = 'left';
    }

    function drawElement(ctx, el, g, months, items, plan) {
        const c = state.colors;
        const img = images[el.id] && images[el.id].img;
        if (el.type === 'background') {
            return;
        } else if (el.type === 'headerImage') {
            ctx.fillStyle = headerFill(ctx, el.x, el.y, el.w, el.h);
            ctx.fillRect(el.x, el.y, el.w, el.h);
            if (img) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(el.x, el.y, el.w, el.h);
                ctx.clip();
                drawImageFit(ctx, img, el);
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(el.x, el.y, el.w, el.h);
                ctx.restore();
            }
            if (!img || state.designStyle === 'contact') drawDesignHeader(ctx, el, !!img);
            drawCaption(ctx, el, '#ffffff');
        } else if (el.type === 'calendar') {
            if (el.settings) {
                const spec = SPECS[el.settings.layout] || SPECS.month;
                const widgetMonths = monthSequence(el.settings.year,
                    el.settings.startMonth, el.settings.months);
                drawCalendarBox(ctx, el, { cols: spec.cols, gap: 16,
                    titleH: 44, weekdayH: 28, cellH: 64, legendH: 0 },
                    widgetMonths);
            } else {
                drawCalendarBox(ctx, el, g, months);
            }
        } else if (el.type === 'list') {
            drawList(ctx, g, el, months, items);
        } else if (el.type === 'shape') {
            ctx.fillStyle = el.color || c.accent;
            if (el.shape === 'circle') {
                ctx.beginPath();
                ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2,
                    Math.abs(el.w / 2), Math.abs(el.h / 2), 0, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.fillRect(el.x, el.y, el.w, el.h);
            }
            drawCaption(ctx, el, '#ffffff');
        } else if (el.type === 'line') {
            ctx.strokeStyle = el.color || c.accent;
            ctx.lineWidth = el.thickness || 6;
            ctx.beginPath();
            ctx.moveTo(el.x, el.y + el.h);
            ctx.lineTo(el.x + el.w, el.y);
            ctx.stroke();
            drawCaption(ctx, el, c.text);
        } else if (el.type === 'image') {
            if (img) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(el.x, el.y, el.w, el.h);
                ctx.clip();
                drawImageFit(ctx, img, el);
                if (el.color) {
                    ctx.globalAlpha = 0.35;
                    ctx.fillStyle = el.color;
                    ctx.fillRect(el.x, el.y, el.w, el.h);
                    ctx.globalAlpha = 1;
                }
                ctx.restore();
            }
            drawCaption(ctx, el, '#ffffff');
        } else {
            drawTextElement(ctx, el, g);
        }
    }


    /* Template composition, not just colors: each design style
     * draws its own header architecture around the title elements. */
    function drawDesignHeader(ctx, el, overlay) {
        const c = state.colors;
        const style = state.designStyle || 'yeargrid';
        const year = String(state.year);
        ctx.save();
        ctx.beginPath();
        ctx.rect(el.x, el.y, el.w, el.h);
        ctx.clip();
        if (style === 'yeargrid') {
            ctx.fillStyle = readableOn(c.accent, headerSurface(state), 3);
            ctx.fillRect(el.x, el.y + el.h - 8, el.w, 8);
            ctx.font = font('800', Math.min(el.h * 0.72, el.w * 0.2));
            ctx.textAlign = 'right';
            ctx.fillStyle = readableOn(c.text, headerSurface(state), 3);
            ctx.fillRect(el.x + 36, el.y + 28, 54, 10);
        } else if (style === 'modular') {
            ctx.fillStyle = hexA(readableOn(c.text, headerSurface(state), 3), 0.22);
            for (let gx = el.x + 24; gx < el.x + el.w - 12; gx += 28) {
                for (let gy = el.y + 20; gy < el.y + el.h - 12; gy += 28) {
                    ctx.beginPath();
                    ctx.arc(gx, gy, 2.5, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.fillStyle = readableOn(c.accent, headerSurface(state), 3);
            ctx.fillRect(el.x + el.w * 0.62, el.y, 14, el.h);
            ctx.font = font('800', Math.min(el.h * 0.62, el.w * 0.17));
            ctx.textAlign = 'right';
            ctx.fillStyle = readableOn(c.title || c.text,
                headerSurface(state), 3);
            ctx.fillRect(el.x, el.y + el.h - 4, el.w, 4);
        } else if (style === 'blackposter') {
            ctx.font = font('800', Math.min(el.h * 0.68, el.w * 0.2));
            ctx.textAlign = 'right';
            ctx.strokeStyle = hexA(readableOn(c.accent, headerSurface(state), 3), 0.9);
            ctx.lineWidth = 2;
            ctx.fillRect(el.x + 36, el.y + 26, 60, 6);
        } else if (style === 'redframe') {
            ctx.fillStyle = readableOn(c.accent, headerSurface(state), 3);
            ctx.fillRect(el.x + el.w * 0.58, el.y, 10, el.h);
            ctx.font = font('800', Math.min(el.h * 0.44, el.w * 0.11));
            ctx.textAlign = 'left';
            ctx.fillStyle = readableOn(c.text, headerSurface(state), 3);
            ctx.fillStyle = readableOn(c.accent, headerSurface(state), 3);
        } else if (style === 'numerals') {
            ctx.font = font('800', Math.min(el.h * 0.82, el.w * 0.2));
            ctx.textAlign = 'right';
            ctx.fillStyle = hexA(c.accent, 0.2);
            ctx.fillStyle = readableOn(c.accent, headerSurface(state), 3);
        } else if (style === 'hero') {
            ctx.fillStyle = '#e9dcc8';
            ctx.fillRect(el.x, el.y, el.w, el.h);
            ctx.fillStyle = c.accent;
            ctx.beginPath();
            ctx.arc(el.x + el.w * 0.8, el.y + el.h * 0.3,
                el.w * 0.09, 0, Math.PI * 2);
            ctx.fill();
            const hill = (color, base, peak) => {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(el.x, el.y + el.h);
                ctx.lineTo(el.x, el.y + base);
                ctx.lineTo(el.x + el.w * 0.45, el.y + peak);
                ctx.lineTo(el.x + el.w * 0.78, el.y + base + 30);
                ctx.lineTo(el.x + el.w, el.y + peak + 70);
                ctx.lineTo(el.x + el.w, el.y + el.h);
                ctx.closePath();
                ctx.fill();
            };
            hill('#8a9a5b', el.h * 0.58, el.h * 0.4);
            hill('#4c5b3c', el.h * 0.74, el.h * 0.56);
            ctx.font = font('800', Math.min(58, el.w * 0.15));
            ctx.textAlign = 'left';
            ctx.fillStyle = '#ffffff';
        } else if (style === 'editorial') {
            ctx.strokeStyle = readableOn(c.accent, headerSurface(state), 3);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(el.x + el.w * 0.18, el.y + el.h - 34);
            ctx.lineTo(el.x + el.w * 0.82, el.y + el.h - 34);
            ctx.stroke();
            ctx.font = font('400', Math.min(34, el.w * 0.05));
            ctx.textAlign = 'center';
            ctx.fillStyle = readableOn(c.accent, headerSurface(state), 3);
        } else if (style === 'bauhaus') {
            const shapes = [[0.68, 0.34, 0.11, '#d92d20'],
                [0.82, 0.58, 0.085, '#175cd3'], [0.92, 0.3, 0.06, '#f79009']];
            shapes.forEach(([fx, fy, fr, color]) => {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(el.x + el.w * fx, el.y + el.h * fy,
                    Math.min(el.w * fr, el.h * 0.34), 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.fillStyle = readableOn(c.text, headerSurface(state), 3);
            ctx.beginPath();
            ctx.moveTo(el.x + el.w * 0.58, el.y + el.h);
            ctx.lineTo(el.x + el.w * 0.72, el.y + el.h * 0.52);
            ctx.lineTo(el.x + el.w * 0.86, el.y + el.h);
            ctx.closePath();
            ctx.fill();
            ctx.font = font('800', Math.min(el.h * 0.42, el.w * 0.1));
            ctx.textAlign = 'right';
        } else if (style === 'neon') {
            const glow = ctx.createRadialGradient(
                el.x + el.w * 0.82, el.y + el.h * 0.35, 10,
                el.x + el.w * 0.82, el.y + el.h * 0.35, el.w * 0.34);
            glow.addColorStop(0, hexA(c.accent, 0.55));
            glow.addColorStop(1, hexA(c.accent, 0));
            ctx.fillStyle = glow;
            ctx.fillRect(el.x, el.y, el.w, el.h);
            ctx.font = font('800', Math.min(el.h * 0.66, el.w * 0.18));
            ctx.textAlign = 'right';
            ctx.strokeStyle = readableOn(c.accent, headerSurface(state), 3);
            ctx.lineWidth = 2;
            ctx.fillRect(el.x + 36, el.y + el.h - 26, 92, 5);
        } else if (style === 'pastel') {
            [['#f9a8d4', 0.72, 0.18, 0.16], ['#93c5fd', 0.88, 0.5, 0.13],
             ['#fde68a', 0.64, 0.72, 0.11]].forEach(([color, fx, fy, fr]) => {
                ctx.fillStyle = hexA(color, 0.62);
                ctx.beginPath();
                ctx.arc(el.x + el.w * fx, el.y + el.h * fy,
                    Math.min(el.w * fr, el.h * 0.52), 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.font = font('800', Math.min(el.h * 0.5, el.w * 0.13));
            ctx.textAlign = 'right';
            ctx.fillStyle = readableOn(c.text, headerSurface(state), 3);
        } else if (style === 'botanical') {
            ctx.strokeStyle = c.accent;
            ctx.lineWidth = 3;
            for (let i = 0; i < 5; i++) {
                const bx = el.x + el.w * (0.66 + i * 0.07);
                ctx.beginPath();
                ctx.moveTo(bx, el.y + el.h);
                ctx.quadraticCurveTo(bx + 34, el.y + el.h * 0.55,
                    bx + 8, el.y + el.h * (0.22 + (i % 2) * 0.12));
                ctx.stroke();
                ctx.fillStyle = hexA(c.accent, 0.72);
                ctx.beginPath();
                ctx.ellipse(bx + 22, el.y + el.h * 0.42, 26, 11,
                    -0.7, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.font = font('800', Math.min(el.h * 0.46, el.w * 0.12));
            ctx.textAlign = 'right';
            ctx.fillStyle = readableOn(c.text, headerSurface(state), 3);
        } else if (style === 'ocean') {
            ctx.fillStyle = hexA(c.accent, 0.9);
            ctx.beginPath();
            ctx.arc(el.x + el.w * 0.8, el.y + el.h * 0.3,
                Math.min(el.w * 0.08, el.h * 0.3), 0, Math.PI * 2);
            ctx.fill();
            [0.62, 0.76, 0.9].forEach((fy, i) => {
                ctx.strokeStyle = hexA('#ffffff', 0.75 - i * 0.16);
                ctx.lineWidth = 5;
                ctx.beginPath();
                for (let x = 0; x <= el.w; x += 18) {
                    const y = el.y + el.h * fy
                        + Math.sin((x / el.w) * Math.PI * 4 + i) * 10;
                    if (x === 0) ctx.moveTo(el.x + x, y);
                    else ctx.lineTo(el.x + x, y);
                }
                ctx.stroke();
            });
            ctx.font = font('800', Math.min(58, el.w * 0.14));
            ctx.textAlign = 'left';
            ctx.fillStyle = '#ffffff';
        } else if (style === 'contact') {
            if (!overlay) {
                const sky = ctx.createLinearGradient(el.x, el.y, el.x, el.y + el.h);
                sky.addColorStop(0, c.headerBg);
                sky.addColorStop(1, hexA(c.accent, 0.72));
                ctx.fillStyle = sky;
                ctx.fillRect(el.x, el.y, el.w, el.h);
                ctx.fillStyle = hexA('#ffffff', 0.9);
                ctx.beginPath();
                ctx.arc(el.x + el.w * 0.82, el.y + el.h * 0.24,
                    Math.min(el.w * 0.07, el.h * 0.2), 0, Math.PI * 2);
                ctx.fill();
                const hill = (color, base, peak) => {
                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.moveTo(el.x, el.y + el.h);
                    ctx.lineTo(el.x, el.y + base);
                    ctx.lineTo(el.x + el.w * 0.38, el.y + peak);
                    ctx.lineTo(el.x + el.w * 0.68, el.y + base + 24);
                    ctx.lineTo(el.x + el.w, el.y + peak + 54);
                    ctx.lineTo(el.x + el.w, el.y + el.h);
                    ctx.closePath();
                    ctx.fill();
                };
                hill(hexA(c.accent, 0.55), el.h * 0.62, el.h * 0.42);
                hill(hexA('#000000', 0.34), el.h * 0.78, el.h * 0.58);
            }
            const cardW = Math.min(el.w * 0.4, 460);
            const cardH = Math.min(el.h * 0.46, 190);
            const cardX = el.x + el.w - cardW - 36;
            const cardY = el.y + el.h - cardH - 28;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cardX, cardY, cardW, cardH);
            ctx.fillStyle = c.accent;
            ctx.fillRect(cardX, cardY, cardW, 8);
            ctx.font = font('800', Math.min(cardH * 0.42, cardW * 0.24));
            ctx.textAlign = 'left';
            ctx.fillStyle = readableOn(c.text, '#ffffff', 3);
            const contact = state.footerText || state.subtitle
                || state.headerTitle || '';
            if (contact) {
                let size = Math.min(24, cardW * 0.055);
                ctx.font = font('600', size, el.font || state.font);
                while (size > 11
                    && ctx.measureText(contact).width > cardW - 48) {
                    size *= 0.92;
                    ctx.font = font('600', size, el.font || state.font);
                }
                ctx.fillStyle = readableOn(c.accent, '#ffffff', 4.5);
                ctx.fillText(contact, cardX + 24, cardY + cardH * 0.82);
            }
        } else if (style === 'classicid') {
            ctx.fillStyle = readableOn(c.accent, headerSurface(state), 3);
            ctx.fillRect(el.x, el.y + el.h - 10, el.w, 10);
            ctx.font = font('800', Math.min(el.h * 0.72, el.w * 0.2));
            ctx.textAlign = 'right';
            ctx.fillStyle = readableOn('#ffffff', headerSurface(state), 3);
        }
        ctx.restore();
        ctx.textAlign = 'left';
    }

    function drawImageFit(ctx, img, el) {
        ctx.save();
        ctx.translate(el.x + el.w / 2, el.y + el.h / 2);
        ctx.scale(el.flipH ? -1 : 1, el.flipV ? -1 : 1);
        ctx.translate(-el.x - el.w / 2, -el.y - el.h / 2);
        if (el.fit === 'contain') {
            const scale = Math.min(el.w / img.naturalWidth, el.h / img.naturalHeight);
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            ctx.drawImage(img, el.x + (el.w - dw) / 2, el.y + (el.h - dh) / 2, dw, dh);
        } else {
            cover(ctx, img, el.x, el.y, el.w, el.h);
        }
        ctx.restore();
    }

    function drawCalendarBox(ctx, el, g, months) {
        const rows = Math.ceil(months.length / g.cols);
        const legendH = g.legendH ? g.gap + g.legendH : 0;
        const headingH = el.text && !isInlineEditing(el) ? 40 : 0;
        if (headingH) {
            ctx.font = font('800', Math.max(14,
                Math.min(30, (el.fontSize || 100) * 0.24)), el.font);
            ctx.fillStyle = readableOn(el.color || state.colors.text,
                state.colors.bg, 4.5);
            ctx.textAlign = el.align || 'left';
            const hx = el.align === 'center' ? el.x + el.w / 2
                : el.align === 'right' ? el.x + el.w : el.x;
            ctx.fillText(el.text, hx, el.y + 28);
            ctx.textAlign = 'left';
        }
        const blockH = (el.h - headingH - legendH
            - (rows - 1) * g.gap) / rows;
        const colW = (el.w - (g.cols - 1) * g.gap) / g.cols;
        /* Per month notes live under each month, inside the
         * same equal block every month gets. */
        const underMonths = el.id === 'calendar'
            && monthNotesUnderMonths(state, months.length)
            && g.monthNoteH > 0;
        const naturalBlockH = g.titleH + g.weekdayH + 6 * g.cellH
            + (underMonths ? g.monthNoteH : 0);
        const noteH = underMonths
            ? blockH * g.monthNoteH / Math.max(1, naturalBlockH) : 0;
        const gridH = blockH - noteH;
        const scaleY = gridH / (g.titleH + g.weekdayH + 6 * g.cellH);
        const scaled = { ...g,
            titleH: g.titleH * scaleY, weekdayH: g.weekdayH * scaleY,
            cellH: g.cellH * scaleY,
            baseTitleH: (g.baseTitleH || g.titleH) * scaleY,
            baseWeekdayH: (g.baseWeekdayH || g.weekdayH) * scaleY,
            baseCellH: (g.baseCellH || g.cellH) * scaleY };
        const noteItems = underMonths ? visibleHolidays(months) : [];
        months.forEach(([year, month], i) => {
            const x = el.x + (i % g.cols) * (colW + g.gap);
            const y = el.y + headingH
                + Math.floor(i / g.cols) * (blockH + g.gap);
            drawMonth(ctx, x, y, colW, year, month, scaled, el);
            if (underMonths) {
                const prefix = year + '-'
                    + String(month).padStart(2, '0') + '-';
                drawMonthNotes(ctx, x, y + gridH, colW, noteH,
                    noteItems.filter((item) =>
                        item.date.indexOf(prefix) === 0), el);
            }
        });
        if (g.legendH) {
            drawLegend(ctx, el.x, el.y + el.h - g.legendH, g.legendH,
                el.w, el);
        }
    }

    function textLines(ctx, text, maxWidth) {
        const lines = [];
        String(text || '').split('\n').forEach((paragraph) => {
            let line = '';
            paragraph.split(/\s+/).filter(Boolean).forEach((word) => {
                let rest = word;
                while (ctx.measureText(rest).width > maxWidth && rest.length > 1) {
                    let cut = rest.length - 1;
                    while (cut > 1
                        && ctx.measureText(rest.slice(0, cut)).width > maxWidth) {
                        cut--;
                    }
                    if (line) lines.push(line);
                    lines.push(rest.slice(0, cut));
                    line = '';
                    rest = rest.slice(cut);
                }
                const test = line ? line + ' ' + rest : rest;
                if (ctx.measureText(test).width > maxWidth && line) {
                    lines.push(line);
                    line = rest;
                } else {
                    line = test;
                }
            });
            if (line) lines.push(line);
        });
        return lines;
    }

    function drawTextElement(ctx, el, g) {
        if (isInlineEditing(el)) return;
        const text = el.text || (el.type === 'title' ? String(state.year) : '');
        if (!text) return;
        /* Wrap and clip to the part of the box on the sheet, so
         * a title box saved or resized past the edge reflows
         * inside the canvas instead of clipping at its border. */
        const box = textDrawBox(el, g);
        if (!box) return;
        const role = TYPO_ROLES.indexOf(el.type) !== -1 ? el.type : 'text';
        const typo = typoFor(state, role);
        let size = typoSize(el.fontSize || 24, typo);
        let lineHeight = size * (el.lineHeight || typo.lineHeight) / 100;
        ctx.fillStyle = el.color || state.colors.text;
        const setFont = () => {
            ctx.font = (el.italic ? 'italic ' : '')
                + font(typo.bold || el.bold ? '800' : '400', size, el.font);
            ctx.letterSpacing = (el.letterSpacing != null
                ? el.letterSpacing : typo.letterSpacing) + 'px';
        };
        setFont();
        let lines = textLines(ctx, text, box.w);
        /* Fit height includes descenders under the last baseline,
         * or a title like Padangkita loses the tail of its g. */
        const fits = () => (lines.length - 1) * lineHeight
            + size * 1.18 <= box.h;
        while (!fits() && size > 6) {
            size *= 0.92;
            lineHeight = size * (el.lineHeight || typo.lineHeight) / 100;
            setFont();
            lines = textLines(ctx, text, box.w);
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(box.x, box.y, box.w, box.h);
        ctx.clip();
        ctx.textAlign = el.align || 'left';
        const x = el.align === 'center' ? box.x + box.w / 2
            : el.align === 'right' ? box.x + box.w : box.x;
        lines.forEach((line, i) => {
            const y = box.y + size * 0.95 + i * lineHeight;
            ctx.fillText(line, x, y);
            if (el.underline) {
                const w = Math.min(ctx.measureText(line).width, box.w);
                const ux = el.align === 'center' ? x - w / 2
                    : el.align === 'right' ? x - w : x;
                ctx.fillRect(ux, y + Math.max(3, size * 0.12),
                    w, Math.max(2, size * 0.06));
            }
        });
        ctx.restore();
        ctx.textAlign = 'left';
        ctx.letterSpacing = '0px';
    }

    function cover(ctx, img, x, y, w, h) {
        const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        ctx.restore();
    }

    function headerFill(ctx, x, y, w, h) {
        const c = state.colors;
        if (state.headerStyle !== 'gradient') return c.headerBg;
        const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
        gradient.addColorStop(0, c.headerBg);
        gradient.addColorStop(1, c.accent);
        return gradient;
    }

    function dayColor(isoWeekday, holiday) {
        const c = state.colors;
        if (holiday) return holiday.type === 'joint_leave' ? c.joint : c.holiday;
        if (isoWeekday === 5) return c.friday;
        if (isoWeekday === 6) return c.saturday;
        if (isoWeekday === 7) return c.sunday;
        return c.day;
    }

    function hijriLabel(year, month) {
        try {
            const locale = (state.language === 'id' ? 'id-ID'
                : state.language) + '-u-ca-islamic-umalqura';
            return new Intl.DateTimeFormat(locale,
                { month: 'long', year: 'numeric' })
                .format(new Date(Date.UTC(year, month - 1, 1)));
        } catch (e) {
            return '';
        }
    }
    function wetonLabel(year, month) {
        const pasaran = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];
        const anchor = Date.UTC(1945, 7, 17);
        const days = Math.round((Date.UTC(year, month - 1, 1) - anchor) / 86400000);
        const date = new Date(Date.UTC(year, month - 1, 1));
        let weekday = '';
        try {
            weekday = new Intl.DateTimeFormat(
                state.language === 'id' ? 'id-ID' : state.language,
                { weekday: 'long', timeZone: 'UTC' }).format(date);
        } catch (e) {
            weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday',
                'Thursday', 'Friday', 'Saturday'][date.getUTCDay()];
        }
        return weekday + ' ' + pasaran[((days % 5) + 5) % 5];
    }
    function monthNote(year, month) {
        const parts = [];
        if (state.showHijri) parts.push(hijriLabel(year, month));
        if (state.showJavanese) parts.push(wetonLabel(year, month));
        return parts.filter(Boolean).join(' - ');
    }

    function drawMonth(ctx, x, y, w, year, month, g, el) {
        const c = state.colors;
        const names = monthNames();
        const monthTypo = typoFor(state, 'month');
        const weekdayTypo = typoFor(state, 'weekday');
        const dayTypo = typoFor(state, 'day');
        const style = state.designStyle || 'yeargrid';
        const elScale = Math.max(0.5, Math.min(2.2,
            (el && el.fontSize ? el.fontSize : 100) / 100));
        const elFont = el && el.font;
        const elColor = el && el.color;
        const monthSize = typoSize(
            Math.max(17, (g.baseTitleH || g.titleH) * 0.62),
            monthTypo) * elScale;
        let monthX = x;
        if (style === 'classicid') {
            ctx.fillStyle = c.accent;
            ctx.fillRect(x, y, w, g.titleH * 0.92);
            monthX = x + 12;
        } else if (style === 'yeargrid' || style === 'modular'
            || style === 'blackposter' || style === 'redframe'
            || style === 'bauhaus' || style === 'neon') {
            ctx.fillStyle = readableOn(c.accent, c.bg, 3);
            ctx.font = font('800', monthSize * 0.82, elFont);
            const num = String(month).padStart(2, '0');
            ctx.fillText(num, x, y + g.titleH * 0.72);
            monthX = x + ctx.measureText(num).width + 12;
        } else if (style === 'numerals' || style === 'hero'
            || style === 'editorial' || style === 'pastel'
            || style === 'botanical' || style === 'ocean') {
            ctx.fillStyle = readableOn(c.accent, c.bg, 3);
            ctx.fillRect(x, y + g.titleH * 0.82, 42, 4);
        }
        const monthLabel = !['numerals', 'hero', 'editorial', 'pastel',
                'botanical', 'ocean'].includes(style)
            ? names[month - 1].toUpperCase()
            : names[month - 1] + ' ' + year;
        const note = monthNote(year, month);
        let noteSize = Math.max(10, monthSize * 0.46);
        let noteW = 0;
        if (note) {
            ctx.font = font('600', noteSize, elFont);
            ctx.letterSpacing = '0px';
            while (noteSize > 6 && ctx.measureText(note).width > w * 0.52) {
                noteSize *= 0.92;
                ctx.font = font('600', noteSize, elFont);
            }
            noteW = ctx.measureText(note).width;
        }
        ctx.fillStyle = style === 'classicid'
            ? readableOn('#ffffff', c.accent, 4.5)
            : readableOn(elColor || c.text, c.bg, 4.5);
        ctx.font = font(monthTypo.bold ? '800' : '400', monthSize, elFont);
        ctx.letterSpacing = monthTypo.letterSpacing + 'px';
        let labelSize = monthSize;
        const labelRoom = w - (monthX - x)
            - (note ? noteW + 16 + (style === 'classicid' ? 12 : 0) : 0);
        while (labelSize > 6
            && ctx.measureText(monthLabel).width > labelRoom) {
            labelSize *= 0.92;
            ctx.font = font(monthTypo.bold ? '800' : '400', labelSize, elFont);
        }
        ctx.fillText(monthLabel, monthX, y + g.titleH * 0.72);
        if (note) {
            ctx.font = font('600', noteSize);
            ctx.letterSpacing = '0px';
            ctx.fillStyle = style === 'classicid'
                ? readableOn('#d7e0ec', c.accent, 4.5)
                : readableOn(c.accent, c.bg, 4.5);
            ctx.textAlign = 'right';
            ctx.fillText(note, x + w - (style === 'classicid' ? 12 : 0),
                y + g.titleH * 0.72);
            ctx.textAlign = 'left';
        }
        if (style === 'numerals') {
            ctx.fillStyle = hexA(c.accent, 0.16);
            ctx.font = font('800', g.titleH * 1.5, elFont);
            ctx.textAlign = 'right';
            ctx.fillText(String(month).padStart(2, '0'),
                x + w, y + g.titleH * 1.05);
            ctx.textAlign = 'left';
        }

        const order = state.weekStart === 'sunday' ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7];
        const labels = dayNames();
        const cellW = w / 7;
        ctx.font = font(weekdayTypo.bold ? '700' : '400',
            typoSize(Math.max(11, (g.baseWeekdayH || g.weekdayH) * 0.52),
                weekdayTypo) * elScale, elFont);
        ctx.letterSpacing = weekdayTypo.letterSpacing + 'px';
        ctx.textAlign = 'center';
        order.forEach((isoWeekday, i) => {
            ctx.fillStyle = readableOn(elColor && isoWeekday < 5
                ? elColor : dayColor(isoWeekday, null), c.bg, 4.5);
            ctx.fillText(labels[isoWeekday - 1], x + cellW * i + cellW / 2,
                y + g.titleH + g.weekdayH * 0.7);
        });
        ctx.textAlign = 'left';
        const first = new Date(Date.UTC(year, month - 1, 1));
        const lead = state.weekStart === 'sunday'
            ? first.getUTCDay() : (first.getUTCDay() + 6) % 7;
        const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const numSize = dayNumberSize(g.baseCellH || g.cellH, cellW,
            dayTypo, elScale);
        const javSize = state.showJavanese
            ? Math.max(8.5, Math.min(15, numSize * 0.54)) : 0;
        const cellLayout = holidayCellLayout(g.cellH, numSize,
            state.holidayStyle, javSize ? javSize + 5 : 0,
            !!state.showJavanese);
        /* Adjacent-month days sit faint in the empty cells, number
         * only: no holiday colour, marker, Arabic or Javanese, so
         * the month itself stays the loud one. */
        ctx.fillStyle = hexA(readableOn(elColor || c.text, c.bg, 4.5), 0.3);
        ctx.font = font(dayTypo.bold ? '800' : '600', numSize, elFont);
        ctx.letterSpacing = dayTypo.letterSpacing + 'px';
        ctx.textAlign = 'center';
        (state.showAdjacent === false ? []
            : adjacentDays(year, month, state.weekStart)
        ).forEach((adjacent) => {
            const cx = x + (adjacent.cell % 7) * cellW;
            const cy = y + g.titleH + g.weekdayH
                + Math.floor(adjacent.cell / 7) * g.cellH;
            ctx.fillText(String(adjacent.day), cx + cellW / 2,
                cy + cellLayout.numberBaseline);
        });
        ctx.textAlign = 'left';
        for (let day = 1; day <= days; day++) {
            const cell = lead + day - 1;
            const cx = x + (cell % 7) * cellW;
            const cy = y + g.titleH + g.weekdayH + Math.floor(cell / 7) * g.cellH;
            const date = new Date(Date.UTC(year, month - 1, day));
            const isoWeekday = (date.getUTCDay() + 6) % 7 + 1;
            const iso = isoDate(year, month, day);
            const holiday = state.showHolidays && state.country !== 'none'
                ? holidays[iso] : null;
            const isToday = state.showToday && iso === config.today;
            ctx.fillStyle = readableOn(isToday ? c.accent
                : elColor && !holiday && isoWeekday < 5 ? elColor
                : dayColor(isoWeekday, holiday), c.bg, 4.5);
            /* Same weight for every date: a heavier holiday weight
             * squishes the glyphs when the family has no such weight
             * (Space Grotesk stops at 700). Colour and the marker
             * carry the holiday, the number keeps its shape. */
            ctx.font = font(dayTypo.bold ? '800' : '600',
                numSize, elFont);
            ctx.letterSpacing = dayTypo.letterSpacing + 'px';
            ctx.textAlign = 'center';
            ctx.fillText(String(day), cx + cellW / 2,
                cy + cellLayout.numberBaseline);
            if (state.showArabic && cellW >= 30 && g.cellH >= 30) {
                const arabic = arabicHijriDay(year, month, day);
                if (arabic) {
                    let size = Math.max(9, Math.min(22,
                        numSize * 0.58, cellW * 0.3));
                    ctx.font = font('600', size, elFont);
                    ctx.letterSpacing = '0px';
                    while (size > 7
                        && ctx.measureText(arabic).width > cellW * 0.34) {
                        size *= 0.92;
                        ctx.font = font('600', size, elFont);
                    }
                    ctx.fillStyle = readableOn('#15803d', c.bg, 4.5);
                    ctx.textAlign = 'left';
                    ctx.fillText(arabic,
                        cx + cellW / 2 + numSize * 0.68,
                        cy + size + 2);
                    ctx.textAlign = 'center';
                }
            }
            if (state.showJavanese) {
                const jav = javaneseDate(year, month, day);
                let size = javSize;
                ctx.font = font('600', size, elFont);
                ctx.letterSpacing = '0px';
                const javText = jav.day + ' ' + jav.pasaran;
                while (size > 7
                    && ctx.measureText(javText).width > cellW - 4) {
                    size *= 0.92;
                    ctx.font = font('600', size, elFont);
                }
                ctx.fillStyle = holiday
                    ? readableOn(dayColor(isoWeekday, holiday), c.bg, 4.5)
                    : hexA(readableOn(c.text, c.bg, 4.5), 0.72);
                ctx.fillText(javText, cx + cellW / 2,
                    cy + cellLayout.numberBaseline + size + 4);
            }
            ctx.textAlign = 'left';
            if (holiday && state.holidayStyle === 'dot'
                && !state.showJavanese) {
                ctx.fillStyle = readableOn(dayColor(isoWeekday, holiday), c.bg, 3);
                ctx.beginPath();
                ctx.arc(cx + cellW / 2,
                    cy + cellLayout.markerY + cellLayout.markerSize / 2,
                    cellLayout.markerSize / 2, 0, Math.PI * 2);
                ctx.fill();
            } else if (holiday && state.holidayStyle === 'ring') {
                ctx.strokeStyle = readableOn(dayColor(isoWeekday, holiday), c.bg, 3);
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(cx + cellW / 2, cy + numSize * 0.82,
                    numSize * 0.72, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
        ctx.letterSpacing = '0px';
    }

    function drawLegend(ctx, x, y, height, width, el) {
        const c = state.colors;
        const entries = legendEntries(config.legend, state.language,
            state.country, c, config.labels);
        const typo = typoFor(state, 'list');
        let scale = Math.min(1, Math.max(0.45, (height || 36) / 36));
        if (width) {
            ctx.font = font(typo.bold ? '700' : '500',
                typoSize(16, typo), el && el.font);
            const natural = entries.reduce((sum, entry) =>
                sum + 34 + ctx.measureText(entry[1]).width + 26, -26);
            if (natural * scale > width) scale = Math.max(0.3, width / natural);
        }
        const size = typoSize(16 * scale, typo);
        ctx.font = font(typo.bold ? '700' : '500', size, el && el.font);
        ctx.letterSpacing = typo.letterSpacing + 'px';
        let lx = x;
        entries.forEach(([color, label]) => {
            ctx.fillStyle = readableOn(color, c.bg, 3);
            ctx.beginPath();
            ctx.arc(lx + 7 * scale, y + 14 * scale, 6 * scale,
                0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = readableOn((el && el.color) || c.text, c.bg, 4.5);
            ctx.fillText(label, lx + 20 * scale, y + 20 * scale);
            lx += (34 + ctx.measureText(label).width / scale + 26) * scale;
        });
        ctx.letterSpacing = '0px';
    }

    /* Notes under one month flow as one compact paragraph,
     * like a printed calendar: bold date, holiday name in its
     * color, entries separated by semicolons. The area height
     * is the same for every month, so a busy month shrinks
     * its type instead of growing taller than the others. */
    function drawMonthNotes(ctx, x, y, w, h, items, el) {
        if (!items.length || h < 18) return;
        const c = state.colors;
        const typo = typoFor(state, 'list');
        let scale = Math.max(0.5, Math.min(1.6,
            (el && el.fontSize ? el.fontSize : 100) / 100));
        let lines = [];
        let size = 16;
        let lineHeight = 20;
        for (let attempt = 0; attempt < 40; attempt++) {
            size = typoSize(16 * scale, typo);
            lineHeight = size * typo.lineHeight / 100;
            ctx.letterSpacing = typo.letterSpacing + 'px';
            const words = [];
            items.forEach((item, index) => {
                words.push({ text: String(Number(item.date.slice(8))),
                    bold: true, type: '' });
                displayHolidayName(item).split(/\s+/).filter(Boolean)
                    .forEach((word, wordIndex, all) => {
                        words.push({
                            text: word + (wordIndex === all.length - 1
                                && index < items.length - 1 ? ';' : ''),
                            bold: !!typo.bold, type: item.type });
                    });
            });
            lines = [];
            let line = [];
            let lineW = 0;
            words.forEach((word) => {
                ctx.font = font(word.bold ? '700' : '500', size,
                    el && el.font);
                word.width = ctx.measureText(word.text).width;
                const space = line.length ? size * 0.32 : 0;
                if (line.length && lineW + space + word.width > w) {
                    lines.push(line);
                    line = [];
                    lineW = 0;
                }
                word.x = lineW + (line.length ? size * 0.32 : 0);
                line.push(word);
                lineW = word.x + word.width;
            });
            if (line.length) lines.push(line);
            if (12 + lines.length * lineHeight <= h || scale <= 0.3) break;
            scale *= 0.94;
        }
        lines.forEach((line, index) => {
            const ly = y + 12 + size * 0.82 + index * lineHeight;
            line.forEach((word) => {
                ctx.font = font(word.bold ? '700' : '500', size,
                    el && el.font);
                ctx.fillStyle = readableOn(!word.type ? c.text
                    : word.type === 'joint_leave' ? c.joint : c.holiday,
                    c.bg, 4.5);
                ctx.fillText(word.text, x + word.x, ly);
            });
        });
        ctx.letterSpacing = '0px';
    }

    /* Per year is one flat list under the sheet, and a single
     * month page lists its notes under the month. Dates sit in
     * a fixed gutter, names wrap beside them, and columns are
     * balanced in reading order instead of sliced by count. */
    function drawList(ctx, g, el, months, items) {
        const c = state.colors;
        const names = monthNames();
        const typo = typoFor(state, 'list');
        const cols = holidayNoteColumns(el.w);
        const colW = (el.w - (cols - 1) * g.gap) / cols;
        const groups = holidayNoteGroups(items, months.length,
            state.holidayNotesMode, (i) => names[i],
            (item) => displayHolidayName(item));
        let scale = Math.max(0.35, Math.min(1.6,
            (g.listScale || 1) * el.h / Math.max(1, g.listH || el.h)
            * Math.max(0.5, Math.min(2.2,
                (el.fontSize ? el.fontSize : 100) / 100))));
        let columns = [];
        let size = 16;
        let lineHeight = 20;
        let gutter = 68;
        /* Print never truncates: wrap every name in full and
         * shrink the list type until all lines fit the box,
         * leaving the bottom margin below it untouched. */
        for (let attempt = 0; attempt < 40; attempt++) {
            size = typoSize(16 * scale, typo);
            lineHeight = size * typo.lineHeight / 100;
            ctx.font = font('700', size, el.font);
            const labels = groups.flatMap((group) =>
                group.entries.map((entry) => entry.dateLabel));
            gutter = labels.length
                ? Math.min(colW * 0.34,
                    Math.max(...labels.map((label) =>
                        ctx.measureText(label).width)) + 14 * scale)
                : 38;
            ctx.font = font(typo.bold ? '700' : '500', size, el.font);
            ctx.letterSpacing = typo.letterSpacing + 'px';
            const units = groups.map((group) => {
                const entries = group.entries.map((entry) => {
                    const lines = textLines(ctx, entry.name,
                        colW - gutter);
                    return { ...entry, lines,
                        height: lines.length * lineHeight
                            + lineHeight * 0.32 };
                });
                return { heading: group.heading, entries,
                    height: (group.heading ? lineHeight * 1.5 : 0)
                        + entries.reduce((sum, entry) =>
                            sum + entry.height, 0) };
            });
            columns = partitionHolidayNotes(units, cols);
            const tallest = columns.reduce((max, column) => Math.max(max,
                column.reduce((sum, unit) => sum + unit.height, 0)), 0);
            const headingH = 44 * scale * typo.size / 100;
            if (!items.length || headingH + tallest + 6 <= el.h
                || scale <= 0.12) break;
            scale *= 0.94;
        }
        ctx.fillStyle = readableOn(el.color || c.text, c.bg, 4.5);
        ctx.font = font('700', typoSize(19 * scale, typo), el.font);
        ctx.letterSpacing = typo.letterSpacing + 'px';
        const headingWords = config.legend
            && (config.legend[state.language] || config.legend.en);
        ctx.fillText(el.text && !isInlineEditing(el) ? el.text
            : (headingWords && headingWords.heading)
                || config.labels.holiday_list_heading,
            el.x, el.y + 20 * scale);
        ctx.font = font(typo.bold ? '700' : '500', size, el.font);
        if (!items.length) {
            ctx.fillText(config.labels.no_holidays, el.x, el.y + 48 * scale);
        }
        columns.forEach((column, col) => {
            const x = el.x + col * (colW + g.gap);
            let ly = el.y + 44 * scale * typo.size / 100 + size * 0.82;
            column.forEach((unit) => {
                if (unit.heading) {
                    ctx.font = font('700', size, el.font);
                    ctx.fillStyle = readableOn(el.color || c.text,
                        c.bg, 4.5);
                    ctx.fillText(unit.heading, x, ly);
                    ly += lineHeight * 1.5;
                }
                unit.entries.forEach((entry) => {
                    ctx.font = font('700', size, el.font);
                    ctx.fillStyle = readableOn(c.text, c.bg, 4.5);
                    ctx.textAlign = 'right';
                    ctx.fillText(entry.dateLabel,
                        x + gutter - 12 * scale, ly);
                    ctx.textAlign = 'left';
                    ctx.font = font(typo.bold ? '700' : '500', size,
                        el.font);
                    ctx.fillStyle = readableOn(
                        entry.item.type === 'joint_leave'
                            ? c.joint : c.holiday, c.bg, 4.5);
                    entry.lines.forEach((line) => {
                        ctx.fillText(line, x + gutter, ly);
                        ly += lineHeight;
                    });
                    ly += lineHeight * 0.32;
                });
            });
        });
        ctx.letterSpacing = '0px';
    }

    function hexA(hex, alpha) {
        const n = parseInt(hex.slice(1), 16);
        return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }

    function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines, center) {
        textLines(ctx, text, maxWidth).slice(0, maxLines)
            .forEach((line, i) => {
                if (center) {
                    ctx.textAlign = 'center';
                    ctx.fillText(line, x + maxWidth / 2, y + i * lineHeight);
                    ctx.textAlign = 'left';
                } else {
                    ctx.fillText(line, x, y + i * lineHeight);
                }
            });
    }

    function fetchHolidays(country) {
        holidaysCountry = country;
        const years = [...new Set(monthSequence(state.year, state.startMonth, state.months)
            .map((m) => m[0]))];
        holidays = {};
        return Promise.all(years.map((year) => {
            const url = config.ajaxUrl + '?action=pdkt-calendar-ajax&country='
                + encodeURIComponent(country) + '&year=' + year;
            return fetch(url).then((r) => r.json()).then((data) => {
                (data.holidays || []).forEach((h) => {
                    holidays[h.date] = { name: h.name, type: h.type };
                });
                config.holidayNames = Object.assign(
                    {}, config.holidayNames || {}, data.holidayNames || {});
            }).catch(() => {});
        }));
    }

    function setCountry(country) {
        state.country = country;
        syncActivePage(state);
        (state.pages || []).forEach((page) => {
            if (page.state) page.state.country = country;
        });
        syncPanel();
        if (country === 'none') {
            holidays = {};
            render();
            idle(() => drawGallery());
            return Promise.resolve();
        }
        return fetchHolidays(country).then(() => {
            render();
            idle(() => drawGallery());
        });
    }

    function updateAutoCountryLabel(country) {
        const name = (config.countries || {})[country] || country;
        const label = String(config.labels.automatic_country
            || 'Automatic (%s)').replace('%s', name);
        root.querySelectorAll('[data-pkcal-dropdown]'
            + '[data-pkcal-setting="country"]').forEach((dropdown) => {
            const options = dropdown.pkcalOptions
                || dropdown.querySelectorAll('.pkcal-dropdown__option');
            options.forEach((option) => {
                if (option.dataset.value !== 'auto') return;
                const text = option.querySelector('span');
                if (text) text.textContent = label;
            });
        });
    }

    function detectCountry() {
        if (state.countryChoice !== 'auto') return Promise.resolve();
        const fallback = defaults.autoCountry || defaults.country;
        return fetch('/cdn-cgi/trace').then((r) => r.text()).then((text) => {
            const picked = pickCountry(parseTrace(text), supported, fallback);
            updateAutoCountryLabel(picked);
            if (picked !== state.country) setCountry(picked);
            else syncPanel();
        }).catch(() => {
            updateAutoCountryLabel(fallback);
            syncPanel();
        });
    }


    /*
     * Custom dropdown and color popover: the builder never shows a
     * native select or color input. Menus are fixed-positioned from
     * the trigger rect, so panel/toolbar overflow cannot clip them;
     * they flip up when the space below is too small.
     */
    let openMenu = null;

    function closeMenus(except) {
        if (openMenu && openMenu !== except) {
            openMenu.menu.hidden = true;
            if (openMenu.home && openMenu.menu.parentNode !== openMenu.home) {
                openMenu.home.appendChild(openMenu.menu);
            }
            openMenu.trigger.setAttribute('aria-expanded', 'false');
            openMenu.wrapper.classList.remove('is-open');
            if (openMenu.popover) openMenu.popover.remove();
            openMenu = null;
        }
    }

    function positionMenu(trigger, menu, minWidth) {
        const rect = trigger.getBoundingClientRect();
        const vv = window.visualViewport;
        const viewW = vv ? vv.width : window.innerWidth;
        const viewH = vv ? vv.height : window.innerHeight;
        const viewLeft = vv ? vv.offsetLeft : 0;
        const viewTop = vv ? vv.offsetTop : 0;
        const width = Math.min(Math.max(rect.width, minWidth || 0),
            viewW - 16);
        menu.style.width = width + 'px';
        menu.style.left = Math.max(viewLeft + 8,
            Math.min(rect.left, viewLeft + viewW - width - 8)) + 'px';
        menu.style.maxHeight = '';
        menu.style.top = viewTop + 'px';
        menu.hidden = false;
        const placed = dropdownPlacement(
            { top: rect.top - viewTop, bottom: rect.bottom - viewTop },
            menu.scrollHeight, viewW, viewH);
        menu.style.top = (viewTop + placed.top) + 'px';
        menu.style.maxHeight = placed.height + 'px';
        menu.classList.toggle('is-up', placed.up);
        const selected = menu.querySelector('.is-selected');
        if (selected) selected.scrollIntoView({ block: 'nearest' });
    }

    function setDropdownValue(wrapper, value) {
        wrapper.dataset.value = value;
        let label = value;
        /*
         * While open, the menu is portaled to the root, outside the
         * wrapper: querying the wrapper alone finds no options, so
         * the field fell back to the raw value (three-months) and
         * the checkmark stayed on the previous option.
         */
        const options = wrapper.pkcalOptions
            || wrapper.querySelectorAll('.pkcal-dropdown__option');
        options.forEach((option) => {
            const selected = option.dataset.value === String(value);
            option.classList.toggle('is-selected', selected);
            option.setAttribute('aria-selected', selected ? 'true' : 'false');
            if (selected) label = option.querySelector('span').textContent;
        });
        const valueEl = wrapper.querySelector('.pkcal-dropdown__value');
        if (valueEl) valueEl.textContent = label;
    }

    function wireDropdown(wrapper, onPick) {
        const trigger = wrapper.querySelector('.pkcal-dropdown__trigger');
        const menu = wrapper.querySelector('.pkcal-dropdown__menu');
        const options = [...wrapper.querySelectorAll('.pkcal-dropdown__option')];
        wrapper.pkcalOptions = options;
        function open() {
            closeMenus(wrapper);
            /* Portal to the tool root, outside the panel: a
             * backdrop-filter or overflow ancestor turns fixed
             * positioning panel-relative and shifts the list.
             * The root stays inside the scoped wrapper, so the
             * stylesheet still applies to the menu. */
            menu.classList.toggle('pkcal-dropdown__menu--light',
                !!wrapper.closest('.pkcal-action-panel'));
            root.appendChild(menu);
            positionMenu(trigger, menu, 190);
            wrapper.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            openMenu = { wrapper, trigger, menu, home: wrapper };
            const selected = options.find((option) =>
                option.classList.contains('is-selected')) || options[0];
            if (selected) selected.focus({ preventScroll: true });
        }
        function close(refocus) {
            closeMenus(null);
            if (refocus) trigger.focus({ preventScroll: true });
        }
        trigger.addEventListener('click', () => {
            if (menu.hidden) open();
            else close(false);
        });
        trigger.addEventListener('keydown', (event) => {
            if (['ArrowDown', 'ArrowUp', 'Enter', ' '].indexOf(event.key) !== -1
                && menu.hidden) {
                event.preventDefault();
                open();
            } else if (event.key === 'Escape' && !menu.hidden) {
                event.preventDefault();
                close(true);
            }
        });
        options.forEach((option) => {
            option.addEventListener('click', () => {
                setDropdownValue(wrapper, option.dataset.value);
                close(true);
                onPick(option.dataset.value);
            });
        });
        /* The open menu is portaled to body, so keys pressed on a
         * focused option never bubble through the wrapper. */
        menu.addEventListener('keydown', (event) => {
            if (menu.hidden) return;
            const index = options.indexOf(document.activeElement);
            if (event.key === 'Escape') {
                event.preventDefault();
                close(true);
            } else if (event.key === 'Tab') {
                close(false);
            } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(event.key) !== -1) {
                event.preventDefault();
                const next = dropdownNextIndex(index, event.key, options.length);
                if (options[next]) options[next].focus({ preventScroll: true });
            } else if (/^[a-z0-9]$/i.test(event.key)) {
                const found = options.find((option) => option.textContent.trim()
                    .toLowerCase().charAt(0) === event.key.toLowerCase());
                if (found) found.focus({ preventScroll: true });
            }
        });
        return wrapper;
    }

    function createDropdown(options, value, onPick, label) {
        const wrapper = document.createElement('div');
        wrapper.className = 'pkcal-dropdown pkcal-dropdown--toolbar';
        wrapper.dataset.value = value;
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'pkcal-dropdown__trigger';
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        if (label) trigger.setAttribute('aria-label', label);
        trigger.innerHTML = '<span class="pkcal-dropdown__value"></span>'
            + '<span class="pkcal-dropdown__chev" aria-hidden="true"></span>';
        const menu = document.createElement('div');
        menu.className = 'pkcal-dropdown__menu';
        menu.setAttribute('role', 'listbox');
        menu.hidden = true;
        options.forEach(([optionValue, optionLabel]) => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'pkcal-dropdown__option';
            option.setAttribute('role', 'option');
            option.dataset.value = optionValue;
            option.innerHTML = '<span></span>'
                + '<span class="pkcal-dropdown__check" aria-hidden="true"></span>';
            option.querySelector('span').textContent = optionLabel;
            menu.appendChild(option);
        });
        wrapper.appendChild(trigger);
        wrapper.appendChild(menu);
        setDropdownValue(wrapper, value);
        return wireDropdown(wrapper, onPick);
    }

    const COLOR_PALETTE = ['#052962', '#0a3a7d', '#1d4ed8', '#0284c7', '#0f766e',
        '#14532d', '#15803d', '#84cc16', '#f4b942', '#e08a00', '#ea580c',
        '#c62828', '#991b1b', '#be185d', '#7e22ce', '#4338ca', '#111827',
        '#202b3c', '#43506a', '#687386', '#b7791f', '#d4af37', '#f7fee7',
        '#fff7ed', '#ffffff'];

    function setSwatchValue(button, hex) {
        const value = normalizeHex(hex) || '#000000';
        button.dataset.value = value;
        const chip = button.querySelector('.pkcal-swatch__chip');
        if (chip) chip.style.background = value;
        const label = button.querySelector('.pkcal-swatch__hex');
        if (label) label.textContent = value.toUpperCase();
    }

    function wireSwatch(button, onPick) {
        button.addEventListener('click', () => {
            if (openMenu && openMenu.wrapper === button) {
                closeMenus(null);
                return;
            }
            closeMenus(null);
            const L = config.labels;
            const pop = document.createElement('div');
            pop.className = 'pkcal-color-pop';
            pop.setAttribute('role', 'dialog');
            pop.setAttribute('aria-label', L.choose_color);
            pop.innerHTML = '<div class="pkcal-color-pop__grid"></div>'
                + '<label class="pkcal-color-pop__row"><span>' + L.hue + '</span>'
                + '<input type="range" min="0" max="360" data-hsl="h"></label>'
                + '<label class="pkcal-color-pop__row"><span>' + L.saturation + '</span>'
                + '<input type="range" min="0" max="100" data-hsl="s"></label>'
                + '<label class="pkcal-color-pop__row"><span>' + L.lightness + '</span>'
                + '<input type="range" min="0" max="100" data-hsl="l"></label>'
                + '<label class="pkcal-color-pop__row pkcal-color-pop__hex">'
                + '<span>' + L.hex_color + '</span>'
                + '<input type="text" spellcheck="false" maxlength="7"></label>';
            const grid = pop.querySelector('.pkcal-color-pop__grid');
            const hexInput = pop.querySelector('.pkcal-color-pop__hex input');
            const sliders = [...pop.querySelectorAll('[data-hsl]')];
            function syncControls(hex) {
                const hsl = hexToHsl(hex);
                sliders.forEach((slider) => {
                    slider.value = hsl[slider.dataset.hsl];
                });
                sliders[1].style.background = 'linear-gradient(90deg, '
                    + hslToHex(hsl.h, 0, hsl.l) + ', ' + hslToHex(hsl.h, 100, hsl.l) + ')';
                sliders[2].style.background = 'linear-gradient(90deg, #000, '
                    + hslToHex(hsl.h, hsl.s, 50) + ', #fff)';
                hexInput.value = hex.toUpperCase();
                grid.querySelectorAll('button').forEach((swatch) => {
                    swatch.classList.toggle('is-selected',
                        swatch.dataset.value === hex);
                });
            }
            function pick(hex, sync) {
                const value = normalizeHex(hex);
                if (!value) return;
                setSwatchValue(button, value);
                if (sync !== false) syncControls(value);
                onPick(value);
            }
            COLOR_PALETTE.forEach((hex) => {
                const swatch = document.createElement('button');
                swatch.type = 'button';
                swatch.className = 'pkcal-color-pop__swatch';
                swatch.dataset.value = hex;
                swatch.style.background = hex;
                swatch.setAttribute('aria-label', hex);
                swatch.addEventListener('click', () => pick(hex));
                grid.appendChild(swatch);
            });
            sliders.forEach((slider) => {
                slider.addEventListener('input', () => {
                    pick(hslToHex(sliders[0].value, sliders[1].value,
                        sliders[2].value));
                });
            });
            hexInput.addEventListener('input', () => {
                const value = normalizeHex(hexInput.value);
                hexInput.classList.toggle('is-error', !value);
                if (value) pick(value, false);
            });
            hexInput.addEventListener('change', () => syncControls(button.dataset.value));
            pop.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    closeMenus(null);
                    button.focus();
                }
            });
            root.appendChild(pop);
            positionMenu(button, pop, 248);
            button.setAttribute('aria-expanded', 'true');
            button.classList.add('is-open');
            openMenu = { wrapper: button, trigger: button, menu: pop, popover: pop };
            syncControls(button.dataset.value || '#000000');
        });
        return button;
    }

    function createSwatch(value, onPick, label) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pkcal-swatch pkcal-swatch--toolbar';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-expanded', 'false');
        if (label) button.setAttribute('aria-label', label);
        button.innerHTML = '<span class="pkcal-swatch__chip"></span>'
            + '<span class="pkcal-swatch__hex"></span>';
        setSwatchValue(button, value);
        return wireSwatch(button, onPick);
    }

    document.addEventListener('pointerdown', (event) => {
        if (!openMenu) return;
        if (openMenu.wrapper.contains(event.target)
            || openMenu.menu.contains(event.target)) return;
        closeMenus(null);
    }, true);
    window.addEventListener('resize', () => closeMenus(null));
    root.addEventListener('scroll', (event) => {
        if (!openMenu || openMenu.menu.contains(event.target)) return;
        if (openMenu.popover) {
            closeMenus(null);
            return;
        }
        positionMenu(openMenu.trigger, openMenu.menu, 190);
    }, true);

    function setTypography(role, prop, value) {
        if (editLocked()) return;
        state.typography = normalizeTypography(state.typography);
        state.typography[role][prop] = value;
        state.typography = normalizeTypography(state.typography);
        const core = elementById(role);
        if (core && prop === 'bold') core.bold = value;
        syncTypographyInputs();
        render();
    }

    function syncTypographyInputs() {
        const typo = normalizeTypography(state.typography);
        root.querySelectorAll('[data-pkcal-typo]').forEach((input) => {
            const parts = input.getAttribute('data-pkcal-typo').split('.');
            if (input.type === 'checkbox') input.checked = !!typo[parts[0]][parts[1]];
            else input.value = typo[parts[0]][parts[1]];
        });
        root.querySelectorAll('[data-pkcal-typo-out]').forEach((out) => {
            const parts = out.getAttribute('data-pkcal-typo-out').split('.');
            out.textContent = typo[parts[0]][parts[1]]
                + (parts[1] === 'letterSpacing' ? 'px' : '%');
        });
    }

    function scaleElements(ratioX, ratioY) {
        (state.elements || []).forEach((el) => {
            if (!el.dirty) return;
            el.x = Math.round(el.x * ratioX);
            el.y = Math.round(el.y * ratioY);
            el.w = Math.round(el.w * ratioX);
            el.h = Math.round(el.h * ratioY);
            if (el.fontSize && el.type !== 'calendar'
                && el.type !== 'list') {
                el.fontSize = Math.round(el.fontSize * ratioX);
            }
        });
    }

    function applySizePreset(preset) {
        const oldW = design.w;
        const oldH = design.h;
        state.sizePreset = preset;
        const dims = SIZE_PRESETS[preset];
        if (dims) {
            state.designWidth = dims[0];
            state.designHeight = dims[1];
        } else if (preset === 'custom') {
            state.designWidth = state.designWidth || design.w;
            state.designHeight = state.designHeight || design.h;
        } else {
            state.designWidth = 0;
            state.designHeight = 0;
        }
        const next = normalizeDesignSize(state);
        if (next.width && oldW) {
            scaleElements(next.width / oldW,
                next.height && oldH ? next.height / oldH : next.width / oldW);
        }
    }

    function setDesignSize(key, value) {
        if (editLocked()) return;
        const oldW = design.w;
        const oldH = design.h;
        const clamped = Math.round(clampNumber(value, 320, 6000, 0));
        if (!clamped) return;
        state.sizePreset = 'custom';
        state.designWidth = state.designWidth || design.w;
        state.designHeight = state.designHeight || design.h;
        if (state.lockAspect && oldW && oldH) {
            if (key === 'designWidth') {
                state.designHeight = Math.round(clamped * oldH / oldW);
            } else {
                state.designWidth = Math.round(clamped * oldW / oldH);
            }
        }
        state[key] = clamped;
        scaleElements(state.designWidth / oldW, state.designHeight / oldH);
        syncPanel();
        render();
    }

    function syncSizeInputs() {
        root.querySelectorAll('[data-pkcal-size]').forEach((input) => {
            if (document.activeElement === input) return;
            const key = input.getAttribute('data-pkcal-size');
            input.value = state[key] || design[key === 'designWidth' ? 'w' : 'h'];
        });
        root.querySelectorAll('[data-pkcal-size-current]').forEach((el) => {
            el.textContent = design.w + ' x ' + design.h + ' px';
        });
    }

    function bindPanel() {
        const pageOptionKeys = ['showList', 'holidayNotesMode',
            'showLegend', 'showHijri', 'showJavanese', 'showArabic',
            'showAdjacent',
            'headerTitle',
            'subtitle', 'footerText'];
        function syncShare(key) {
            const shareKeys = ['year', 'country', 'language',
                'holidayNotesMode', 'showLegend', 'showHijri',
                'showJavanese', 'showArabic', 'showAdjacent',
                'headerTitle', 'subtitle', 'footerText'];
            if (editorIsOpen() || shareKeys.indexOf(key) === -1) return;
            if (['headerTitle', 'subtitle', 'footerText']
                .indexOf(key) !== -1) scheduleLandingShareSync();
            else syncLandingShare(false);
        }
        function applySetting(key, value, checked) {
            if (editorIsOpen() && editLocked()) return;
            if (checked !== undefined) {
                state[key] = checked;
                if (pageOptionKeys.indexOf(key) !== -1) {
                    if (!editorIsOpen()) landingDirty = true;
                    syncActivePage(state);
                    (state.pages || []).forEach((page) => {
                        if (page.state) page.state[key] = checked;
                    });
                }
                if (key === 'showCalendar') {
                    state.blank = !checked;
                    const calendar = elementById('calendar');
                    if (calendar && checked) calendar.hiddenByUser = false;
                }
                if (checked && key === 'showHeader') {
                    ['headerImage', 'title', 'subtitle'].forEach((id) => {
                        const el = elementById(id);
                        if (el) el.hiddenByUser = false;
                    });
                }
                if (checked && key === 'showList') {
                    delete state.holidayNotesOff;
                    (state.pages || []).forEach((page) => {
                        if (page.state) delete page.state.holidayNotesOff;
                    });
                    const list = elementById('list');
                    if (list) list.hiddenByUser = false;
                }
            } else if (key === 'months') {
                state.months = Number(value) || defaults.months;
            } else if (key === 'startMonth' || key === 'year') {
                state[key] = Number(value);
            } else if (key === 'country') {
                if (!editorIsOpen()) landingDirty = true;
                state.countryChoice = value;
                syncActivePage(state);
                (state.pages || []).forEach((page) => {
                    if (page.state) page.state.countryChoice = value;
                });
                if (value === 'auto') {
                    setCountry(defaults.autoCountry || defaults.country);
                    detectCountry();
                    syncPanel();
                    syncShare(key);
                    return;
                }
                setCountry(value);
                syncPanel();
                syncShare(key);
                return;
            } else if (key === 'language') {
                if (!editorIsOpen()) landingDirty = true;
                state.language = value;
                syncActivePage(state);
                (state.pages || []).forEach((page) => {
                    if (page.state) page.state.language = value;
                });
                syncPanel();
                render();
                idle(() => drawGallery());
                syncShare(key);
                return;
            } else if (key.indexOf('dayName') === 0) {
                state.dayNames[Number(key.slice(7))] = String(value).trim();
            } else if (key.indexOf('monthName') === 0) {
                state.monthNames[Number(key.slice(9))] = String(value).trim();
            } else {
                state[key] = value;
                if (pageOptionKeys.indexOf(key) !== -1) {
                    if (!editorIsOpen()) landingDirty = true;
                    syncActivePage(state);
                    (state.pages || []).forEach((page) => {
                        if (page.state) page.state[key] = value;
                    });
                }
            }
            if (key === 'holidayNotesMode') {
                state.showList = value !== 'off';
                syncActivePage(state);
                (state.pages || []).forEach((page) => {
                    if (page.state) {
                        page.state.holidayNotesMode = value;
                        page.state.showList = state.showList;
                        if (state.showList) {
                            delete page.state.holidayNotesOff;
                        }
                    }
                });
                if (state.showList) {
                    delete state.holidayNotesOff;
                    const list = elementById('list');
                    if (list) list.hiddenByUser = false;
                }
                syncPanel();
            }
            if (key === 'sizePreset') {
                applySizePreset(value);
                syncPanel();
                render();
                return;
            }
            if (key === 'layout') {
                state.months = config.monthCounts[state.layout] || 1;
            }
            if (key === 'layout' || key === 'year' || key === 'startMonth' || key === 'months') {
                clampToYears(state, config.years);
                ['year', 'startMonth'].forEach((field) => {
                    const dropdown = root.querySelector(
                        '[data-pkcal-dropdown][data-pkcal-setting="' + field + '"]');
                    if (dropdown) setDropdownValue(dropdown, String(state[field]));
                });
                const monthsInput = root.querySelector(
                    'input[data-pkcal-setting="months"]');
                if (monthsInput) monthsInput.value = state.months;
            }
            if (key === 'year' || key === 'startMonth' || key === 'months') {
                if (state.country !== 'none') {
                    fetchHolidays(state.country).then(render);
                    syncShare(key);
                    return;
                }
            }
            render();
            syncShare(key);
        }
        root.querySelectorAll('input[data-pkcal-setting]').forEach((input) => {
            input.addEventListener('input', () => {
                const key = input.getAttribute('data-pkcal-setting');
                applySetting(key, input.value,
                    input.type === 'checkbox' ? input.checked : undefined);
                if (input.type === 'checkbox') syncPanel();
            });
        });
        root.querySelectorAll('[data-pkcal-dropdown]').forEach((dropdown) => {
            const key = dropdown.getAttribute('data-pkcal-setting');
            wireDropdown(dropdown, (value) => applySetting(key, value));
        });
        root.querySelectorAll('[data-pkcal-color]').forEach((button) => {
            const key = button.getAttribute('data-pkcal-color');
            wireSwatch(button, (hex) => {
                if (editLocked()) return;
                state.colors[key] = hex;
                if (key === 'bg') state.bgMode = 'color';
                syncPanel();
                render();
            });
        });
        root.querySelectorAll('[data-pkcal-bg-preset]').forEach((button) => {
            button.addEventListener('click', () => {
                if (editLocked()) return;
                applyBgPreset(state,
                    button.getAttribute('data-pkcal-bg-preset'));
                syncPanel();
                render();
            });
        });
        root.querySelectorAll('[data-pkcal-file]').forEach((input) => {
            input.addEventListener('change', () => {
                if (editLocked()) return;
                const key = input.getAttribute('data-pkcal-file');
                const file = input.files && input.files[0];
                const name = root.querySelector('[data-pkcal-file-name="' + key + '"]');
                const clear = root.querySelector('[data-pkcal-clear-file="' + key + '"]');
                if (name) name.textContent = file ? file.name : '';
                if (clear) clear.hidden = !file;
                if (file) setElementImage(key === 'bgImage' ? 'background' : key, file);
            });
        });
        root.querySelectorAll('[data-pkcal-file-pick]').forEach((button) => {
            button.addEventListener('click', () => {
                const input = root.querySelector('[data-pkcal-file="'
                    + button.getAttribute('data-pkcal-file-pick') + '"]');
                if (input) input.click();
            });
        });
        root.querySelectorAll('[data-pkcal-clear-file]').forEach((button) => {
            button.addEventListener('click', () => {
                if (editLocked()) return;
                const key = button.getAttribute('data-pkcal-clear-file');
                removeElementImage(key === 'bgImage' ? 'background' : key);
                const input = root.querySelector('[data-pkcal-file="' + key + '"]');
                if (input) input.value = '';
                const name = root.querySelector('[data-pkcal-file-name="' + key + '"]');
                if (name) name.textContent = '';
                button.hidden = true;
            });
        });
        root.querySelectorAll('[data-pkcal-typo]').forEach((input) => {
            input.addEventListener('input', () => {
                if (editLocked()) return;
                const parts = input.getAttribute('data-pkcal-typo').split('.');
                setTypography(parts[0], parts[1],
                    input.type === 'checkbox' ? input.checked : Number(input.value));
            });
        });
        root.querySelectorAll('[data-pkcal-size]').forEach((input) => {
            input.addEventListener('change', () => {
                setDesignSize(input.getAttribute('data-pkcal-size'),
                    Number(input.value));
            });
        });
        root.querySelectorAll('[data-pkcal-reset]').forEach((reset) => {
            reset.addEventListener('click', openResetConfirm);
        });
        root.querySelectorAll('[data-pkcal-new-design]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (editLocked() || !templatePopupApi) return;
                templatePopupApi.openNew();
            });
        });
        const fontOpen = root.querySelector('[data-pkcal-font-open]');
        if (fontOpen) fontOpen.addEventListener('click', () => openFontPicker(null));
    }

    function syncPanel() {
        normalizeOptionDefaults(state);
        root.querySelectorAll('input[data-pkcal-setting]').forEach((input) => {
            const key = input.getAttribute('data-pkcal-setting');
            if (input.type === 'checkbox') {
                input.checked = key === 'showCalendar'
                    ? !state.blank : !!state[key];
            }
            else if (input.type === 'radio') {
                input.checked = state[key] === input.value;
            }
            else if (key.indexOf('dayName') === 0) input.value = state.dayNames[Number(key.slice(7))];
            else if (key.indexOf('monthName') === 0) input.value = state.monthNames[Number(key.slice(9))];
            else if (state[key] !== undefined) input.value = state[key];
        });
        root.querySelectorAll('[data-pkcal-dropdown]').forEach((dropdown) => {
            const key = dropdown.getAttribute('data-pkcal-setting');
            const value = key === 'country' ? state.countryChoice : state[key];
            if (value !== undefined) setDropdownValue(dropdown, String(value));
        });
        root.querySelectorAll('[data-pkcal-color]').forEach((button) => {
            setSwatchValue(button,
                state.colors[button.getAttribute('data-pkcal-color')]);
        });
        const bg = normalizeBg(state);
        const activePreset = bg.mode === 'transparent' ? 'transparent'
            : bg.color === '#111827' ? 'dark'
            : bg.color === '#ffffff' ? 'light' : '';
        root.querySelectorAll('[data-pkcal-bg-preset]').forEach((button) => {
            const active = button.getAttribute('data-pkcal-bg-preset')
                === activePreset;
            button.classList.toggle('is-selected', active);
            button.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        syncTypographyInputs();
        syncSizeInputs();
        const current = root.querySelector('[data-pkcal-font-current]');
        if (current) {
            current.textContent = fontLabel(state.font);
            current.style.fontFamily = fontStack(state.font, config.fonts, customFonts);
        }
    }

    /*
     * Template gallery popup: centered, blurred backdrop, Escape and
     * backdrop close, focus returns to the button that opened it.
     * The preview is a real render from the same canvas renderer
     * with the preset applied to a copy of the current state.
     */
    function bindTemplates() {
        const popup = root.querySelector('[data-pkcal-templates]');
        const openers = root.querySelectorAll('[data-pkcal-templates-open]');
        if (!popup || !openers.length) return;
        const rows = [...popup.querySelectorAll('[data-pkcal-template]')];
        const previewCanvas = popup.querySelector('[data-pkcal-template-preview]');
        const nameEl = popup.querySelector('[data-pkcal-template-name]');
        const metaEl = popup.querySelector('[data-pkcal-template-meta]');
        const applyBtn = popup.querySelector('[data-pkcal-template-apply]');
        const search = popup.querySelector('[data-pkcal-template-search]');
        const empty = popup.querySelector('[data-pkcal-template-empty]');
        const blankBtn = popup.querySelector('[data-pkcal-template-blank]');
        const confirmBar = popup.querySelector('[data-pkcal-new-confirm]');
        const titleEl = popup.querySelector('#pkcal-templates-title');
        const hintEl = popup.querySelector('[data-pkcal-templates-hint]');
        let lastFocus = null;
        let selected = 0;
        let filter = 'all';
        /* The same popup serves Apply template and New design.
         * New design only replaces the design after an explicit
         * create, with a replace confirmation when it has edits. */
        let mode = 'apply';
        let pendingNew = undefined;

        function setMode(next) {
            mode = next;
            pendingNew = undefined;
            if (confirmBar) confirmBar.hidden = true;
            popup.classList.toggle('is-new-design', mode === 'new');
            if (blankBtn) blankBtn.hidden = mode !== 'new';
            if (titleEl) {
                titleEl.textContent = mode === 'new'
                    ? config.labels.new_design : config.labels.all_templates;
            }
            if (hintEl) {
                hintEl.textContent = mode === 'new'
                    ? config.labels.new_design_hint
                    : config.labels.templates_hint;
            }
            if (applyBtn) {
                applyBtn.textContent = mode === 'new'
                    ? config.labels.create_design
                    : config.labels.apply_template;
            }
        }

        function rowMatches(row) {
            if (!templateMatches(row, filter)) return false;
            const query = search ? search.value.trim().toLowerCase() : '';
            return !query || row.textContent.toLowerCase().includes(query);
        }

        function applyFilter() {
            let firstVisible = -1;
            rows.forEach((row, index) => {
                row.hidden = !rowMatches(row);
                if (!row.hidden && firstVisible === -1) firstVisible = index;
            });
            if (empty) empty.hidden = firstVisible !== -1;
            if (firstVisible !== -1 && rows[selected].hidden) {
                select(firstVisible, false);
            }
        }

        function presetAt(index) {
            return (config.templates || [])[index] || null;
        }

        function drawPreview() {
            const preset = presetAt(selected);
            if (!preset || !previewCanvas) return;
            const savedState = state;
            const savedImages = { ...images };
            const preview = JSON.parse(JSON.stringify(state));
            preview.startMonth = 1;
            preview.elements = [];
            applyTemplate(preview, preset, config.monthCounts, config.years, defaults);
            preview.headerImage = false;
            preview.bgImage = false;
            state = preview;
            Object.keys(images).forEach((key) => delete images[key]);
            const months = monthSequence(state.year, state.startMonth, state.months);
            const g = geometry(state, visibleHolidays(months));
            draw(previewCanvas, 960 / g.w);
            state = savedState;
            Object.assign(images, savedImages);
            if (nameEl) nameEl.textContent = preset.name;
            const row = rows[selected];
            if (metaEl && row) {
                const meta = row.querySelector('.pkcal-tpl__row-meta');
                metaEl.textContent = meta ? meta.textContent : '';
            }
        }

        function select(index, focus) {
            selected = Math.max(0, Math.min(rows.length - 1, index));
            rows.forEach((row, i) => {
                row.classList.toggle('is-selected', i === selected);
                row.setAttribute('aria-selected', i === selected ? 'true' : 'false');
            });
            drawPreview();
            ensureFont(presetAt(selected).settings.font).then(drawPreview);
            if (focus && rows[selected]) rows[selected].focus();
        }

        /*
         * Popup ad code stays inert in a template element until the
         * popup first opens from the landing page. Scripts are
         * recreated in order after the markup, waiting for each
         * external file, so an ad unit is requested at real size
         * and its inline initializer runs after its library.
         */
        async function activatePopupAd() {
            const slot = popup.querySelector('[data-pkcal-ad-slot="popup"]');
            if (!slot || slot.hasAttribute('data-pkcal-ad-loaded')) return;
            const template = slot.querySelector(
                'template[data-pkcal-ad-template]');
            const code = slot.querySelector('[data-pkcal-ad-code]');
            if (!template || !code) return;
            slot.setAttribute('data-pkcal-ad-loaded', '1');
            const fragment = template.content.cloneNode(true);
            const scripts = [...fragment.querySelectorAll('script')]
                .map((script) => ({
                    attributes: [...script.attributes]
                        .map((attr) => [attr.name, attr.value]),
                    text: script.textContent
                }));
            fragment.querySelectorAll('script')
                .forEach((script) => script.remove());
            code.append(fragment);
            template.remove();
            for (const item of scripts) {
                const script = document.createElement('script');
                item.attributes.forEach(([name, value]) =>
                    script.setAttribute(name, value));
                script.textContent = item.text;
                if (!script.src) {
                    code.append(script);
                    continue;
                }
                await new Promise((resolve) => {
                    const timer = setTimeout(resolve, 10000);
                    const done = () => {
                        clearTimeout(timer);
                        resolve();
                    };
                    script.addEventListener('load', done, { once: true });
                    script.addEventListener('error', done, { once: true });
                    code.append(script);
                });
            }
        }

        function open() {
            openMode('apply');
        }

        function openNew() {
            if (!editorIsOpen()) return;
            openMode('new');
        }

        function openMode(nextMode) {
            if (!popup.hidden || (editorIsOpen() && editLocked())) return;
            setMode(nextMode);
            lastFocus = document.activeElement;
            popup.hidden = false;
            if (!editorIsOpen()) {
                activatePopupAd();
                flushLandingShareSync();
            }
            setUrlState({ popup: 'templates' });
            lockScroll(true);
            guardScrollSurface(popup);
            applyFilter();
            select(selected, false);
            if (search) search.focus({ preventScroll: true });
            else if (rows[selected]) rows[selected].focus();
        }

        function close() {
            if (popup.hidden) return;
            pendingNew = undefined;
            if (confirmBar) confirmBar.hidden = true;
            popup.hidden = true;
            if (urlState.popup === 'templates') {
                setUrlState({ popup: null });
            }
            lockScroll(false);
            if (lastFocus && lastFocus.focus) lastFocus.focus();
        }

        function createNew(preset, confirmed) {
            if (editLocked()) return;
            if (editorChangedSinceOpen() && !confirmed) {
                pendingNew = preset;
                if (confirmBar) {
                    confirmBar.hidden = false;
                    const cancel = confirmBar.querySelector(
                        '[data-pkcal-new-confirm-cancel]');
                    if (cancel) cancel.focus({ preventScroll: true });
                    confirmBar.scrollIntoView({ block: 'nearest' });
                }
                return;
            }
            pendingNew = undefined;
            applyingUrl = true;
            close();
            applyingUrl = false;
            startNewDesign(preset);
            setUrlState({ popup: null });
        }

        function apply() {
            if (editorIsOpen() && editLocked()) return;
            const preset = presetAt(selected);
            if (!preset) return;
            if (mode === 'new') {
                createNew(preset);
                return;
            }
            applyingUrl = true;
            close();
            applyingUrl = false;
            if (!editorIsOpen()) landingDirty = true;
            applyPreset(preset);
            if (editorIsOpen()) {
                setUrlState({ popup: null });
            } else {
                urlState = { ...urlState, popup: null };
                syncLandingShare(true);
            }
        }
        templatePopupApi = {
            open,
            openNew,
            close,
            selectById(id) {
                const index = rows.findIndex((row) =>
                    row.getAttribute('data-pkcal-template') === id);
                if (index !== -1) select(index, false);
            }
        };

        openers.forEach((opener) => opener.addEventListener('click', open));
        if (search) search.addEventListener('input', applyFilter);
        popup.querySelectorAll('[data-pkcal-template-filter]')
            .forEach((btn) => btn.addEventListener('click', () => {
                filter = btn.getAttribute('data-pkcal-template-filter');
                popup.querySelectorAll('[data-pkcal-template-filter]')
                    .forEach((item) => {
                        const active = item === btn;
                        item.classList.toggle('is-active', active);
                        item.setAttribute('aria-pressed',
                            active ? 'true' : 'false');
                    });
                applyFilter();
            }));
        popup.querySelectorAll('[data-pkcal-templates-close]').forEach((el) => {
            el.addEventListener('click', close);
        });
        if (applyBtn) applyBtn.addEventListener('click', apply);
        if (blankBtn) {
            blankBtn.addEventListener('click', () => createNew(null));
        }
        if (confirmBar) {
            const cancel = confirmBar.querySelector(
                '[data-pkcal-new-confirm-cancel]');
            const replace = confirmBar.querySelector(
                '[data-pkcal-new-confirm-replace]');
            if (cancel) cancel.addEventListener('click', () => {
                pendingNew = undefined;
                confirmBar.hidden = true;
                if (applyBtn) applyBtn.focus({ preventScroll: true });
            });
            if (replace) replace.addEventListener('click', () => {
                createNew(pendingNew, true);
            });
        }
        rows.forEach((row, index) => {
            row.addEventListener('click', () => select(index, false));
            row.addEventListener('dblclick', () => {
                select(index, false);
                apply();
            });
        });
        popup.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                close();
                return;
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const visible = rows.map((row, index) => index)
                    .filter((index) => !rows[index].hidden);
                if (!visible.length) return;
                const at = visible.indexOf(selected);
                const next = event.key === 'ArrowDown'
                    ? visible[Math.min(visible.length - 1, at + 1)]
                    : visible[Math.max(0, at - 1)];
                select(next, true);
                return;
            }
            if (event.key === 'Enter'
                && (rows.indexOf(document.activeElement) !== -1
                    || document.activeElement === search)) {
                event.preventDefault();
                if (!rows[selected].hidden) apply();
                return;
            }
            if (event.key !== 'Tab') return;
            const focusable = [...popup.querySelectorAll(
                'button, input, a[href], iframe, [tabindex]:not([tabindex="-1"])')]
                .filter((el) => !el.hidden && el.offsetParent !== null);
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        });
    }

    /*
     * Editor layer: HTML overlay elements over the canvas for
     * selection, drag, and resize; contextual toolbar; upload popup
     * with in-browser compression; design autosaved to IndexedDB in
     * the visitor browser only.
     */
    const overlay = root.querySelector('[data-pkcal-overlay]');
    const toolbar = root.querySelector('[data-pkcal-toolbar]');
    const store = typeof indexedDB !== 'undefined' ? createDesignStore(indexedDB) : null;
    let dragging = false;
    let saveTimer = null;
    let restored = false;
    let pendingUpload = null;
    let popupReturnFocus = null;

    function overlayScale() {
        return 1;
    }

    function editorIsOpen() {
        const app = root.querySelector('[data-pkcal-app]');
        return !!(app && app.classList.contains('is-editor-open')
            && !app.classList.contains('is-preview'));
    }
    function previewIsOpen() {
        const app = root.querySelector('[data-pkcal-app]');
        return !!(app && app.classList.contains('is-preview'));
    }

    function presetById(id) {
        return (config.templates || [])
            .find((item) => item.id === id) || null;
    }
    function markTemplateCard(id) {
        root.querySelectorAll('[data-pkcal-gallery-template]')
            .forEach((card) => card.classList.toggle('is-active',
                card.getAttribute('data-pkcal-gallery-template') === id));
        if (templatePopupApi) templatePopupApi.selectById(id);
    }
    /*
     * The share baseline is what a fresh landing already shows:
     * admin defaults with the picked template applied. Hash values
     * only carry choices that differ from that, so a template that
     * already turns Hijri on does not repeat hijri=1 in the link.
     */
    function shareBaseline(templateId) {
        const preset = presetById(templateId)
            || presetById(defaults.templateId)
            || (config.templates || [])[0] || null;
        const key = preset ? preset.id : '';
        if (!shareBaselines[key]) {
            const base = freshState();
            if (preset) {
                applyTemplate(base, preset, config.monthCounts,
                    config.years, defaults);
            }
            base.templateId = key || defaults.templateId;
            shareBaselines[key] = normalizeOptionDefaults(base);
        }
        return shareBaselines[key];
    }
    function shareStateFromLanding() {
        normalizeOptionDefaults(state);
        const baseline = shareBaseline(state.templateId);
        const diff = (value, base) => value === base ? null : value;
        const text = (value, base) => {
            const clean = String(value || '').slice(0, URL_TEXT_MAX);
            return clean === String(base || '') ? null : clean;
        };
        return {
            template: state.templateId || baseline.templateId || null,
            year: diff(state.year, baseline.year),
            country: supported.length === 1 ? null
                : diff(state.countryChoice || 'auto',
                    baseline.countryChoice || 'auto'),
            lang: Object.keys(config.languages || {}).length === 1
                ? null : diff(state.language, baseline.language),
            holidays: diff(state.holidayNotesMode,
                baseline.holidayNotesMode),
            legend: diff(!!state.showLegend, !!baseline.showLegend),
            hijri: diff(!!state.showHijri, !!baseline.showHijri),
            jawa: diff(!!state.showJavanese, !!baseline.showJavanese),
            arab: diff(!!state.showArabic, !!baseline.showArabic),
            adjacent: diff(!!state.showAdjacent,
                !!baseline.showAdjacent),
            title: text(state.headerTitle, baseline.headerTitle),
            subtitle: text(state.subtitle, baseline.subtitle),
            footer: text(state.footerText, baseline.footerText),
            share: true
        };
    }
    function syncLandingShare(push) {
        if (applyingUrl || editorIsOpen()) return;
        clearTimeout(shareSyncTimer);
        shareSyncTimer = null;
        urlState = { ...urlState, ...shareStateFromLanding() };
        writeUrlState(push === true);
    }
    function scheduleLandingShareSync() {
        if (applyingUrl || editorIsOpen()) return;
        clearTimeout(shareSyncTimer);
        /* Typing a title must not spam replaceState per keystroke. */
        shareSyncTimer = setTimeout(() => syncLandingShare(false), 250);
    }
    function flushLandingShareSync() {
        if (shareSyncTimer) syncLandingShare(false);
    }
    function applyShareState(next, resetAbsent, deferRender) {
        normalizeOptionDefaults(state);
        const before = {
            templateId: state.templateId, year: state.year,
            countryChoice: state.countryChoice, country: state.country,
            language: state.language,
            holidayNotesMode: state.holidayNotesMode,
            showLegend: !!state.showLegend, showHijri: !!state.showHijri,
            showJavanese: !!state.showJavanese,
            showArabic: !!state.showArabic,
            showAdjacent: !!state.showAdjacent,
            headerTitle: state.headerTitle || '',
            subtitle: state.subtitle || '',
            footerText: state.footerText || ''
        };
        const sharedPreset = next.template
            ? presetById(next.template) : null;
        const targetTemplate = sharedPreset ? sharedPreset.id
            : !next.template && resetAbsent ? defaults.templateId
            : state.templateId;
        const baseline = shareBaseline(targetTemplate);
        const pick = (value, base, current) => value !== null
            && value !== undefined ? value
            : resetAbsent ? base : current;
        const years = config.years || [];
        const year = next.year !== null && years.indexOf(next.year) !== -1
            ? next.year : pick(null, baseline.year, state.year);
        const countryValid = supported.length > 1 && next.country
            && (next.country === 'auto' || next.country === 'none'
                || supported.indexOf(next.country) !== -1);
        const countryChoice = countryValid ? next.country
            : pick(null, baseline.countryChoice || 'auto',
                state.countryChoice || 'auto');
        const languages = Object.keys(config.languages || {});
        const language = languages.length > 1 && next.lang
            && languages.indexOf(next.lang) !== -1 ? next.lang
            : pick(null, baseline.language, state.language);
        const resolvedCountry = supported.length === 1 ? supported[0]
            : countryChoice === 'auto'
                ? defaults.autoCountry || defaults.country
                : countryChoice;
        /* Country, year, language and header text survive a
         * template pick, so set them first and let the preset
         * fetch holidays for the shared country, not the old one. */
        state.year = year;
        state.countryChoice = supported.length === 1
            ? supported[0] : countryChoice;
        state.country = resolvedCountry;
        state.language = language;
        state.headerTitle = pick(next.title, baseline.headerTitle,
            state.headerTitle || '');
        state.subtitle = pick(next.subtitle, baseline.subtitle,
            state.subtitle || '');
        let templateChanged = false;
        if (targetTemplate && targetTemplate !== state.templateId) {
            const preset = presetById(targetTemplate);
            if (preset) {
                applyPreset(preset);
                markTemplateCard(preset.id);
                templateChanged = true;
            }
        }
        const fields = {
            year,
            countryChoice: state.countryChoice,
            country: resolvedCountry,
            language,
            holidayNotesMode: pick(next.holidays,
                baseline.holidayNotesMode, state.holidayNotesMode),
            showLegend: pick(next.legend, !!baseline.showLegend,
                !!state.showLegend),
            showHijri: pick(next.hijri, !!baseline.showHijri,
                !!state.showHijri),
            showJavanese: pick(next.jawa, !!baseline.showJavanese,
                !!state.showJavanese),
            showArabic: pick(next.arab, !!baseline.showArabic,
                !!state.showArabic),
            showAdjacent: pick(next.adjacent, !!baseline.showAdjacent,
                !!state.showAdjacent),
            headerTitle: state.headerTitle,
            subtitle: state.subtitle,
            footerText: pick(next.footer, baseline.footerText,
                state.footerText || '')
        };
        fields.showList = fields.holidayNotesMode !== 'off';
        syncActivePage(state);
        Object.assign(state, fields);
        (state.pages || []).forEach((page) => {
            if (!page.state) return;
            Object.assign(page.state, fields);
            if (page.state.coverPage) {
                page.state.holidayNotesMode = 'off';
                page.state.showList = false;
            } else if (fields.showList) {
                delete page.state.holidayNotesOff;
            }
            (page.state.elements || []).forEach((el) => {
                if (el.type === 'calendar' && el.settings) {
                    el.settings.year = year;
                }
            });
        });
        if (fields.showList) delete state.holidayNotesOff;
        (state.elements || []).forEach((el) => {
            if (el.type === 'calendar' && el.settings) {
                el.settings.year = year;
            }
        });
        clampToYears(state, years);
        const changed = templateChanged
            || Object.keys(before).some((key) => before[key] !== state[key]);
        if (changed) landingDirty = true;
        syncPanel();
        if (resolvedCountry === 'none') {
            holidays = {};
            holidaysCountry = 'none';
        } else if (resolvedCountry !== holidaysCountry) {
            holidays = {};
            fetchHolidays(resolvedCountry).then(() => {
                if (!editorIsOpen()) render();
                idle(() => drawGallery());
            });
        }
        if (countryChoice === 'auto' && supported.length > 1
            && (before.countryChoice !== 'auto'
                || (deferRender && next.country === 'auto'))) {
            detectCountry();
        }
        if (!deferRender) {
            render();
            if (templateChanged || before.year !== state.year
                || before.country !== state.country
                || before.language !== state.language) {
                idle(() => drawGallery());
            }
        }
        return changed;
    }

    /*
     * Shareable URL state: editor in the query string (the server
     * serves it without theme header/footer, noindex), landing
     * choices and popup in the hash. Landing option changes
     * replace the hash in place; template, editor and popup
     * actions push one history entry each, so Back and Forward
     * walk those. Applying a URL never writes one back.
     */
    function writeUrlState(push) {
        if (applyingUrl) return;
        const hash = formatUrlState(urlState);
        const query = new URLSearchParams(window.location.search);
        URL_SHARE_KEYS.concat('popup')
            .forEach((key) => query.delete(key));
        if (urlState.editor) query.set('editor', '1');
        else query.delete('editor');
        const search = query.toString();
        const url = window.location.pathname
            + (search ? '?' + search : '') + hash;
        /* Compare the whole URL, not just the hash: opening the
         * editor only changes the query (?editor=1), and a hash
         * that stayed the same used to swallow that change. */
        if (url === window.location.pathname
            + window.location.search + window.location.hash) return;
        const method = push ? 'pushState' : 'replaceState';
        window.history[method]({ pkcal: { ...urlState } }, '', url);
        lastAppliedUrl = window.location.search + window.location.hash;
    }
    function setUrlState(patch, push) {
        if (applyingUrl) return;
        urlState = { ...urlState, ...patch };
        if (URL_SHARE_KEYS.some((key) => key in patch)) {
            urlState.share = true;
        }
        writeUrlState(push !== false);
    }
    function applyUrlState(next) {
        const previousShare = urlState.share;
        let canonicalShare = false;
        applyingUrl = true;
        try {
            urlState = { ...next };
            const wantEditor = next.editor
                || (!editLocked() && (next.popup === 'fonts'
                    || next.popup === 'history'));
            const app = root.querySelector('[data-pkcal-app]');
            const editorNow = !!(app
                && app.classList.contains('is-editor-open'));
            /* Share fields describe the landing, never the editor
             * design. Apply them to the landing before seeding the
             * editor, or after restoring the landing on the way
             * back; an editor that stays open keeps its own state
             * and the landing picks the hash up when it closes. */
            const resetAbsent = next.share || previousShare;
            if (editorNow && !wantEditor) {
                setEditorOpen(false);
                if (resetAbsent) applyShareState(next, true, false);
                canonicalShare = !!next.share;
            } else if (editorNow && wantEditor && !editorBooted) {
                setEditorOpen(true);
            } else if (!editorNow) {
                if (resetAbsent) applyShareState(next, true, false);
                canonicalShare = !!next.share;
                if (canonicalShare) {
                    urlState = { ...urlState,
                        ...shareStateFromLanding() };
                }
                if (wantEditor) setEditorOpen(true);
            }
            if (canonicalShare && editorNow && !wantEditor) {
                urlState = { ...urlState, ...shareStateFromLanding() };
            }
            if (next.popup === 'templates') {
                if (templatePopupApi) templatePopupApi.open();
            } else if (templatePopupApi) {
                templatePopupApi.close();
            }
            if (next.popup === 'fonts' && !editLocked()) {
                openFontPicker(null);
            } else closePopup(root.querySelector('[data-pkcal-fonts]'));
            if (next.popup === 'history' && !editLocked()) {
                openPopup('[data-pkcal-history]');
                renderHistory();
            } else {
                closePopup(root.querySelector('[data-pkcal-history]'));
            }
            if (previewApi) {
                previewApi.set(next.popup === 'preview', false, true);
            }
        } finally {
            applyingUrl = false;
        }
        /* A pasted hash may carry invalid or default values that
         * were ignored above; replace it with the exact landing
         * state so copying the address still shares this calendar. */
        if (canonicalShare) writeUrlState(false);
        lastAppliedUrl = window.location.search + window.location.hash;
    }
    function onUrlNavigate() {
        /* Back/Forward between landing and ?editor=1 changes only
         * the query; the hash alone cannot tell them apart. */
        if (window.location.search + window.location.hash
            === lastAppliedUrl) return;
        applyUrlState(parseUrlState(window.location.hash,
            window.location.search));
    }

    /*
     * Double-click is detected from pointer events on the overlay:
     * startDrag preventDefaults pointerdown, which suppresses the
     * compatibility click/dblclick events, the selection frame
     * covers the element divs once a section is selected, and
     * renderOverlay recreates both between the two clicks. Enter
     * the section, and open text editing when the hit element is
     * text.
     */
    function handleElementDoubleClick(event, fallback) {
        if (!editorIsOpen() || editLocked()) return;
        if (inlineEditor && !inlineEditor.hidden) return;
        if (event.target.dataset
            && (event.target.dataset.handle
                || event.target.dataset.rotate)) return;
        const point = stagePoint(event);
        const resolved = point && resolveClickElement(
            state.elements, point.x, point.y);
        const target = resolved || fallback;
        if (!target) return;
        const key = elementGroupKey(target);
        const entered = !key || enteredGroupKey === key;
        if (!entered) enterGroup(target);
        if (!target.locked && (entered || isTextElement(target))
            && (isTextElement(target) || isCaptionElement(target))) {
            openTextEdit(target);
        }
    }
    if (overlay) {
        let tapDown = null;
        let lastTap = null;
        /* Capture: startDrag stops pointerdown propagation. */
        overlay.addEventListener('pointerdown', (event) => {
            const hit = event.target.closest
                && event.target.closest(
                    '.pkcal-element, .pkcal-selection-box');
            tapDown = event.button === 0 && !event.shiftKey && !spaceHeld
                && hit && !(event.target.dataset
                    && (event.target.dataset.handle
                        || event.target.dataset.rotate))
                ? { x: event.clientX, y: event.clientY } : null;
        }, true);
        overlay.addEventListener('pointerup', (event) => {
            /* A finger lifting after a pinch is not a tap. */
            if (Date.now() - pinchEndedAt < 600) {
                tapDown = null;
                lastTap = null;
                return;
            }
            if (!tapDown || event.button !== 0) return;
            const down = tapDown;
            tapDown = null;
            if (Math.hypot(event.clientX - down.x,
                event.clientY - down.y) > 6) {
                lastTap = null;
                return;
            }
            const now = Date.now();
            if (lastTap && now - lastTap.time < 450
                && Math.hypot(event.clientX - lastTap.x,
                    event.clientY - lastTap.y) < 24) {
                lastTap = null;
                handleElementDoubleClick(event, elementById(selectedId));
                return;
            }
            lastTap = { time: now, x: event.clientX, y: event.clientY };
        }, true);
        overlay.addEventListener('pointercancel', () => {
            tapDown = null;
            lastTap = null;
        });
    }

    function renderOverlay() {
        if (!overlay || dragging) return;
        /* Landing is a read-only preview: no selection, handles, or
         * labels until the editor is opened. */
        if (!editorIsOpen() || editLocked()) {
            overlay.innerHTML = '';
            if (toolbar) toolbar.hidden = true;
            positionToolbar();
            return;
        }
        const scale = overlayScale();
        overlay.innerHTML = '';
        stripBackgroundElements(state.elements).filter((el) => !el.hidden)
            .sort((a, b) => a.z - b.z)
            .forEach((el) => {
                const div = document.createElement('div');
                const elBox = elementAabb(el);
                const overflow = (elBox.x < -1 || elBox.y < -1
                        || elBox.x + elBox.w > design.w + 1
                        || elBox.y + elBox.h > design.h + 1);
                div.className = 'pkcal-element'
                    + (selectedIds.indexOf(el.id) !== -1 ? ' is-selected' : '')
                    + (enteredGroupKey
                        && elementGroupKey(el) === enteredGroupKey
                        ? ' is-entered-child' : '')
                    + (el.locked ? ' is-locked' : '')
                    + (overflow ? ' is-overflow' : '');
                div.dataset.elementId = el.id;
                div.tabIndex = -1;
                positionOverlay(div, el, scale);
                const chip = document.createElement('span');
                chip.className = 'pkcal-element__label'
                    + (el.y < 44 ? ' is-below' : '');
                chip.textContent = elementLabel(el)
                    + (overflow ? ' - ' + config.labels.overflow_outside_sheet : '');
                div.appendChild(chip);
                if (overflow) {
                    const badge = document.createElement('span');
                    badge.className = 'pkcal-overflow-badge';
                    badge.textContent = '!';
                    badge.title = config.labels.overflow_outside_sheet;
                    badge.setAttribute('aria-label',
                        config.labels.overflow_outside_sheet);
                    div.appendChild(badge);
                }
                if (el.type === 'image' && !images[el.id]) {
                    const hint = document.createElement('span');
                    hint.className = 'pkcal-element__empty';
                    hint.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"'
                        + ' fill="none" stroke="currentColor" stroke-width="1.7"'
                        + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                        + '<rect x="3" y="5" width="18" height="14" rx="2"/>'
                        + '<circle cx="8.5" cy="10" r="1.6"/>'
                        + '<path d="M21 16l-5-5-9 9"/></svg>'
                        + '<span>' + elementLabel(el) + '</span>';
                    div.appendChild(hint);
                }
                if (selectedIds.length === 1 && el.id === selectedId
                    && !el.locked) {
                    ['nw', 'ne', 'sw', 'se'].forEach((handle) => {
                        const grip = document.createElement('span');
                        grip.className = 'pkcal-handle pkcal-handle--' + handle;
                        grip.dataset.handle = handle;
                        div.appendChild(grip);
                    });
                    const rotate = document.createElement('span');
                    rotate.className = 'pkcal-rotate-handle'
                        + (el.y < 70 ? ' is-below' : '');
                    rotate.dataset.rotate = '1';
                    rotate.title = config.labels.rotation;
                    rotate.innerHTML = '<svg viewBox="0 0 24 24" width="15"'
                        + ' height="15" fill="none" stroke="currentColor"'
                        + ' stroke-width="2.2" stroke-linecap="round"'
                        + ' stroke-linejoin="round" aria-hidden="true">'
                        + '<path d="M20 12a8 8 0 1 1-2.3-5.6"/>'
                        + '<path d="M20 3v4h-4"/></svg>';
                    div.appendChild(rotate);
                }
                div.addEventListener('pointerdown', (event) => startDrag(event, el, div));
                overlay.appendChild(div);
            });
        if (selectedIds.length > 1 || enteredGroupKey) {
            const members = enteredGroupKey
                ? state.elements.filter((el) => !el.hidden
                    && elementGroupKey(el) === enteredGroupKey)
                : selectedElements();
            const box = selectionBounds(members);
            if (box) {
                const frame = document.createElement('div');
                frame.className = 'pkcal-selection-box'
                    + (isHomogeneousGroup(members) ? ' is-section' : '')
                    + (enteredGroupKey ? ' is-entered' : '')
                    + (box.x < -1 || box.y < -1
                        || box.x + box.w > design.w + 1
                        || box.y + box.h > design.h + 1
                        ? ' is-overflow' : '');
                frame.style.left = box.x + 'px';
                frame.style.top = box.y + 'px';
                frame.style.width = box.w + 'px';
                frame.style.height = box.h + 'px';
                const chip = document.createElement('span');
                chip.className = 'pkcal-element__label'
                    + (box.y < 44 ? ' is-below' : '');
                chip.textContent = selectionLabel(members);
                frame.appendChild(chip);
                if (!enteredGroupKey && members.some((el) => !el.locked)) {
                    ['nw', 'ne', 'sw', 'se'].forEach((handle) => {
                        const grip = document.createElement('span');
                        grip.className = 'pkcal-handle pkcal-handle--' + handle;
                        grip.dataset.handle = handle;
                        frame.appendChild(grip);
                    });
                    const rotate = document.createElement('span');
                    rotate.className = 'pkcal-rotate-handle'
                        + (box.y < 70 ? ' is-below' : '');
                    rotate.dataset.rotate = '1';
                    rotate.title = config.labels.rotation;
                    rotate.innerHTML = '<svg viewBox="0 0 24 24" width="15"'
                        + ' height="15" fill="none" stroke="currentColor"'
                        + ' stroke-width="2.2" stroke-linecap="round"'
                        + ' stroke-linejoin="round" aria-hidden="true">'
                        + '<path d="M20 12a8 8 0 1 1-2.3-5.6"/>'
                        + '<path d="M20 3v4h-4"/></svg>';
                    frame.appendChild(rotate);
                }
                frame.addEventListener('pointerdown', (event) => {
                    if (enteredGroupKey
                        && !(event.target.dataset
                            && (event.target.dataset.handle
                                || event.target.dataset.rotate))) {
                        const point = stagePoint(event);
                        const hit = point && resolveClickElement(
                            state.elements, point.x, point.y);
                        if (hit && elementGroupKey(hit) === enteredGroupKey) {
                            startDrag(event, hit, frame);
                            return;
                        }
                        exitGroup();
                        if (hit) {
                            startDrag(event, hit, frame);
                            return;
                        }
                        startMarquee(event, event.shiftKey, null);
                        return;
                    }
                    const primary = elementById(selectedId) || members[0];
                    if (primary) startDrag(event, primary, frame);
                });
                overlay.appendChild(frame);
            }
        }
        placeSelectionLabels();
        renderToolbar();
    }

    function positionOverlay(div, el, scale) {
        div.style.left = el.x * scale + 'px';
        div.style.top = el.y * scale + 'px';
        div.style.width = el.w * scale + 'px';
        div.style.height = el.h * scale + 'px';
        div.style.transform = el.rotation
            ? 'rotate(' + normalizeRotation(el.rotation) + 'deg)' : '';
    }

    function isTextElement(el) {
        return ['title', 'subtitle', 'footer', 'year', 'text'].indexOf(el.type) !== -1;
    }

    function isCaptionElement(el) {
        return ['headerImage', 'calendar', 'list', 'image',
            'shape', 'line'].indexOf(el.type) !== -1;
    }

    function selectedElements() {
        return selectedIds.map(elementById).filter(Boolean);
    }

    function setSelection(ids, primaryId) {
        selectedIds = [...new Set((ids || []).filter((id) => elementById(id)))];
        selectedId = primaryId && selectedIds.indexOf(primaryId) !== -1
            ? primaryId : selectedIds[selectedIds.length - 1] || null;
        renderOverlay();
    }

    function clearSelection() {
        selectedIds = []; selectedId = null;
        enteredGroupKey = null;
        renderOverlay();
    }

    function sectionLabel(sectionId) {
        const labels = config.labels.sections || {};
        return labels[sectionId] || sectionId;
    }

    function selectionLabel(members) {
        if (isHomogeneousGroup(members)) {
            const key = elementGroupKey(members[0]);
            if (key.indexOf('section:') === 0) {
                return sectionLabel(key.slice(8));
            }
            return config.labels.group;
        }
        return config.labels.elements_selected
            .replace('%d', String(members.length));
    }

    function enterGroup(el) {
        const key = elementGroupKey(el);
        if (!key) return false;
        enteredGroupKey = key;
        selectedIds = [el.id];
        selectedId = el.id;
        renderOverlay();
        return true;
    }

    function exitGroup(reselect) {
        if (!enteredGroupKey) return false;
        const key = enteredGroupKey;
        enteredGroupKey = null;
        if (reselect) {
            const members = state.elements.filter((el) => !el.hidden
                && elementGroupKey(el) === key);
            selectedIds = members.map((el) => el.id);
            selectedId = selectedIds[selectedIds.length - 1] || null;
        }
        renderOverlay();
        return true;
    }

    function groupMemberIds(el) {
        if (!el || el.type === 'background') return [];
        if (enteredGroupKey && elementGroupKey(el) === enteredGroupKey) {
            return [el.id];
        }
        return groupMemberElements(state.elements, el)
            .map((item) => item.id);
    }

    function selectElement(id, additive) {
        const el = elementById(id);
        if (!el || el.type === 'background') {
            clearSelection();
            return;
        }
        const key = elementGroupKey(el);
        if (enteredGroupKey && key !== enteredGroupKey) {
            enteredGroupKey = null;
        }
        const members = groupMemberIds(el);
        if (additive) {
            const removing = members.every((member) =>
                selectedIds.indexOf(member) !== -1);
            setSelection(removing
                ? selectedIds.filter((member) => members.indexOf(member) === -1)
                : [...selectedIds, ...members], el.id);
            return;
        }
        setSelection(members, el.id);
    }

    function applyLayer(el, action) {
        if (!el || el.type === 'background') return;
        let members = selectedIds.indexOf(el.id) !== -1
            ? selectedElements() : groupMemberIds(el)
                .map(elementById).filter(Boolean);
        members = members.filter((item) => !item.locked);
        members.sort((a, b) => action === 'forward' || action === 'front'
            ? b.z - a.z : a.z - b.z);
        let changed = false;
        members.forEach((item) => {
            changed = moveLayerOrder(state.elements, item.id, action)
                || changed;
        });
        if (changed) render();
    }

    function startMarquee(event, additive, fallbackId) {
        if (editLocked()) return;
        const start = stagePoint(event);
        if (!start || !overlay) return;
        const baseSelection = additive ? [...selectedIds] : [];
        const pointerId = event.pointerId;
        const frame = document.createElement('div');
        frame.className = 'pkcal-marquee';
        frame.hidden = true;
        overlay.appendChild(frame);
        let moved = false;
        function onMove(moveEvent) {
            if (moveEvent.pointerId !== pointerId) return;
            const point = stagePoint(moveEvent);
            if (!point) return;
            const rect = { x: start.x, y: start.y,
                w: point.x - start.x, h: point.y - start.y };
            if (!moved && Math.hypot(rect.w, rect.h) * view.scale < 4) return;
            moved = true;
            dragging = true;
            frame.hidden = false;
            frame.style.left = Math.min(rect.x, rect.x + rect.w) + 'px';
            frame.style.top = Math.min(rect.y, rect.y + rect.h) + 'px';
            frame.style.width = Math.abs(rect.w) + 'px';
            frame.style.height = Math.abs(rect.h) + 'px';
            const found = elementsInMarquee(state.elements, rect);
            selectedIds = [...new Set([...baseSelection, ...found])];
            selectedId = selectedIds[selectedIds.length - 1] || null;
            overlay.querySelectorAll('[data-element-id]').forEach((node) => {
                node.classList.toggle('is-selected',
                    selectedIds.indexOf(node.dataset.elementId) !== -1);
            });
        }
        function onUp(upEvent) {
            if (upEvent.pointerId !== pointerId) return;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            frame.remove();
            dragging = false;
            if (!moved) {
                if (fallbackId) selectElement(fallbackId, additive);
                else if (!additive) clearSelection();
                else renderOverlay();
                return;
            }
            if (enteredGroupKey && !selectedElements().every((el) =>
                elementGroupKey(el) === enteredGroupKey)) {
                enteredGroupKey = null;
            }
            renderOverlay();
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    }

    function startDrag(event, el, div) {
        if (!editorIsOpen() || editLocked()) return;
        if (inlineEditor && !inlineEditor.hidden) return;
        /*
         * Element presses never reach the stage: without this the
         * viewport pan and pinch handlers also see the press and
         * the whole layout moves together with the element.
         */
        event.stopPropagation();
        const action = pointerDragAction(event.button, spaceHeld, el.type);
        if (action === 'pan') {
            event.preventDefault();
            startPan(event);
            return;
        }
        if (action === 'none') return;
        event.preventDefault();
        const handle = event.target.dataset ? event.target.dataset.handle : null;
        if (!handle && !(event.target.dataset && event.target.dataset.rotate)) {
            const point = stagePoint(event);
            const resolved = point
                && resolveClickElement(state.elements, point.x, point.y);
            if (resolved && resolved.id !== el.id) el = resolved;
        }
        const rotating = !!(event.target.dataset && event.target.dataset.rotate);
        if (el.type === 'background') return;
        if (event.pointerType === 'touch' && !event.shiftKey) {
            const alreadySelected = selectedIds.indexOf(el.id) !== -1;
            const bounds = alreadySelected
                ? selectionBounds(selectedElements()) : elementAabb(el);
            const stage = root.querySelector('[data-pkcal-viewport]');
            const coversViewport = !!(bounds && stage
                && (bounds.w * view.scale >= stage.clientWidth * 0.95
                    || bounds.h * view.scale >= stage.clientHeight * 0.8));
            if (touchDragAction(alreadySelected, coversViewport,
                !!(handle || rotating)) === 'pan') {
                event.preventDefault();
                startPan(event, alreadySelected ? null
                    : () => selectElement(el.id));
                return;
            }
        }
        if (!handle && !rotating && enteredGroupKey
            && elementGroupKey(el) !== enteredGroupKey) {
            enteredGroupKey = null;
        }
        if (event.shiftKey && !handle && !rotating) {
            selectElement(el.id, true);
            return;
        }
        const wasSelected = selectedIds.length === 1 && selectedId === el.id;
        if (selectedIds.indexOf(el.id) === -1
            || (!enteredGroupKey && elementGroupKey(el)
                && !isHomogeneousGroup(selectedElements()))) {
            selectElement(el.id);
        }
        const members = selectedElements()
            .filter((item) => !item.locked && item.type !== 'background');
        if (!members.length) return;
        const pointerId = event.pointerId;
        const startX = event.clientX;
        const startY = event.clientY;
        const origins = {};
        members.forEach((item) => { origins[item.id] = { ...item }; });
        const bounds = selectionBounds(members);
        const center = bounds && { x: bounds.x + bounds.w / 2,
            y: bounds.y + bounds.h / 2 };
        const startPoint = stagePoint(event);
        const startAngle = center && startPoint
            ? Math.atan2(startPoint.y - center.y, startPoint.x - center.x)
            : 0;
        let moved = false;
        function restoreOrigins() {
            members.forEach((item) => Object.assign(item, origins[item.id]));
        }
        function onMove(moveEvent) {
            if (moveEvent.pointerId !== pointerId) return;
            const delta = dragDelta(startX, startY,
                moveEvent.clientX, moveEvent.clientY, view.scale);
            if (!moved && !delta.moved) return;
            moved = true;
            dragging = true;
            restoreOrigins();
            if (rotating && center) {
                const point = stagePoint(moveEvent);
                if (!point) return;
                let degrees = (Math.atan2(point.y - center.y,
                    point.x - center.x) - startAngle) * 180 / Math.PI;
                if (moveEvent.shiftKey) degrees = Math.round(degrees / 15) * 15;
                rotateElements(members, degrees);
            } else if (handle) {
                resizeElements(members, handle, delta.dx, delta.dy,
                    moveEvent.shiftKey || members.length > 1
                        || !!elementGroupKey(el));
            } else {
                const snapped = moveEvent.altKey ? delta
                    : snapMoveDelta(members, delta.dx, delta.dy, design, 8);
                moveElements(members, snapped.dx, snapped.dy, design);
            }
            members.forEach((item) => {
                item.sheetW = design.w;
                item.sheetH = design.h;
            });
            draw(canvas, Math.max(2, window.devicePixelRatio || 1));
            members.forEach((item) => {
                const current = overlay.querySelector(
                    '[data-element-id="' + item.id + '"]');
                if (current) positionOverlay(current, item, overlayScale());
            });
            positionToolbar();
            const frame = overlay.querySelector('.pkcal-selection-box');
            const nextBounds = selectionBounds(members);
            if (frame && nextBounds) {
                frame.style.left = nextBounds.x + 'px';
                frame.style.top = nextBounds.y + 'px';
                frame.style.width = nextBounds.w + 'px';
                frame.style.height = nextBounds.h + 'px';
            }
        }
        function onUp(upEvent) {
            if (upEvent.pointerId !== pointerId) return;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (upEvent.type === 'pointercancel') {
                restoreOrigins();
                dragging = false;
                draw(canvas, Math.max(2, window.devicePixelRatio || 1));
                renderOverlay();
                return;
            }
            const wasDragging = dragging;
            dragging = false;
            if (moved) {
                render();
            } else if (wasSelected && !handle && !rotating
                && (!elementGroupKey(el)
                    || enteredGroupKey === elementGroupKey(el))
                && (isTextElement(el) || isCaptionElement(el))
                && !el.locked) {
                openInlineEdit(el);
            } else if (!wasDragging) {
                renderOverlay();
            }
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        void div;
    }

    function cloneElements(sources) {
        const groupMap = {};
        const sectionMap = {};
        const sourceList = (sources || [])
            .filter((el) => el.type !== 'background');
        const wholeSections = new Set();
        sourceList.forEach((el) => {
            if (!el.sectionId || el.sectionOff) return;
            const all = state.elements.filter((item) => !item.hidden
                && item.sectionId === el.sectionId && !item.sectionOff);
            const picked = sourceList.filter((item) =>
                item.sectionId === el.sectionId && !item.sectionOff);
            if (all.length > 1 && picked.length === all.length) {
                wholeSections.add(el.sectionId);
            }
        });
        const copies = [];
        sourceList.forEach((el, i) => {
                const copy = JSON.parse(JSON.stringify(el));
                copy.id = el.type + '-' + Date.now() + '-' + i + '-'
                    + Math.random().toString(36).slice(2, 7);
                if (['title', 'subtitle', 'footer', 'year'].indexOf(copy.type) !== -1) {
                    copy.type = 'text';
                }
                copy.x += 24;
                copy.y += 24;
                copy.z = nextLayerZ(state.elements);
                copy.dirty = true;
                copy.hidden = false;
                delete copy.hiddenByUser;
                if (copy.groupId) {
                    if (!groupMap[copy.groupId]) {
                        groupMap[copy.groupId] = 'group-' + Date.now() + '-'
                            + Math.random().toString(36).slice(2, 7);
                    }
                    copy.groupId = groupMap[copy.groupId];
                }
                if (copy.sectionId && wholeSections.has(copy.sectionId)) {
                    if (!sectionMap[copy.sectionId]) {
                        sectionMap[copy.sectionId] = 'section-copy-'
                            + Date.now() + '-'
                            + Math.random().toString(36).slice(2, 7);
                    }
                    copy.sectionId = sectionMap[copy.sectionId];
                    delete copy.sectionOff;
                } else {
                    delete copy.sectionId;
                    delete copy.sectionOff;
                }
                state.elements.push(copy);
                if (images[el.id]) images[copy.id] = images[el.id];
                copies.push(copy);
            });
        if (copies.length) {
            enteredGroupKey = null;
            selectedIds = copies.map((copy) => copy.id);
            selectedId = copies[copies.length - 1].id;
            render();
        }
        return copies;
    }

    function actionSources(el) {
        if (selectedIds.indexOf(el.id) !== -1 && selectedIds.length > 1) {
            return selectedElements();
        }
        return groupMemberIds(el).map(elementById).filter(Boolean);
    }

    function duplicateElement(el) {
        return cloneElements(actionSources(el))[0] || null;
    }

    function copyElement(el) {
        elementClipboard = JSON.parse(JSON.stringify(actionSources(el)));
    }

    function pasteElement() {
        if (!elementClipboard) return;
        cloneElements(Array.isArray(elementClipboard)
            ? elementClipboard : [elementClipboard]);
    }

    function deleteSelection() {
        const members = selectedElements()
            .filter((el) => !el.locked && el.type !== 'background');
        if (!members.length) return;
        const removeIds = new Set(removableElementIds(members));
        members.forEach((el) => {
            if (removeIds.has(el.id)) {
                delete images[el.id];
            } else {
                el.hidden = true;
                el.hiddenByUser = true;
                el.dirty = true;
            }
        });
        if (members.some((el) => el.id === 'calendar')) state.blank = true;
        if (members.some((el) => el.id === 'list')) {
            state.showList = false;
            state.holidayNotesMode = 'off';
            state.holidayNotesOff = true;
        }
        state.elements = deleteElements(state.elements, [...removeIds]);
        selectedIds = [];
        selectedId = null;
        enteredGroupKey = null;
        render();
        flushSave();
    }

    function groupSelection() {
        const members = selectedElements()
            .filter((el) => !el.locked && el.type !== 'background');
        if (members.length < 2) return;
        enteredGroupKey = null;
        groupElements(state.elements, members.map((el) => el.id),
            'group-' + Date.now() + '-'
            + Math.random().toString(36).slice(2, 7));
        render();
    }

    function ungroupSelection() {
        const ids = selectedIds.length ? selectedIds
            : groupMemberIds(elementById(selectedId));
        if (ungroupElements(state.elements, ids)) {
            enteredGroupKey = null;
            render();
        }
    }

    function elementLabel(el) {
        return (config.labels.elements && config.labels.elements[el.type]) || el.type;
    }

    function tbIcon(path) {
        return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"'
            + ' stroke="currentColor" stroke-width="2" stroke-linecap="round"'
            + ' stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
    }

    function tbButton(action, label, path, extra) {
        return '<button type="button" class="pkcal-toolbar__icon" data-tb="'
            + action + '" title="' + label + '" aria-label="' + label + '"'
            + (extra || '') + '>' + tbIcon(path) + '</button>';
    }

    function positionToolbar() {
        const app = root.querySelector('[data-pkcal-app]');
        const topbar = root.querySelector('.pkcal-topbar');
        if (app && topbar) {
            const height = topbar.offsetHeight + 'px';
            if (app.style.getPropertyValue('--pkcal-topbar-h') !== height) {
                app.style.setProperty('--pkcal-topbar-h', height);
                if (!viewTouched) requestAnimationFrame(fitStage);
            }
        }
    }

    function renderToolbar() {
        if (!toolbar) return;
        if (editLocked()) {
            toolbar.hidden = true;
            toolbar.innerHTML = '';
            return;
        }
        const el = elementById(selectedId);
        if (!el || el.hidden) {
            toolbar.hidden = true;
            toolbar.innerHTML = '';
            positionToolbar();
            return;
        }
        const L = config.labels;
        const members = selectedElements();
        const multi = members.length > 1;
        const editControl = () => tbButton('edit', L.edit_text,
            '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>');
        const fontControl = () => '<button type="button"'
            + ' class="pkcal-toolbar__font" data-tb="font" title="'
            + L.font + '" aria-label="' + L.font + '" style="font-family:'
            + fontStack(el.font || state.font, config.fonts, customFonts)
            + '"><span aria-hidden="true">Aa</span> '
            + fontLabel(el.font || state.font) + '</button>';
        const sizeControl = (value, min, max) => '<input type="number"'
            + ' class="pkcal-toolbar__num" data-tb="fontSize" title="'
            + L.font_size + '" aria-label="' + L.font_size + '" value="'
            + value + '" min="' + min + '" max="' + max + '">';
        const homogeneous = isHomogeneousGroup(members);
        let controls = '<span class="pkcal-toolbar__name">'
            + (homogeneous || multi ? selectionLabel(members)
                : elementLabel(el)) + '</span>';
        if (enteredGroupKey) {
            controls += tbButton('exitGroup', L.exit_section,
                '<path d="M15 6l-6 6 6 6"/>');
        } else if (homogeneous) {
            controls += tbButton('enterGroup', L.edit_section,
                '<path d="M9 6l6 6-6 6"/>');
        }
        if (multi) {
            controls += fontControl()
                + '<span data-tb-swatch="color"></span>';
        }
        if (!multi && isTextElement(el)) {
            controls += tbButton('edit', L.edit_text,
                    '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>')
                + '<button type="button" class="pkcal-toolbar__font" data-tb="font"'
                + ' title="' + L.font + '" aria-label="' + L.font + '"'
                + ' style="font-family:'
                + fontStack(el.font || state.font, config.fonts, customFonts) + '">'
                + '<span aria-hidden="true">Aa</span> '
                + fontLabel(el.font || state.font) + '</button>'
                + '<input type="number" class="pkcal-toolbar__num" data-tb="fontSize"'
                + ' title="' + L.font_size + '" aria-label="' + L.font_size + '"'
                + ' value="' + (el.fontSize || 24) + '" min="10" max="160">'
                + '<span data-tb-swatch="color"></span>'
                + '<button type="button" class="pkcal-toolbar__icon'
                + (el.bold ? ' is-active' : '') + '" data-tb="bold"'
                + ' title="' + L.bold + '" aria-label="' + L.bold + '"'
                + ' aria-pressed="' + (el.bold ? 'true' : 'false') + '">'
                + '<strong aria-hidden="true">B</strong></button>'
                + '<button type="button" class="pkcal-toolbar__icon'
                + (el.italic ? ' is-active' : '') + '" data-tb="italic"'
                + ' title="' + L.italic + '" aria-label="' + L.italic + '"'
                + ' aria-pressed="' + (el.italic ? 'true' : 'false') + '">'
                + '<em aria-hidden="true">I</em></button>'
                + '<button type="button" class="pkcal-toolbar__icon'
                + (el.underline ? ' is-active' : '') + '" data-tb="underline"'
                + ' title="' + L.underline + '" aria-label="' + L.underline + '"'
                + ' aria-pressed="' + (el.underline ? 'true' : 'false') + '">'
                + '<u aria-hidden="true">U</u></button>'
                + '<span data-tb-dropdown="align"></span>'
                + '<span class="pkcal-toolbar__spacing">'
                + '<label title="' + L.line_height + '">'
                + '<span aria-hidden="true">LH</span>'
                + '<input type="range" min="80" max="220" step="5"'
                + ' data-tb="lineHeight" aria-label="' + L.line_height + '"'
                + ' value="' + (el.lineHeight || 118) + '"></label>'
                + '<label title="' + L.letter_spacing + '">'
                + '<span aria-hidden="true">LS</span>'
                + '<input type="range" min="-3" max="14" step="1"'
                + ' data-tb="letterSpacing" aria-label="'
                + L.letter_spacing + '" value="'
                + (el.letterSpacing != null ? el.letterSpacing : 0) + '">'
                + '</label></span>';
        }
        if (!multi && (el.type === 'headerImage' || el.type === 'image')) {
            if (el.type === 'headerImage') {
                controls += '<span data-tb-swatch="bgColor"'
                    + ' data-color-key="headerBg"></span>';
            }
            controls += tbButton('upload', L.upload_replace,
                    '<path d="M12 16V4m0 0 4 4m-4-4L8 8"/>'
                    + '<path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>')
                + '<span data-tb-dropdown="fit"></span>'
                + tbButton('flipH', L.flip_horizontal,
                    '<path d="M12 3v18M7 8l-4 4 4 4M17 8l4 4-4 4"/>')
                + tbButton('flipV', L.flip_vertical,
                    '<path d="M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4"/>')
                + editControl() + fontControl()
                + sizeControl(el.fontSize || 28, 10, 160)
                + (el.type === 'image'
                    ? '<span data-tb-swatch="color"></span>' : '')
                + '<span data-tb-swatch="textColor"></span>';
            if (images[el.id]) {
                controls += tbButton('removeImage', L.remove_image,
                    '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>');
            }
        }
        if (!multi && (el.type === 'shape' || el.type === 'line')) {
            controls += '<span data-tb-swatch="color"></span>'
                + editControl() + fontControl()
                + sizeControl(el.fontSize || 28, 10, 160)
                + '<span data-tb-swatch="textColor"></span>';
            if (el.type === 'line') {
                controls += '<input type="number" class="pkcal-toolbar__num"'
                    + ' data-tb="thickness" title="' + L.thickness
                    + '" aria-label="' + L.thickness + '" value="'
                    + (el.thickness || 6) + '" min="1" max="80">';
            }
        }
        if (!multi && el.type === 'calendar') {
            controls += '<span data-tb-dropdown="layout"></span>'
                + '<span data-tb-dropdown="year"></span>'
                + editControl() + fontControl()
                + sizeControl(el.fontSize || 100, 50, 220)
                + '<span data-tb-swatch="color"></span>'
                + '<span data-tb-swatch="accent"></span>'
                + '<span data-tb-swatch="holiday"></span>'
                + tbButton('calendarSettings', L.calendar_settings,
                    '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/>'
                    + '<circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>');
        }
        if (!multi && el.type === 'list') {
            controls += editControl() + fontControl()
                + sizeControl(el.fontSize || 100, 50, 220)
                + '<span data-tb-swatch="color"></span>'
                + '<span data-tb-swatch="holiday"></span>';
        }
        {
            const grouped = members.some((item) => item.groupId)
                || homogeneous;
            const allLocked = members.every((item) => item.locked);
            if (multi) {
                controls += tbButton(grouped ? 'ungroup' : 'group',
                        grouped ? L.ungroup : L.group,
                        '<rect x="3" y="3" width="8" height="8"/>'
                        + '<rect x="13" y="13" width="8" height="8"/>'
                        + '<path d="M11 7h6a4 4 0 0 1 4 4v2M13 17H7a4 4 0 0 1-4-4v-2"/>')
                    + tbButton('align-left', L.align_left,
                        '<path d="M4 4v16M8 8h9M8 16h6"/>')
                    + tbButton('align-center', L.align_center,
                        '<path d="M12 4v16M6 8h12M8 16h8"/>')
                    + tbButton('align-right', L.align_right,
                        '<path d="M20 4v16M7 8h9M10 16h6"/>')
                    + tbButton('align-top', L.align_top,
                        '<path d="M4 4h16M8 8v9M16 8v6"/>')
                    + tbButton('align-middle', L.align_middle,
                        '<path d="M4 12h16M8 6v12M16 8v8"/>')
                    + tbButton('align-bottom', L.align_bottom,
                        '<path d="M4 20h16M8 7v9M16 10v6"/>')
                    + (homogeneous ? ''
                        : tbButton('distribute-horizontal',
                            L.distribute_horizontal,
                            '<path d="M4 4v16M20 4v16M12 8v8"/>')
                        + tbButton('distribute-vertical',
                            L.distribute_vertical,
                            '<path d="M4 4h16M4 20h16M8 12h8"/>'));
            } else if (grouped) {
                controls += tbButton('ungroup', L.ungroup,
                    '<rect x="3" y="3" width="8" height="8"/>'
                    + '<rect x="13" y="13" width="8" height="8"/>');
            }
            controls += '<span class="pkcal-toolbar__spacing">'
                + '<label title="' + L.opacity + '">'
                + '<span aria-hidden="true">%</span>'
                + '<input type="range" min="0" max="100" step="1"'
                + ' data-tb="opacity" aria-label="' + L.opacity + '"'
                + ' value="' + Math.round(elementOpacity(el) * 100) + '">'
                + '</label>'
                + '<label title="' + L.rotation + '">'
                + '<span aria-hidden="true">deg</span>'
                + '<input type="number" class="pkcal-toolbar__num"'
                + ' data-tb="rotation" aria-label="' + L.rotation + '"'
                + ' min="-180" max="180" step="1" value="'
                + Math.round(normalizeRotation(el.rotation)) + '">'
                + '</label></span>'
                + tbButton('lock', allLocked ? L.unlock : L.lock,
                    allLocked
                        ? '<rect x="5" y="11" width="14" height="9"/>'
                            + '<path d="M8 11V7a4 4 0 0 1 7.8-1.3"/>'
                        : '<rect x="5" y="11" width="14" height="9"/>'
                            + '<path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
                    allLocked ? ' aria-pressed="true"' : '');
            const selectionBox = selectionBounds(members);
            if (selectionBox && (selectionBox.x < -1 || selectionBox.y < -1
                || selectionBox.x + selectionBox.w > design.w + 1
                || selectionBox.y + selectionBox.h > design.h + 1)) {
                controls += tbButton('clamp', L.clamp_to_sheet,
                    '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>');
            }
        }
        if (controls.indexOf('data-tb') === -1) {
            toolbar.hidden = true;
            toolbar.innerHTML = '';
            positionToolbar();
            return;
        }
        toolbar.innerHTML = controls;
        toolbar.hidden = false;
        mountToolbarControls(el);
        bindToolbar(el);
        positionToolbar();
    }

    function mountToolbarControls(el) {
        const L = config.labels;
        toolbar.querySelectorAll('[data-tb-dropdown]').forEach((slot) => {
            const action = slot.getAttribute('data-tb-dropdown');
            let dropdown = null;
            if (action === 'align') {
                dropdown = createDropdown(
                    ['left', 'center', 'right'].map((align) => [align, L[align]]),
                    el.align || 'left',
                    (value) => { el.align = value; el.dirty = true; render(); },
                    L.align);
            } else if (action === 'fit') {
                dropdown = createDropdown(
                    [['cover', L.cover], ['contain', L.contain]],
                    el.fit === 'contain' ? 'contain' : 'cover',
                    (value) => { el.fit = value; el.dirty = true; render(); },
                    L.fit);
            } else if (action === 'layout') {
                dropdown = createDropdown(
                    Object.keys(config.monthCounts).map((layout) =>
                        [layout, (config.layouts && config.layouts[layout]) || layout]),
                    el.settings ? el.settings.layout : state.layout,
                    (value) => {
                        if (el.settings) {
                            el.settings.layout = value;
                            el.settings.months = config.monthCounts[value] || 1;
                            el.dirty = true;
                            render();
                            return;
                        }
                        state.layout = value;
                        state.months = config.monthCounts[state.layout] || 1;
                        clampToYears(state, config.years);
                        syncPanel();
                        if (state.country !== 'none') {
                            fetchHolidays(state.country).then(render);
                            return;
                        }
                        render();
                    },
                    L.layout_model);
            } else if (action === 'year') {
                dropdown = createDropdown(
                    (config.years || [state.year]).map((year) =>
                        [String(year), String(year)]),
                    String(el.settings ? el.settings.year : state.year),
                    (value) => {
                        if (el.settings) {
                            el.settings.year = Number(value);
                            el.dirty = true;
                            if (state.country !== 'none') {
                                fetchHolidays(state.country).then(render);
                                return;
                            }
                            render();
                            return;
                        }
                        state.year = Number(value);
                        clampToYears(state, config.years);
                        syncPanel();
                        if (state.country !== 'none') {
                            fetchHolidays(state.country).then(render);
                            return;
                        }
                        render();
                    },
                    L.year);
            }
            if (dropdown) slot.replaceWith(dropdown);
        });
        toolbar.querySelectorAll('[data-tb-swatch]').forEach((slot) => {
            const action = slot.getAttribute('data-tb-swatch');
            const colorKey = slot.getAttribute('data-color-key');
            const value = action === 'bgColor'
                ? state.colors[colorKey]
                : action === 'textColor'
                    ? (el.textColor || '#ffffff')
                    : action === 'accent' || action === 'holiday'
                        ? state.colors[action]
                        : (el.color || state.colors.text || '#202b3c');
            const swatchLabel = action === 'textColor' ? L.text_color
                : action === 'accent' ? L.accent_color
                : action === 'holiday' ? L.holiday_color : L.color;
            slot.replaceWith(createSwatch(value, (hex) => {
                if (action === 'bgColor') {
                    state.colors[colorKey] = hex;
                        syncPanel();
                } else if (action === 'textColor') {
                    el.textColor = hex;
                } else if (action === 'accent' || action === 'holiday') {
                    state.colors[action] = hex;
                    syncPanel();
                } else if (selectedIds.length > 1) {
                    selectedElements().forEach((item) => {
                        item.color = hex;
                        item.textColor = hex;
                        item.dirty = true;
                    });
                } else {
                    el.color = hex;
                }
                el.dirty = true;
                el.sheetW = design.w;
                el.sheetH = design.h;
                render();
            }, swatchLabel));
        });
    }

    function bindToolbar(el) {
        toolbar.querySelectorAll('[data-tb]').forEach((control) => {
            const action = control.getAttribute('data-tb');
            control.addEventListener('change', () => {
                if (action !== 'rotation') return;
                const target = normalizeRotation(Number(control.value));
                const delta = normalizeRotation(
                    target - normalizeRotation(el.rotation));
                rotateElements(selectedElements(), delta);
                render();
            });
            control.addEventListener('input', () => {
                if (action === 'opacity') {
                    selectedElements()
                        .filter((item) => !item.locked
                            && item.type !== 'background')
                        .forEach((item) => {
                            item.opacity = clampNumber(
                                Number(control.value) / 100, 0, 1, 1);
                            item.dirty = true;
                        });
                    draw(canvas, Math.max(2, window.devicePixelRatio || 1));
                    scheduleSave();
                    return;
                } else if (action === 'fontSize') el.fontSize = Number(control.value) || el.fontSize;
                else if (action === 'lineHeight') el.lineHeight = Number(control.value);
                else if (action === 'letterSpacing') el.letterSpacing = Number(control.value);
                else if (action === 'thickness') el.thickness = Number(control.value) || el.thickness;
                else if (action === 'bold' && control.type === 'checkbox') {
                    el.bold = control.checked;
                    const role = TYPO_ROLES.indexOf(el.type) !== -1 ? el.type : 'text';
                    state.typography = normalizeTypography(state.typography);
                    state.typography[role].bold = control.checked;
                    syncTypographyInputs();
                }
                else return;
                el.dirty = true;
                render();
            });
            control.addEventListener('click', () => {
                if (action === 'clamp') {
                    clampElementsToSheet(selectedElements(), design);
                    render();
                } else if (action === 'enterGroup') enterGroup(el);
                else if (action === 'exitGroup') exitGroup(true);
                else if (action === 'group') groupSelection();
                else if (action === 'ungroup') ungroupSelection();
                else if (action.indexOf('align-') === 0) {
                    alignElements(selectedElements(),
                        action.slice(6), design);
                    render();
                } else if (action.indexOf('distribute-') === 0) {
                    distributeElements(selectedElements(), action.slice(11));
                    render();
                } else if (action === 'lock') {
                    const members = selectedElements()
                        .filter((item) => item.type !== 'background');
                    const lock = members.some((item) => !item.locked);
                    members.forEach((item) => {
                        item.locked = lock;
                        item.dirty = true;
                    });
                    render();
                } else if (action === 'bold') {
                    el.bold = !el.bold;
                    const role = TYPO_ROLES.indexOf(el.type) !== -1 ? el.type : 'text';
                    state.typography = normalizeTypography(state.typography);
                    state.typography[role].bold = el.bold;
                    syncTypographyInputs();
                    el.dirty = true;
                    render();
                } else if (action === 'italic' || action === 'underline') {
                    el[action] = !el[action];
                    el.dirty = true;
                    render();
                } else if (action === 'flipH' || action === 'flipV') {
                    el[action] = !el[action];
                    el.dirty = true;
                    render();
                } else if (action === 'calendarSettings') {
                    const btn = root.querySelector('[data-pkcal-rail="settings"]');
                    if (btn) btn.click();
                } else if (action === 'edit') openTextEdit(el);
                else if (action === 'font') {
                    openFontPicker(selectedIds.length > 1
                        ? '__selection__' : el.id);
                }
                else if (action === 'upload') openUpload(el.id);
                else if (action === 'removeImage') removeElementImage(el.id);
            });
        });
    }

    const popupNames = { '[data-pkcal-fonts]': 'fonts',
        '[data-pkcal-history]': 'history' };
    function openPopup(selector) {
        const popup = root.querySelector(selector);
        if (!popup) return null;
        popupReturnFocus = document.activeElement;
        if (popup.hidden) lockScroll(true);
        popup.hidden = false;
        if (popupNames[selector]) {
            setUrlState({ popup: popupNames[selector] });
        }
        guardScrollSurface(popup);
        const focusable = popup.querySelector('textarea, button, input');
        if (focusable) focusable.focus();
        return popup;
    }

    function closePopup(popup) {
        if (!popup || popup.hidden) return;
        popup.hidden = true;
        const name = popup.hasAttribute('data-pkcal-fonts') ? 'fonts'
            : popup.hasAttribute('data-pkcal-history') ? 'history' : null;
        if (name && urlState.popup === name) {
            setUrlState({ popup: null });
        }
        lockScroll(false);
        if (popupReturnFocus && popupReturnFocus.focus) popupReturnFocus.focus();
    }

    const inlineEditor = root.querySelector('[data-pkcal-inline-editor]');
    let inlineSession = null;
    let inlineElement = null;

    function syncTextState(el) {
        if (el.type === 'title') state.headerTitle = el.text;
        if (el.type === 'subtitle') state.subtitle = el.text;
        if (el.type === 'footer') state.footerText = el.text;
        if (el.type === 'year') {
            el.customText = el.text !== String(state.year);
        }
    }

    function placeInlineEditor(el) {
        const size = el.fontSize || 24;
        inlineEditor.style.left = el.x + 'px';
        inlineEditor.style.top = el.y + 'px';
        inlineEditor.style.width = el.w + 'px';
        inlineEditor.style.height = Math.min(140,
            Math.max(Math.min(el.h, 140), size * 1.3)) + 'px';
        inlineEditor.style.font = font(el.bold ? '800' : '400', size, el.font);
        inlineEditor.style.lineHeight = '1.18';
        inlineEditor.style.color = el.textColor || el.color
            || state.colors.text;
        inlineEditor.style.textAlign = el.align || 'left';
        inlineEditor.style.fontStyle = el.italic ? 'italic' : 'normal';
        inlineEditor.style.textDecoration = el.underline ? 'underline' : 'none';
        inlineEditor.style.transform = el.rotation
            ? 'rotate(' + normalizeRotation(el.rotation) + 'deg)' : '';
        inlineEditor.style.opacity = String(elementOpacity(el));
    }

    function openInlineEdit(el) {
        if (editLocked()) return;
        if (!inlineEditor
            || (!isTextElement(el) && !isCaptionElement(el))) return;
        /* A rapid second tap on the text already being edited
         * must not stack a second session over the first. */
        if (inlineSession && inlineEditingId === el.id) {
            inlineEditor.focus();
            return;
        }
        if (inlineSession) finishInlineEdit(true);
        selectedIds = [el.id]; selectedId = el.id;
        inlineElement = el;
        inlineSession = createInlineEdit(el.text || '');
        inlineEditingId = el.id;
        el.editing = true;
        inlineEditor.value = el.text || '';
        placeInlineEditor(el);
        inlineEditor.hidden = false;
        draw(canvas, Math.max(2, window.devicePixelRatio || 1));
        /* The redraw swaps a non-dirty core element for a fresh
         * default object; edit the live one, not the orphan.
         * The canvas copy stays hidden through inlineEditingId,
         * so the swap cannot paint a ghost under the editor. */
        const live = elementById(el.id);
        if (live && live !== el) {
            delete el.editing;
            live.editing = true;
            inlineElement = live;
            placeInlineEditor(live);
        }
        renderOverlay();
        inlineEditor.focus();
        inlineEditor.select();
    }

    function finishInlineEdit(commit) {
        if (!inlineSession || !inlineElement) return;
        const el = inlineElement;
        el.text = commit ? inlineEditCommit(inlineSession)
            : inlineEditCancel(inlineSession);
        el.dirty = true;
        delete el.editing;
        syncTextState(el);
        const live = elementById(el.id);
        if (live && live !== el) {
            live.text = el.text;
            live.dirty = true;
            delete live.editing;
            syncTextState(live);
        }
        inlineSession = null;
        inlineElement = null;
        inlineEditingId = null;
        if (inlineEditor) inlineEditor.hidden = true;
        syncPanel();
        render();
    }

    if (inlineEditor) {
        inlineEditor.addEventListener('input', () => {
            if (!inlineSession || !inlineElement) return;
            inlineElement.text = inlineEditInput(inlineSession, inlineEditor.value);
            inlineElement.dirty = true;
            const size = inlineElement.fontSize || 24;
            const lines = Math.max(1, inlineEditor.value.split('\n').length);
            inlineElement.h = Math.max(inlineElement.h, lines * size * 1.18 + 8);
            inlineEditor.style.height = inlineElement.h + 'px';
            syncTextState(inlineElement);
            draw(canvas, Math.max(2, window.devicePixelRatio || 1));
            const live = elementById(inlineElement.id);
            if (live && live !== inlineElement) {
                delete inlineElement.editing;
                live.editing = true;
                inlineElement = live;
            }
        });
        inlineEditor.addEventListener('keydown', (event) => {
            event.stopPropagation();
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                finishInlineEdit(true);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                finishInlineEdit(false);
            }
        });
        inlineEditor.addEventListener('blur', () => finishInlineEdit(true));
        inlineEditor.addEventListener('pointerdown', (event) => event.stopPropagation());
    }

    function openTextEdit(el) {
        if (editLocked()) return;
        openInlineEdit(el);
    }

    let syncingEditLock = false;
    /*
     * View-only lock from the left rail, editor only. While
     * locked the design can be panned, zoomed, paged, previewed
     * and exported, but every editor surface is closed and
     * disabled. The landing is not the editor: its options,
     * year, settings and template switch keep working and no
     * lock banner shows there. The flag is global to the design
     * (never per page), persisted with the saved design and
     * mirrored to localStorage.
     */
    function syncEditLock() {
        if (syncingEditLock) return;
        syncingEditLock = true;
        try {
            const locked = editLocked();
            const app = root.querySelector('[data-pkcal-app]');
            root.classList.toggle('is-edit-locked', locked);
            if (app) app.classList.toggle('is-edit-locked', locked);
            const lockBtn = root.querySelector('[data-pkcal-lock-edit]');
            if (lockBtn) {
                lockBtn.classList.toggle('is-active', locked);
                lockBtn.setAttribute('aria-pressed',
                    locked ? 'true' : 'false');
                const label = locked ? config.labels.unlock_editing
                    : config.labels.lock_editing;
                lockBtn.setAttribute('aria-label', label);
                lockBtn.title = label;
                const text = lockBtn.querySelector(
                    '[data-pkcal-lock-label]');
                if (text) {
                    text.textContent = locked ? config.labels.unlock
                        : config.labels.lock;
                }
                const icon = lockBtn.querySelector(
                    '[data-pkcal-lock-icon]');
                if (icon) {
                    icon.innerHTML = '<svg viewBox="0 0 24 24" width="21"'
                        + ' height="21" fill="none" stroke="currentColor"'
                        + ' stroke-width="2" stroke-linecap="round"'
                        + ' stroke-linejoin="round" aria-hidden="true">'
                        + '<rect x="5" y="11" width="14" height="9"/>'
                        + (locked
                            ? '<path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
                            : '<path d="M8 11V7a4 4 0 0 1 7.8-1.2"/>')
                        + '</svg>';
                }
            }
            root.querySelectorAll('[data-pkcal-rail]').forEach((btn) => {
                btn.disabled = locked;
                if (locked) btn.classList.remove('is-active');
            });
            root.querySelectorAll('[data-pkcal-history-open]')
                .forEach((btn) => { btn.disabled = locked; });
            syncUndoRedoButtons();
            root.querySelectorAll('[data-pkcal-size]').forEach((input) => {
                input.disabled = locked;
            });
            if (locked) {
                selectedIds = []; selectedId = null;
                enteredGroupKey = null;
                if (inlineSession) finishInlineEdit(false);
                const drawer = root.querySelector('[data-pkcal-drawer]');
                if (drawer && !drawer.hidden) {
                    const close = drawer.querySelector(
                        '[data-pkcal-drawer-close]');
                    if (close) close.click();
                    else drawer.hidden = true;
                }
                const panel = root.querySelector('[data-pkcal-panel]');
                if (panel && !panel.hidden) {
                    const close = panel.querySelector(
                        '[data-pkcal-gear-close]');
                    if (close) close.click();
                    else panel.hidden = true;
                }
                if (editorIsOpen() && templatePopupApi) {
                    templatePopupApi.close();
                }
                ['[data-pkcal-fonts]', '[data-pkcal-history]',
                    '[data-pkcal-upload]', '[data-pkcal-confirm]']
                    .forEach((selector) => {
                        closePopup(root.querySelector(selector));
                    });
                document.querySelectorAll('.pkcal-context')
                    .forEach((menu) => { menu.hidden = true; });
                if (toolbar) toolbar.hidden = true;
                if (overlay) overlay.innerHTML = '';
                closeMenus(null);
            }
            root.querySelectorAll('[data-pkcal-panel] input,'
                + ' [data-pkcal-panel] button,'
                + ' [data-pkcal-panel] textarea,'
                + ' [data-pkcal-drawer] input,'
                + ' [data-pkcal-drawer] button,'
                + ' [data-pkcal-drawer] textarea')
                .forEach((control) => { control.disabled = locked; });
            if (locked && document.activeElement
                && document.activeElement.disabled
                && root.contains(document.activeElement)) {
                document.activeElement.blur();
            }
        } finally {
            syncingEditLock = false;
        }
    }
    function setEditLocked(locked) {
        if (editLocked() === !!locked) return;
        state.editLocked = !!locked;
        storeEditLock(state.editLocked);
        selectedIds = []; selectedId = null; enteredGroupKey = null;
        /* Locking is a view mode, not an edit: it must not land
         * on the undo stack. */
        applyingHistory = true;
        try {
            render();
        } finally {
            applyingHistory = false;
        }
        historyBaseline();
        flushSave();
        setStatus(state.editLocked
            ? config.labels.view_only : config.labels.editing_on);
    }

    function openUpload(elementId, create) {
        if (editLocked()) return;
        pendingUpload = { elementId, blob: null, img: null, create: !!create,
            results: [] };
        const popup = openPopup('[data-pkcal-upload]');
        popup.querySelector('[data-pkcal-upload-preview]').hidden = true;
        popup.querySelector('[data-pkcal-upload-use]').disabled = true;
        const input = popup.querySelector('[data-pkcal-upload-input]');
        input.value = '';
        input.multiple = !!create;
    }

    function loadImageFromBlob(blob) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = URL.createObjectURL(blob);
        });
    }

    /*
     * Compress in the browser: downscale to 1920px max dimension,
     * re-encode WebP/JPEG at 0.85, keep PNG when transparency exists.
     */
    function compressImageFile(file) {
        return loadImageFromBlob(file).then((img) => {
            const plan = compressPlan(img.naturalWidth, img.naturalHeight, 1920);
            const off = document.createElement('canvas');
            off.width = plan.width;
            off.height = plan.height;
            const ctx = off.getContext('2d');
            ctx.drawImage(img, 0, 0, plan.width, plan.height);
            let hasAlpha = false;
            if (file.type === 'image/png') {
                const data = ctx.getImageData(0, 0, plan.width, plan.height).data;
                for (let i = 3; i < data.length; i += 64) {
                    if (data[i] < 255) {
                        hasAlpha = true;
                        break;
                    }
                }
            }
            const type = hasAlpha ? 'image/png' : 'image/webp';
            return new Promise((resolve) => {
                off.toBlob((blob) => {
                    const finish = (finalBlob) => loadImageFromBlob(finalBlob).then((finalImg) =>
                        resolve({ blob: finalBlob, img: finalImg,
                            originalSize: file.size, width: plan.width, height: plan.height }));
                    if (blob && (hasAlpha || blob.type === 'image/webp')) finish(blob);
                    else off.toBlob(finish, 'image/jpeg', 0.85);
                }, type, 0.85);
            });
        });
    }

    function setElementImage(elementId, file) {
        setStatus(config.labels.preparing);
        compressImageFile(file).then((result) => {
            images[elementId] = { img: result.img, blob: result.blob };
            if (elementId === 'headerImage') state.headerImage = true;
            if (elementId === 'background') state.bgImage = true;
            setStatus('');
            render();
        }).catch(() => setStatus(config.labels.export_failed));
    }

    function removeElementImage(elementId) {
        delete images[elementId];
        if (elementId === 'headerImage') state.headerImage = false;
        if (elementId === 'background') state.bgImage = false;
        render();
    }


    /*
     * Font picker popup: system presets, curated Google Fonts (each
     * previewed in its own face, loaded lazily as items scroll into
     * view), and visitor-uploaded custom fonts stored in IndexedDB.
     */
    function currentFontValue() {
        if (fontTargetId === '__selection__') {
            const el = elementById(selectedId);
            return el ? (el.font || state.font) : state.font;
        }
        const el = fontTargetId ? elementById(fontTargetId) : null;
        return el ? (el.font || state.font) : state.font;
    }

    function applyFontChoice(value) {
        if (fontTargetId === '__selection__') {
            selectedElements().forEach((item) => {
                item.font = value;
                item.dirty = true;
            });
            syncPanel();
            ensureFont(value).then(render);
            render();
            return;
        }
        const el = fontTargetId ? elementById(fontTargetId) : null;
        if (el) {
            el.font = value;
            el.dirty = true;
        } else {
            state.font = value;
        }
        syncPanel();
        ensureFont(value).then(render);
        render();
    }

    function fontItem(value, name, meta, deletable) {
        const item = document.createElement('div');
        const selected = value === currentFontValue();
        item.className = 'pkcal-font-item' + (selected ? ' is-selected' : '');
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'pkcal-font-item__pick';
        pick.setAttribute('aria-pressed', selected ? 'true' : 'false');
        pick.style.fontFamily = fontStack(value, config.fonts, customFonts);
        pick.innerHTML = '<span class="pkcal-font-item__main">'
            + '<span class="pkcal-font-item__name"></span>'
            + '<span class="pkcal-font-item__preview"></span></span>'
            + '<span class="pkcal-font-item__meta"></span>'
            + '<span class="pkcal-font-item__check" aria-hidden="true"></span>';
        pick.querySelector('.pkcal-font-item__name').textContent = name;
        pick.querySelector('.pkcal-font-item__preview').textContent =
            config.labels.font_preview;
        pick.querySelector('.pkcal-font-item__meta').textContent = meta || '';
        pick.addEventListener('click', () => {
            applyFontChoice(value);
            closePopup(root.querySelector('[data-pkcal-fonts]'));
        });
        item.appendChild(pick);
        if (deletable) {
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'pkcal-icon-btn pkcal-font-item__delete';
            del.setAttribute('aria-label', config.labels.delete_font);
            del.textContent = '\u00d7';
            del.addEventListener('click', () => deleteCustomFont(value));
            item.appendChild(del);
        }
        item.dataset.fontValue = value;
        return item;
    }

    function renderFontCats() {
        const wrap = root.querySelector('[data-pkcal-font-cats]');
        if (!wrap) return;
        const L = config.labels;
        const cats = ['all', 'sans', 'serif', 'display', 'handwriting', 'mono'];
        wrap.innerHTML = '';
        cats.forEach((cat) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'pkcal-font-cat'
                + (fontCategory === cat ? ' is-active' : '');
            chip.setAttribute('role', 'tab');
            chip.setAttribute('aria-selected', fontCategory === cat ? 'true' : 'false');
            chip.textContent = cat === 'all' ? L.font_all
                : ((L.font_categories && L.font_categories[cat]) || cat);
            chip.addEventListener('click', () => {
                fontCategory = cat;
                renderFontCats();
                renderFontPicker();
            });
            wrap.appendChild(chip);
        });
    }

    function renderFontPicker() {
        const list = root.querySelector('[data-pkcal-font-list]');
        if (!list) return;
        const L = config.labels;
        const query = fontQuery.trim().toLowerCase();
        list.innerHTML = '';
        const group = (title) => {
            const head = document.createElement('h3');
            head.className = 'pkcal-font-group';
            head.textContent = title;
            list.appendChild(head);
        };
        const matches = (name) => !query
            || name.toLowerCase().indexOf(query) !== -1;
        const lazyItems = [];

        const systemKeys = Object.keys(config.fonts).filter((key) =>
            matches((config.fontLabels && config.fontLabels[key]) || key));
        if (systemKeys.length && fontCategory === 'all') {
            group(L.system_fonts);
            systemKeys.forEach((key) => {
                list.appendChild(fontItem(key,
                    (config.fontLabels && config.fontLabels[key]) || key, '', false));
            });
        }

        const google = filterGoogleFonts(config.googleFonts, fontQuery, fontCategory);
        if (google.length) {
            group(L.google_fonts);
            google.forEach((spec) => {
                const item = fontItem('g:' + spec.family, spec.family,
                    (L.font_categories && L.font_categories[spec.category])
                    || spec.category, false);
                list.appendChild(item);
                lazyItems.push(item);
            });
        }

        const custom = customFonts.filter((entry) => matches(entry.name));
        if (fontCategory === 'all' && (custom.length || !query)) {
            group(L.custom_fonts);
            custom.forEach((entry) => {
                const item = fontItem('c:' + entry.id, entry.name,
                    formatBytes(entry.blob ? entry.blob.size : 0), true);
                list.appendChild(item);
                lazyItems.push(item);
            });
        }

        const typed = normalizeGoogleFamily(fontQuery);
        const exact = (config.googleFonts || []).some((spec) =>
            spec.family.toLowerCase() === typed.toLowerCase());
        if (typed && !exact) {
            const fetchRow = document.createElement('button');
            fetchRow.type = 'button';
            fetchRow.className = 'pkcal-font-fetch-row';
            fetchRow.disabled = fontFetching;
            fetchRow.innerHTML = '<span class="pkcal-font-fetch-row__aa"'
                + ' aria-hidden="true">Aa</span><span class="pkcal-font-fetch-row__main">'
                + '<strong></strong><small></small></span>'
                + '<span class="pkcal-font-fetch-row__action"></span>';
            fetchRow.querySelector('strong').textContent = typed;
            fetchRow.querySelector('small').textContent = L.google_fonts;
            fetchRow.querySelector('.pkcal-font-fetch-row__action').textContent =
                fontFetching ? L.font_fetching : L.font_fetch;
            fetchRow.addEventListener('click', () => fetchGoogleFamily(typed));
            list.prepend(fetchRow);
        }

        if (typeof IntersectionObserver !== 'undefined') {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        ensureFont(entry.target.dataset.fontValue);
                        observer.unobserve(entry.target);
                    }
                });
            }, { root: list });
            lazyItems.forEach((item) => observer.observe(item));
        } else {
            lazyItems.forEach((item) => ensureFont(item.dataset.fontValue));
        }
    }

    /*
     * Fetch any Google Fonts family by name, no API key: the CSS2
     * stylesheet either loads and document.fonts confirms the face,
     * or the visitor gets a clear not-found error in the popup.
     */
    function fetchGoogleFamily(typed) {
        const family = normalizeGoogleFamily(typed);
        const error = root.querySelector('[data-pkcal-font-error]');
        if (!family || fontFetching) return;
        const curated = (config.googleFonts || []).find((spec) =>
            spec.family.toLowerCase() === family.toLowerCase());
        const name = curated ? curated.family : family;
        fontFetching = true;
        if (error) error.textContent = '';
        syncFontFetchButton();
        renderFontPicker();
        ensureFont('g:' + name, { quiet: true }).then((ok) => {
            fontFetching = false;
            syncFontFetchButton();
            if (!ok) {
                if (error) {
                    error.textContent = config.labels.font_not_found
                        .replace('%s', name);
                }
                const search = root.querySelector('[data-pkcal-font-search]');
                if (search) {
                    search.classList.remove('is-error');
                    void search.offsetWidth;
                    search.classList.add('is-error');
                    search.focus();
                }
                renderFontPicker();
                return;
            }
            applyFontChoice('g:' + name);
            closePopup(root.querySelector('[data-pkcal-fonts]'));
        });
    }

    function syncFontFetchButton() {
        const button = root.querySelector('[data-pkcal-font-fetch]');
        if (!button) return;
        button.disabled = fontFetching || !normalizeGoogleFamily(fontQuery);
        button.textContent = fontFetching
            ? config.labels.font_fetching : config.labels.font_fetch;
        button.classList.toggle('is-fetching', fontFetching);
    }

    function setFontUploadOpen(open) {
        const toggle = root.querySelector('[data-pkcal-font-upload-toggle]');
        const body = root.querySelector('[data-pkcal-font-upload-body]');
        if (!toggle || !body) return;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.classList.toggle('is-open', open);
        body.hidden = !open;
    }

    function openFontPicker(targetId) {
        if (editLocked()) return;
        fontTargetId = targetId;
        setFontUploadOpen(false);
        fontQuery = '';
        fontCategory = 'all';
        const error = root.querySelector('[data-pkcal-font-error]');
        if (error) error.textContent = '';
        const search = root.querySelector('[data-pkcal-font-search]');
        if (search) {
            search.value = '';
            search.classList.remove('is-error');
        }
        renderFontCats();
        renderFontPicker();
        syncFontFetchButton();
        openPopup('[data-pkcal-fonts]');
        if (search) search.focus();
    }

    function deleteCustomFont(value) {
        const id = parseFontValue(value).id;
        customFonts = customFonts.filter((entry) => entry.id !== id);
        if (state.font === value) state.font = 'sans';
        (state.elements || []).forEach((el) => {
            if (el.font === value) el.font = '';
        });
        syncPanel();
        renderFontPicker();
        render();
    }

    function handleCustomFontFile(file) {
        const error = root.querySelector('[data-pkcal-font-error]');
        const check = validateCustomFont(file && file.name, file && file.size);
        if (!check.ok) {
            if (error) {
                error.textContent = check.error === 'size'
                    ? config.labels.font_too_large : config.labels.font_invalid;
            }
            return;
        }
        const entry = {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            name: customFontDisplayName(file.name),
            blob: file,
            loaded: false
        };
        registerCustomFont(entry).then((ok) => {
            if (!ok) {
                if (error) error.textContent = config.labels.font_invalid;
                return;
            }
            customFonts.push(entry);
            if (error) error.textContent = '';
            applyFontChoice('c:' + entry.id);
            closePopup(root.querySelector('[data-pkcal-fonts]'));
        });
    }

    function bindFontPicker() {
        const popup = root.querySelector('[data-pkcal-fonts]');
        if (!popup) return;
        const input = popup.querySelector('[data-pkcal-font-input]');
        const dropzone = popup.querySelector('[data-pkcal-font-dropzone]');
        const search = popup.querySelector('[data-pkcal-font-search]');
        const fetchButton = popup.querySelector('[data-pkcal-font-fetch]');
        let searchTimer = null;
        if (search) {
            search.addEventListener('input', () => {
                fontQuery = search.value;
                search.classList.remove('is-error');
                syncFontFetchButton();
                clearTimeout(searchTimer);
                searchTimer = setTimeout(renderFontPicker, 120);
            });
            search.addEventListener('keydown', (event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    fetchGoogleFamily(search.value);
                }
            });
        }
        if (fetchButton) {
            fetchButton.addEventListener('click', () => {
                if (search) fetchGoogleFamily(search.value);
            });
        }
        const uploadToggle = popup.querySelector(
            '[data-pkcal-font-upload-toggle]');
        if (uploadToggle) {
            uploadToggle.addEventListener('click', () => {
                setFontUploadOpen(
                    uploadToggle.getAttribute('aria-expanded') !== 'true');
            });
        }
        popup.querySelector('[data-pkcal-font-upload]')
            .addEventListener('click', (event) => {
                event.stopPropagation();
                input.click();
            });
        dropzone.addEventListener('click', () => input.click());
        dropzone.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                input.click();
            }
        });
        input.addEventListener('change', () => {
            if (input.files[0]) handleCustomFontFile(input.files[0]);
            input.value = '';
        });
        ['dragover', 'dragenter'].forEach((name) => dropzone.addEventListener(name, (event) => {
            event.preventDefault();
            dropzone.classList.add('is-over');
        }));
        ['dragleave', 'drop'].forEach((name) => dropzone.addEventListener(name, (event) => {
            event.preventDefault();
            dropzone.classList.remove('is-over');
        }));
        dropzone.addEventListener('drop', (event) => {
            if (event.dataTransfer.files[0]) handleCustomFontFile(event.dataTransfer.files[0]);
        });
    }

    function openResetConfirm() {
        if (editLocked()) return;
        openPopup('[data-pkcal-confirm]');
    }

    function resetDesign() {
        const done = () => {
            storeEditLock(false);
            state = freshState();
            if (applyDefaultTemplate) applyDefaultTemplate();
            customFonts = [];
            Object.keys(images).forEach((key) => delete images[key]);
            selectedIds = []; selectedId = null; enteredGroupKey = null;
            undoStack = []; redoStack = [];
            syncPanel();
            setCountry(defaults.country);
            detectCountry();
            render();
            historyBaseline();
            syncUndoRedoButtons();
            editorMemory = captureMemory();
        };
        if (store) store.remove('current').then(done).catch(done);
        else done();
    }

    /*
     * New design from the template popup: a fresh design, not a
     * template merge into the old one. Country, language, year
     * and holiday options carry over; elements, images, custom
     * fonts and history do not. Landing memory is untouched.
     */
    function startNewDesign(preset) {
        if (editLocked()) return;
        const keep = {};
        ['country', 'countryChoice', 'language', 'year',
            'showHolidays', 'holidayNotesMode', 'showList',
            'showLegend', 'showHijri', 'showJavanese', 'showArabic',
            'showAdjacent'].forEach((key) => { keep[key] = state[key]; });
        state = freshState();
        Object.assign(state, keep);
        customFonts = [];
        Object.keys(images).forEach((key) => delete images[key]);
        selectedIds = []; selectedId = null; enteredGroupKey = null;
        undoStack = []; redoStack = [];
        if (preset) {
            applyPreset(preset);
            Object.assign(state, keep);
            state.showList = state.holidayNotesMode !== 'off';
            syncActivePage(state);
            (state.pages || []).forEach((page) => {
                if (!page.state) return;
                Object.assign(page.state, keep);
                page.state.showList = page.state.holidayNotesMode !== 'off';
            });
        } else {
            state.blank = true;
            state.showHeader = false;
            state.showList = false;
            state.holidayNotesMode = 'off';
            state.footerText = '';
            state.templateId = '';
            state.sizePreset = 'custom';
            state.designWidth = 1080;
            state.designHeight = 1080;
            state.elements = [];
        }
        syncPanel();
        historyBaseline();
        render();
        undoStack = []; redoStack = [];
        /* Sync the ensured elements into the active page before
         * the baseline, or the next async render looks like an
         * edit and revives undo for the fresh design. */
        syncActivePage(state);
        historyBaseline();
        syncUndoRedoButtons();
        editorBaseline = currentEditorFingerprint();
        editorMemory = captureMemory();
        flushSave();
        requestAnimationFrame(fitStage);
    }

    function scheduleSave() {
        if (!restored || restoring || !editorIsOpen()) return;
        if (!store) {
            if (savedNote) savedNote.textContent = config.labels.storage_unavailable;
            return;
        }
        pushUndo();
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveDesign, 800);
    }

    function flushSave() {
        if (!restored || !store) return Promise.resolve();
        clearTimeout(saveTimer);
        return saveDesign();
    }

    function saveDesign() {
        if (!editorIsOpen()) return Promise.resolve();
        if (savedNote) savedNote.textContent = config.labels.saving;
        const blobs = {};
        Object.keys(images).forEach((id) => {
            if (images[id] && images[id].blob) blobs[id] = images[id].blob;
        });
        const savedState = JSON.parse(JSON.stringify(state));
        savedState.elements = pruneEmptyImages(savedState.elements, blobs);
        return store.put('current', {
            version: 1,
            state: savedState,
            images: blobs,
            fonts: customFonts.map((entry) => ({
                id: entry.id, name: entry.name, blob: entry.blob
            }))
        }).then(() => {
            if (savedNote) savedNote.textContent = config.labels.saved;
        }).catch(() => {
            if (savedNote) savedNote.textContent = config.labels.storage_unavailable;
        });
    }

    function restoreDesign() {
        if (!store) {
            restored = true;
            if (savedNote) savedNote.textContent = config.labels.storage_unavailable;
            return Promise.resolve();
        }
        restoring = true;
        return store.get('current').then((saved) => {
            if (!saved || !saved.state || !Array.isArray(saved.state.elements)) return null;
            state = normalizeOptionDefaults(
                { ...freshState(), ...saved.state });
            let storedLock = null;
            try {
                storedLock = localStorage.getItem('pkcal-edit-locked');
            } catch (error) { storedLock = null; }
            state.editLocked = storedLock === null
                ? !!saved.state.editLocked : storedLock === '1';
            storeEditLock(state.editLocked);
            ensurePages(state);
            if (supported.length === 1) {
                state.country = supported[0];
                state.countryChoice = supported[0];
                (state.pages || []).forEach((page) => {
                    if (!page.state) return;
                    page.state.country = supported[0];
                    page.state.countryChoice = supported[0];
                });
            }
            const coreOnly = (state.elements || []).every((el) =>
                ['background','headerImage','title','subtitle','year','calendar','list','footer'].includes(el.id));
            if (state.pages.length === 1 && state.months === 1
                && (state.layout === 'month' || state.layout === 'month-side')
                && state.startMonth === 12 && coreOnly) {
                state.layout = 'twelve-grid';
                state.months = 12;
                state.startMonth = 1;
                state.elements = [];
            }
            stripLegacySubtitle(state);
            clampToYears(state, config.years);
            customFonts = (saved.fonts || []).map((entry) => ({
                id: entry.id, name: entry.name, blob: entry.blob, loaded: false
            }));
            const loads = Object.keys(saved.images || {}).map((id) =>
                loadImageFromBlob(saved.images[id]).then((img) => {
                    images[id] = { img, blob: saved.images[id] };
                }).catch(() => {}));
            return Promise.all(loads.concat(customFonts.map(registerCustomFont)))
                .then(() => {
                    if (!state.bgImage) delete images.background;
                    state.elements = pruneEmptyImages(state.elements, images);
                    fixSubtitleGap(state.elements);
                    return ensureDesignFonts();
                });
        }).then(() => {
            restoring = false;
            restored = true;
            /* Closed again before the saved design arrived: it
             * belongs to the editor memory, not the landing. */
            if (!editorIsOpen() && landingMemory) {
                editorMemory = captureMemory();
                applyMemory(landingMemory);
            }
            syncPanel();
            if (state.country && state.country !== 'none') {
                return fetchHolidays(state.country).then(render);
            }
            render();
            return null;
        }).catch(() => {
            restoring = false;
            restored = true;
            render();
        });
    }

    let imageSeq = 0;
    function addImageResults(results, point) {
        const addedIds = [];
        results.forEach((result, i) => {
            imageSeq += 1;
            const id = 'image-' + Date.now() + '-' + imageSeq;
            const el = newImageElement(id, design,
                result.width, result.height, point, i);
            el.z = nextLayerZ(state.elements);
            state.elements.push(el);
            images[id] = { img: result.img, blob: result.blob };
            addedIds.push(id);
        });
        selectedIds = addedIds;
        selectedId = addedIds[addedIds.length - 1] || null;
        normalizeLayerOrder(state.elements);
    }

    function addImageFiles(fileList, point) {
        if (editLocked()) return;
        const files = [...(fileList || [])]
            .filter((file) => file.type.indexOf('image/') === 0);
        if (!files.length) return;
        setStatus(config.labels.preparing);
        Promise.all(files.map(compressImageFile)).then((results) => {
            recordRecentUploads(results);
            addImageResults(results, point);
            setStatus('');
            render();
        }).catch(() => setStatus(config.labels.export_failed));
    }

    function stagePoint(event) {
        const box = root.querySelector('[data-pkcal-canvas-box]');
        if (!box) return null;
        const rect = box.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) / view.scale,
            y: (event.clientY - rect.top) / view.scale
        };
    }

    function recordRecentUploads(results) {
        results.forEach((result) => {
            recentUploads.unshift({
                id: 'upload-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
                blob: result.blob, img: result.img,
                width: result.width, height: result.height
            });
        });
        recentUploads = recentUploads.slice(0, 24);
        renderUploads();
        if (store) {
            store.put('uploads', recentUploads.map((entry) => ({
                id: entry.id, blob: entry.blob,
                width: entry.width, height: entry.height
            }))).catch(() => {});
        }
    }

    function renderUploads() {
        const grid = root.querySelector('[data-pkcal-uploads-grid]');
        const empty = root.querySelector('[data-pkcal-uploads-empty]');
        if (!grid) return;
        grid.innerHTML = '';
        if (empty) empty.hidden = recentUploads.length > 0;
        recentUploads.forEach((entry) => {
            const item = document.createElement('div');
            item.className = 'pkcal-uploads__item';
            const pick = document.createElement('button');
            pick.type = 'button';
            pick.className = 'pkcal-uploads__pick';
            pick.setAttribute('aria-label', config.labels.add_image);
            const thumb = document.createElement('img');
            thumb.alt = '';
            thumb.src = entry.url || (entry.url = URL.createObjectURL(entry.blob));
            pick.appendChild(thumb);
            pick.addEventListener('click', () => {
                addImageResults([entry], null);
                render();
            });
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'pkcal-uploads__delete';
            del.setAttribute('aria-label', config.labels.delete);
            del.textContent = '\u00d7';
            del.addEventListener('click', () => {
                recentUploads = recentUploads.filter((item2) => item2.id !== entry.id);
                renderUploads();
                if (store) {
                    store.put('uploads', recentUploads.map((item2) => ({
                        id: item2.id, blob: item2.blob,
                        width: item2.width, height: item2.height
                    }))).catch(() => {});
                }
            });
            item.appendChild(pick);
            item.appendChild(del);
            grid.appendChild(item);
        });
    }

    function loadRecentUploads() {
        if (!store) return Promise.resolve();
        return store.get('uploads').then((saved) => {
            if (!Array.isArray(saved)) return null;
            return Promise.all(saved.slice(0, 24).map((entry) =>
                loadImageFromBlob(entry.blob).then((img) => ({
                    id: entry.id, blob: entry.blob, img,
                    width: entry.width || img.naturalWidth,
                    height: entry.height || img.naturalHeight
                })).catch(() => null))).then((entries) => {
                recentUploads = entries.filter(Boolean);
                renderUploads();
            });
        }).catch(() => {});
    }

    function openUploadsPanel() {
        if (editLocked()) return;
        const btn = root.querySelector('[data-pkcal-rail="uploads"]');
        const drawer = root.querySelector('[data-pkcal-drawer]');
        const view = root.querySelector('[data-pkcal-drawer-view="uploads"]');
        if (btn && (!drawer || drawer.hidden || (view && view.hidden))) btn.click();
        renderUploads();
    }

    function bindUploadsPanel() {
        const input = root.querySelector('[data-pkcal-uploads-input]');
        const drop = root.querySelector('[data-pkcal-uploads-drop]');
        const pick = root.querySelector('[data-pkcal-uploads-pick]');
        if (!input || !drop) return;
        if (pick) pick.addEventListener('click', () => input.click());
        drop.addEventListener('click', () => input.click());
        drop.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                input.click();
            }
        });
        input.addEventListener('change', () => {
            if (input.files.length) addImageFiles(input.files, null);
            input.value = '';
        });
        ['dragover', 'dragenter'].forEach((name) =>
            drop.addEventListener(name, (event) => {
                event.preventDefault();
                drop.classList.add('is-over');
            }));
        ['dragleave', 'drop'].forEach((name) =>
            drop.addEventListener(name, (event) => {
                event.preventDefault();
                drop.classList.remove('is-over');
            }));
        drop.addEventListener('drop', (event) => {
            if (event.dataTransfer.files.length) {
                addImageFiles(event.dataTransfer.files, null);
            }
        });
    }

    function bindEditor() {
        root.querySelectorAll('[data-pkcal-add-calendar]').forEach((btn) =>
            btn.addEventListener('click', () => {
                if (editLocked()) return;
                const id = uniqueElementId('calendar');
                const widgetW = Math.min(560, Math.max(240, design.w - 64));
                const widgetH = Math.min(520, Math.max(240, design.h - 64));
                state.elements.push({ id, type: 'calendar',
                    x: Math.round((design.w - widgetW) / 2),
                    y: Math.round((design.h - widgetH) / 2),
                    w: widgetW, h: widgetH, z: nextLayerZ(state.elements),
                    hidden: false, dirty: true, fit: 'cover',
                    settings: { layout: 'month', year: state.year,
                        startMonth: 1, months: 1 } });
                selectElement(id);
                render();
            }));
        root.querySelectorAll('[data-pkcal-blank-canvas]').forEach((btn) =>
            btn.addEventListener('click', () => {
                if (editLocked()) return;
                state.blank = true;
                state.showHeader = false;
                state.showList = false;
                state.holidayNotesMode = 'off';
                state.footerText = '';
                state.sizePreset = 'custom';
                state.designWidth = 1080;
                state.designHeight = 1080;
                state.elements = state.elements.filter((el) =>
                    ['background'].indexOf(el.id) !== -1
                    || ['text', 'image', 'shape', 'line'].indexOf(el.type) !== -1
                    || (el.type === 'calendar' && el.id !== 'calendar'));
                selectedIds = []; selectedId = null; enteredGroupKey = null;
                syncPanel();
                render();
            }));
        root.querySelectorAll('[data-pkcal-add-text]').forEach((addText) =>
            addText.addEventListener('click', () => {
            if (editLocked()) return;
            const id = uniqueElementId('text');
            const el = { id, type: 'text', x: design.w / 2 - 160, y: design.h / 2 - 30,
                w: 320, h: 60, z: nextLayerZ(state.elements), hidden: false, dirty: true,
                text: config.labels.elements.text, fontSize: 36, color: state.colors.text,
                bold: true, align: 'center', fit: 'cover' };
            state.elements.push(el);
            selectElement(id);
            render();
            openTextEdit(el);
            }));
        root.querySelectorAll('[data-pkcal-add-image]').forEach((addImage) =>
            addImage.addEventListener('click', openUploadsPanel));
        root.querySelectorAll('[data-pkcal-add-shape]').forEach((addShape) =>
            addShape.addEventListener('click', () => {
                if (editLocked()) return;
                const kind = addShape.getAttribute('data-pkcal-add-shape');
                const id = uniqueElementId(kind);
                const el = { id, type: kind === 'line' ? 'line' : 'shape',
                    shape: kind, x: design.w / 2 - 140, y: design.h / 2 - 90,
                    w: 280, h: kind === 'line' ? 120 : 180,
                    z: nextLayerZ(state.elements), hidden: false, dirty: true,
                    color: state.colors.accent, thickness: 6, fit: 'cover' };
                state.elements.push(el);
                selectElement(id);
                render();
            }));
        const viewport = root.querySelector('[data-pkcal-viewport]');
        if (viewport) {
            viewport.addEventListener('dragover', (event) => {
                if (!editorIsOpen() || editLocked()) return;
                if (event.dataTransfer
                    && [...event.dataTransfer.types].indexOf('Files') !== -1) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                }
            });
            viewport.addEventListener('drop', (event) => {
                if (!editorIsOpen() || editLocked()) return;
                if (!event.dataTransfer || !event.dataTransfer.files.length) {
                    return;
                }
                event.preventDefault();
                addImageFiles(event.dataTransfer.files, stagePoint(event));
            });
        }
        document.addEventListener('paste', (event) => {
            if (!editorIsOpen() || editLocked()) return;
            if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
                return;
            }
            const files = [...((event.clipboardData
                && event.clipboardData.files) || [])];
            if (files.length) {
                event.preventDefault();
                addImageFiles(files, null);
            }
        });
        root.querySelectorAll('[data-pkcal-popup-close]').forEach((el) => {
            el.addEventListener('click', () => closePopup(el.closest('.pkcal-popup')));
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                const popups = root.querySelectorAll(
                    '.pkcal-popup:not([hidden])');
                if (popups.length) {
                    popups.forEach((popup) => closePopup(popup));
                    event.pkcalHandled = true;
                } else if (!editorIsOpen()) {
                    return;
                } else if (enteredGroupKey) {
                    exitGroup(true);
                    event.pkcalHandled = true;
                } else if (selectedIds.length) {
                    clearSelection();
                    event.pkcalHandled = true;
                }
                return;
            }
            if (!editorIsOpen()) return;
            if (editLocked()) return;
            if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
            const el = elementById(selectedId);
            const modifier = event.ctrlKey || event.metaKey;
            if (modifier && event.key.toLowerCase() === 'a') {
                event.preventDefault();
                enteredGroupKey = null;
                setSelection(state.elements
                    .filter((item) => !item.hidden && !item.locked
                        && item.type !== 'background')
                    .map((item) => item.id));
                return;
            }
            if (modifier && event.key.toLowerCase() === 'v') {
                event.preventDefault();
                pasteElement();
                return;
            }
            if (!el) return;
            if (modifier && event.key.toLowerCase() === 'g') {
                event.preventDefault();
                if (event.shiftKey) ungroupSelection();
                else groupSelection();
                return;
            }
            if (!modifier && event.shiftKey
                && event.key.toLowerCase() === 'g') {
                event.preventDefault();
                ungroupSelection();
                return;
            }
            if (modifier && event.key.toLowerCase() === 'l') {
                event.preventDefault();
                const members = selectedElements()
                    .filter((item) => item.type !== 'background');
                const lock = members.some((item) => !item.locked);
                members.forEach((item) => {
                    item.locked = lock;
                    item.dirty = true;
                });
                render();
                return;
            }
            if (modifier
                && ['d', 'c'].indexOf(event.key.toLowerCase()) !== -1) {
                event.preventDefault();
                if (event.key.toLowerCase() === 'd') duplicateElement(el);
                else copyElement(el);
                return;
            }
            if (modifier
                && (event.code === 'BracketRight'
                    || event.code === 'BracketLeft')) {
                event.preventDefault();
                const action = event.code === 'BracketRight'
                    ? (event.shiftKey ? 'front' : 'forward')
                    : (event.shiftKey ? 'back' : 'backward');
                const members = selectedElements()
                    .filter((item) => !item.locked
                        && item.type !== 'background')
                    .sort((a, b) => action === 'forward' || action === 'front'
                        ? b.z - a.z : a.z - b.z);
                let changed = false;
                members.forEach((item) => {
                    changed = moveLayerOrder(state.elements, item.id, action)
                        || changed;
                });
                if (changed) render();
                return;
            }
            const step = event.shiftKey ? 10 : 1;
            if (event.key.indexOf('Arrow') === 0) {
                event.preventDefault();
                moveElements(selectedElements(),
                    event.key === 'ArrowLeft' ? -step
                        : event.key === 'ArrowRight' ? step : 0,
                    event.key === 'ArrowUp' ? -step
                        : event.key === 'ArrowDown' ? step : 0,
                    design);
                render();
            } else if (event.key === 'Delete' || event.key === 'Backspace') {
                event.preventDefault();
                deleteSelection();
            }
        });
        const uploadPopup = root.querySelector('[data-pkcal-upload]');
        if (uploadPopup) {
            const input = uploadPopup.querySelector('[data-pkcal-upload-input]');
            const dropzone = uploadPopup.querySelector('[data-pkcal-dropzone]');
            const use = uploadPopup.querySelector('[data-pkcal-upload-use]');
            function handleFiles(fileList) {
                const files = [...(fileList || [])]
                    .filter((file) => file.type.indexOf('image/') === 0);
                if (!files.length || !pendingUpload) return;
                const chosen = pendingUpload.create ? files : files.slice(0, 1);
                setStatus(config.labels.preparing);
                Promise.all(chosen.map(compressImageFile)).then((results) => {
                    pendingUpload.results = results;
                    pendingUpload.blob = results[0].blob;
                    pendingUpload.img = results[0].img;
                    const preview = uploadPopup.querySelector('[data-pkcal-upload-preview]');
                    preview.hidden = false;
                    preview.querySelector('[data-pkcal-upload-img]').src =
                        URL.createObjectURL(results[0].blob);
                    preview.querySelector('[data-pkcal-upload-sizes]').textContent =
                        (results.length > 1
                            ? config.labels.images_selected.replace(
                                '%d', String(results.length)) + ' - ' : '')
                        + formatBytes(results[0].originalSize) + ' -> '
                        + formatBytes(results[0].blob.size) + ' ('
                        + results[0].width + 'x' + results[0].height + ')';
                    use.disabled = false;
                    setStatus('');
                }).catch(() => setStatus(config.labels.export_failed));
            }
            uploadPopup.querySelector('[data-pkcal-upload-pick]')
                .addEventListener('click', (event) => {
                    event.stopPropagation();
                    input.click();
                });
            dropzone.addEventListener('click', () => input.click());
            dropzone.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    input.click();
                }
            });
            input.addEventListener('change', () => handleFiles(input.files));
            ['dragover', 'dragenter'].forEach((name) => dropzone.addEventListener(name, (event) => {
                event.preventDefault();
                dropzone.classList.add('is-over');
            }));
            ['dragleave', 'drop'].forEach((name) => dropzone.addEventListener(name, (event) => {
                event.preventDefault();
                dropzone.classList.remove('is-over');
            }));
            dropzone.addEventListener('drop', (event) => {
                handleFiles(event.dataTransfer.files);
            });
            use.addEventListener('click', () => {
                if (!pendingUpload || !pendingUpload.results.length) return;
                if (pendingUpload.create) {
                    addImageResults(pendingUpload.results, null);
                } else {
                    const result = pendingUpload.results[0];
                    images[pendingUpload.elementId] = {
                        img: result.img, blob: result.blob
                    };
                    if (pendingUpload.elementId === 'headerImage') {
                        state.headerImage = true;
                    }
                    if (pendingUpload.elementId === 'background') {
                        state.bgImage = true;
                    }
                }
                closePopup(uploadPopup);
                render();
            });
        }
        const confirmReset = root.querySelector('[data-pkcal-confirm-reset]');
        if (confirmReset) confirmReset.addEventListener('click', () => {
            closePopup(root.querySelector('[data-pkcal-confirm]'));
            resetDesign();
        });
    }

    function startPan(event, onTap) {
        const pointerId = event.pointerId;
        const startX = event.clientX;
        const startY = event.clientY;
        const origin = { ...view };
        function onMove(moveEvent) {
            if (moveEvent.pointerId !== pointerId) return;
            const viewport = root.querySelector('[data-pkcal-viewport]');
            viewTouched = true;
            view = clampView({ ...origin,
                x: origin.x + moveEvent.clientX - startX,
                y: origin.y + moveEvent.clientY - startY },
                viewport ? viewport.clientWidth : 0,
                viewport ? viewport.clientHeight : 0, design.w, design.h);
            applyView();
        }
        function onUp(upEvent) {
            if (upEvent.pointerId !== pointerId) return;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (onTap && upEvent.type === 'pointerup'
                && Math.hypot(upEvent.clientX - startX,
                    upEvent.clientY - startY) < 6) onTap();
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    }

    function snapshot() {
        return { state: JSON.parse(JSON.stringify(state)), images: { ...images },
            fonts: customFonts };
    }

    let lastStateJson = '';
    let lastSnapshot = null;
    function historyBaseline() {
        lastStateJson = JSON.stringify(state);
        lastSnapshot = snapshot();
    }

    function applySnapshot(snap) {
        const locked = editLocked();
        applyingHistory = true;
        state = JSON.parse(JSON.stringify(snap.state));
        state.editLocked = locked;
        Object.keys(images).forEach((key) => delete images[key]);
        Object.assign(images, snap.images || {});
        state.elements = pruneEmptyImages(state.elements, images);
        fixSubtitleGap(state.elements);
        customFonts = snap.fonts || customFonts;
        selectedIds = []; selectedId = null; enteredGroupKey = null;
        syncPanel();
        render();
        historyBaseline();
        applyingHistory = false;
        flushSave();
        if (state.country !== 'none') {
            fetchHolidays(state.country).then(() => {
                applyingHistory = true;
                render();
                historyBaseline();
                applyingHistory = false;
            });
        }
    }

    function syncUndoRedoButtons() {
        const locked = editLocked();
        const undoBtn = root.querySelector('[data-pkcal-undo]');
        const redoBtn = root.querySelector('[data-pkcal-redo]');
        if (undoBtn) undoBtn.disabled = locked || !undoStack.length;
        if (redoBtn) redoBtn.disabled = locked || !redoStack.length;
    }

    function pushUndo() {
        if (applyingHistory || !restored) return;
        const json = JSON.stringify(state);
        if (json === lastStateJson) return;
        if (lastSnapshot) {
            undoStack.push(lastSnapshot);
            if (undoStack.length > 50) undoStack.shift();
            redoStack = [];
        }
        lastStateJson = json;
        lastSnapshot = snapshot();
        syncUndoRedoButtons();
    }

    function undo() {
        if (editLocked() || !undoStack.length) return;
        redoStack.push(snapshot());
        applySnapshot(undoStack.pop());
        syncUndoRedoButtons();
    }

    function redo() {
        if (editLocked() || !redoStack.length) return;
        undoStack.push(snapshot());
        applySnapshot(redoStack.pop());
        syncUndoRedoButtons();
    }

    function saveSnapshot() {
        if (editLocked() || !store) return Promise.resolve();
        const off = document.createElement('canvas');
        draw(off, 240 / design.w);
        const blobs = {};
        Object.keys(images).forEach((id) => {
            if (images[id] && images[id].blob) blobs[id] = images[id].blob;
        });
        const entryState = JSON.parse(JSON.stringify(state));
        entryState.elements = pruneEmptyImages(entryState.elements, blobs);
        const entry = {
            id: Date.now(),
            ts: Date.now(),
            thumb: off.toDataURL('image/jpeg', 0.7),
            state: entryState,
            images: blobs,
            fonts: customFonts.map((entry) => ({
                id: entry.id, name: entry.name, blob: entry.blob
            }))
        };
        return store.get('history').then((list) => {
            const history = Array.isArray(list) ? list : [];
            history.unshift(entry);
            return store.put('history', history.slice(0, 20));
        });
    }

    function renderHistory() {
        const list = root.querySelector('[data-pkcal-history-list]');
        if (!list) return;
        if (!store) {
            list.innerHTML = '<p>' + config.labels.storage_unavailable + '</p>';
            return;
        }
        store.get('history').then((entries) => {
            const history = Array.isArray(entries) ? entries : [];
            if (!history.length) {
                list.innerHTML = '<p>' + config.labels.no_history + '</p>';
                return;
            }
            list.innerHTML = '';
            history.forEach((entry) => {
                const row = document.createElement('div');
                row.className = 'pkcal-history__item';
                const img = document.createElement('img');
                img.src = entry.thumb || '';
                img.alt = '';
                const meta = document.createElement('span');
                meta.textContent = new Date(entry.ts).toLocaleString();
                const restore = document.createElement('button');
                restore.type = 'button';
                restore.className = 'pkcal-btn';
                restore.textContent = config.labels.restore;
                restore.addEventListener('click', () => {
                    const loads = Object.keys(entry.images || {}).map((id) =>
                        loadImageFromBlob(entry.images[id]).then((loaded) => ({
                            id, img: loaded, blob: entry.images[id]
                        })).catch(() => null));
                    customFonts = (entry.fonts || []).map((font) => ({
                        id: font.id, name: font.name, blob: font.blob, loaded: false
                    }));
                    Promise.all(loads)
                        .then((loadedImages) => Promise.all(
                            customFonts.map(registerCustomFont))
                            .then(() => ensureDesignFonts())
                            .then(() => loadedImages))
                        .then((loadedImages) => {
                        const snapImages = {};
                        loadedImages.filter(Boolean).forEach((item) => {
                            snapImages[item.id] = { img: item.img, blob: item.blob };
                        });
                        closePopup(root.querySelector('[data-pkcal-history]'));
                        applySnapshot({ state: entry.state, images: snapImages,
                            fonts: customFonts });
                        });
                });
                const del = document.createElement('button');
                del.type = 'button';
                del.className = 'pkcal-btn';
                del.textContent = config.labels.delete;
                del.addEventListener('click', () => {
                    store.put('history', history.filter((item) => item.id !== entry.id))
                        .then(renderHistory);
                });
                row.append(img, meta, restore, del);
                list.appendChild(row);
            });
        }).catch(() => {
            list.innerHTML = '<p>' + config.labels.storage_unavailable + '</p>';
        });
    }

    function showPreloader() {
        const preloader = root.querySelector('[data-pkcal-preloader]');
        if (!preloader) return;
        preloader.hidden = false;
        preloader.classList.remove('is-done');
    }

    function hidePreloader() {
        const preloader = root.querySelector('[data-pkcal-preloader]');
        if (!preloader || preloader.hidden) return;
        preloader.classList.add('is-done');
        setTimeout(() => { preloader.hidden = true; }, 350);
    }

    /*
     * Landing renders from the embedded payload only. Saved design,
     * custom fonts, country detection and holiday fetches wait until
     * the visitor actually opens the editor.
     */
    function loadEditor() {
        if (editorReady) return editorReady;
        const fontsReady = document.fonts && document.fonts.ready
            ? document.fonts.ready : Promise.resolve();
        const restore = landingDirty
            ? Promise.resolve().then(() => { restored = true; })
            : restoreDesign();
        editorDataReady = restore.then(detectCountry)
            .then(() => fontsReady).then(loadRecentUploads);
        /* Country detection, fonts and recent uploads finish in
         * the background; only the saved design blocks opening,
         * and even that gives up after a short wait instead of
         * holding the preloader for seconds. */
        editorReady = Promise.race([
            restore,
            new Promise((resolve) => setTimeout(resolve, 1500))
        ]).then(() => {
            landingDirty = false;
            if (!editorIsOpen() && landingMemory) {
                editorMemory = captureMemory();
                applyMemory(landingMemory);
            }
            render();
            drawGallery();
        });
        return editorReady;
    }

    function bindStage() {
        const app = root.querySelector('[data-pkcal-app]');
        const viewport = root.querySelector('[data-pkcal-viewport]');
        const panel = root.querySelector('[data-pkcal-panel]');
        const drawer = root.querySelector('[data-pkcal-drawer]');
        if (panel) guardScrollSurface(panel);
        if (drawer) guardScrollSurface(drawer);
        function railActive(key) {
            root.querySelectorAll('[data-pkcal-rail]').forEach((btn) => {
                btn.classList.toggle('is-active',
                    btn.getAttribute('data-pkcal-rail') === key);
            });
        }
        function setPanel(open) {
            if (!panel) return;
            if (panel.hidden !== !open) {
                panel.hidden = !open;
                lockScroll(open);
            }
            root.querySelectorAll('[data-pkcal-gear]').forEach((gear) =>
                gear.classList.toggle('is-active', open));
            if (!open && (!drawer || drawer.hidden)) railActive('');
            /* Floating panel: canvas position and zoom stay put. */
            requestAnimationFrame(placeSelectionLabels);
        }
        function openPanelGroup(group) {
            setDrawer('');
            setPanel(true);
            if (panel && group) {
                const details = panel.querySelector(
                    '[data-pkcal-group="' + group + '"]');
                if (details) {
                    details.open = true;
                    details.scrollIntoView({ block: 'start' });
                }
            }
            railActive(group === 'background' ? 'background' : 'settings');
        }
        function setDrawer(view) {
            if (!drawer) return;
            const wasHidden = drawer.hidden;
            drawer.hidden = !view;
            if (view) {
                drawer.querySelectorAll('[data-pkcal-drawer-view]')
                    .forEach((section) => {
                        section.hidden = section.getAttribute(
                            'data-pkcal-drawer-view') !== view;
                    });
                const title = drawer.querySelector('[data-pkcal-drawer-title]');
                const railBtn = root.querySelector(
                    '[data-pkcal-rail="' + view + '"]');
                if (title && railBtn) title.textContent = railBtn.textContent.trim();
                railActive(view);
            } else if (!panel || panel.hidden) {
                railActive('');
            }
            if (wasHidden !== drawer.hidden) lockScroll(!drawer.hidden);
            /* Floating drawer: canvas position and zoom stay put. */
            requestAnimationFrame(placeSelectionLabels);
        }
        root.querySelectorAll('[data-pkcal-rail]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-pkcal-rail');
                if (key === 'templates') return;
                if (key === 'settings') {
                    setDrawer('');
                    setPanel(panel ? panel.hidden : false);
                    if (panel && !panel.hidden) railActive('settings');
                    return;
                }
                if (key === 'background') {
                    openPanelGroup('background');
                    return;
                }
                setPanel(false);
                const current = drawer && !drawer.hidden
                    && drawer.querySelector(
                        '[data-pkcal-drawer-view="' + key + '"]:not([hidden])');
                setDrawer(current ? '' : key);
            });
        });
        const lockBtn = root.querySelector('[data-pkcal-lock-edit]');
        if (lockBtn) {
            lockBtn.addEventListener('click', () => {
                setEditLocked(!editLocked());
            });
        }
        window.addEventListener('storage', (event) => {
            if (event.key !== 'pkcal-edit-locked') return;
            const locked = event.newValue === '1';
            if (locked !== editLocked()) {
                state.editLocked = locked;
                render();
            }
        });
        const drawerClose = root.querySelector('[data-pkcal-drawer-close]');
        if (drawerClose) drawerClose.addEventListener('click', () => setDrawer(''));
        const railFont = root.querySelector('[data-pkcal-rail-font]');
        if (railFont) railFont.addEventListener('click', () => openFontPicker(null));
        const railTypo = root.querySelector('[data-pkcal-rail-typography]');
        if (railTypo) railTypo.addEventListener('click', () => openPanelGroup('names'));
        if (panel) {
            const close = panel.querySelector('[data-pkcal-gear-close]');
            if (close) close.addEventListener('click', () => setPanel(false));
        }
        const collapse = root.querySelector('[data-pkcal-topbar-collapse]');
        const expand = root.querySelector('[data-pkcal-topbar-expand]');
        function setTopbarCollapsed(collapsed) {
            if (app) app.classList.toggle('is-topbar-collapsed', collapsed);
            if (expand) expand.hidden = !collapsed;
            requestAnimationFrame(fitStage);
            try {
                localStorage.setItem('pkcal-topbar', collapsed ? 'collapsed' : 'open');
            } catch (error) { /* storage may be unavailable */ }
        }
        if (collapse) collapse.addEventListener('click', () => setTopbarCollapsed(true));
        if (expand) expand.addEventListener('click', () => setTopbarCollapsed(false));
        try {
            if (localStorage.getItem('pkcal-topbar') === 'collapsed') setTopbarCollapsed(true);
        } catch (error) { /* storage may be unavailable */ }

        const pagesToggle = root.querySelector('[data-pkcal-pages-toggle]');
        function setPagesHidden(hidden) {
            if (app) app.classList.toggle('is-pages-hidden', hidden);
            if (pagesToggle) {
                const label = hidden ? pagesToggle.dataset.showLabel
                    : pagesToggle.dataset.hideLabel;
                pagesToggle.setAttribute('aria-expanded', hidden ? 'false' : 'true');
                pagesToggle.setAttribute('aria-label', label || '');
                pagesToggle.title = label || '';
            }
            try {
                localStorage.setItem('pkcal-pages', hidden ? 'hidden' : 'open');
            } catch (error) { /* storage may be unavailable */ }
        }
        if (pagesToggle) {
            pagesToggle.addEventListener('click', () => setPagesHidden(
                !(app && app.classList.contains('is-pages-hidden'))));
        }
        try {
            if (localStorage.getItem('pkcal-pages') === 'hidden') setPagesHidden(true);
        } catch (error) { /* storage may be unavailable */ }

        root.querySelectorAll('[data-pkcal-upload-open]').forEach((uploadOpen) =>
            uploadOpen.addEventListener('click', openUploadsPanel));
        const undoBtn = root.querySelector('[data-pkcal-undo]');
        const redoBtn = root.querySelector('[data-pkcal-redo]');
        if (undoBtn) undoBtn.addEventListener('click', undo);
        if (redoBtn) redoBtn.addEventListener('click', redo);
        syncUndoRedoButtons();
        document.addEventListener('keydown', (event) => {
            if ((event.ctrlKey || event.metaKey)
                && ['0', '1', '+', '=', '-', '_'].indexOf(event.key) !== -1) {
                event.preventDefault();
                if (event.key === '0') fitStage();
                else if (event.key === '1') zoomBy(1 / view.scale);
                else if (event.key === '+' || event.key === '=') zoomBy(1.2);
                else zoomBy(1 / 1.2);
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                if (event.shiftKey) redo();
                else undo();
            }
            if (event.key === 'Escape' && app && app.classList.contains('is-preview')) {
                setPreview(false);
            }
            if (app && app.classList.contains('is-preview')
                && ['ArrowLeft', 'ArrowRight', 'Home', 'End']
                    .indexOf(event.key) !== -1
                && !/INPUT|TEXTAREA|SELECT/.test(
                    document.activeElement.tagName)) {
                event.preventDefault();
                const total = (state.pages || []).length;
                if (event.key === 'ArrowLeft') {
                    switchPage(Math.max(0, state.activePage - 1));
                } else if (event.key === 'ArrowRight') {
                    switchPage(Math.min(total - 1, state.activePage + 1));
                } else if (event.key === 'Home') {
                    switchPage(0);
                } else {
                    switchPage(total - 1);
                }
            }
        });

        function zoomBy(factor) {
            if (!viewport) return;
            viewTouched = true;
            view = clampView(zoomAt(view, viewport.clientWidth / 2,
                viewport.clientHeight / 2, factor),
                viewport.clientWidth, viewport.clientHeight, design.w, design.h);
            applyView();
        }
        const zoomIn = root.querySelector('[data-pkcal-zoom-in]');
        const zoomOut = root.querySelector('[data-pkcal-zoom-out]');
        const zoomFit = root.querySelector('[data-pkcal-zoom-fit]');
        if (zoomIn) zoomIn.addEventListener('click', () => zoomBy(1.2));
        if (zoomOut) zoomOut.addEventListener('click', () => zoomBy(1 / 1.2));
        if (zoomFit) zoomFit.addEventListener('click', fitStage);
        const zoomFitBtn = root.querySelector('[data-pkcal-zoom-fit-btn]');
        if (zoomFitBtn) zoomFitBtn.addEventListener('click', fitStage);
        const zoomSlider = root.querySelector('[data-pkcal-zoom-slider]');
        if (zoomSlider) zoomSlider.addEventListener('input', () => {
            const target = Number(zoomSlider.value) / 100;
            if (target > 0) zoomBy(target / view.scale);
        });
        const zoomBar = root.querySelector('.pkcal-zoombar');
        if (zoomBar) {
            zoomBar.addEventListener('pointerdown', () => {
                zoomBarHeld = true;
                showZoomBar();
            });
            window.addEventListener('pointerup', () => {
                if (!zoomBarHeld) return;
                zoomBarHeld = false;
                scheduleZoomBarHide();
            });
            zoomBar.addEventListener('focusin', showZoomBar);
            zoomBar.addEventListener('focusout', scheduleZoomBarHide);
        }
        /* Hover reveal by coordinates: the hidden bar takes no
         * pointer events, so it cannot hear its own hover. */
        if (app) app.addEventListener('pointermove', (event) => {
            if (event.pointerType !== 'mouse' || !zoomBar
                || !editorIsOpen()) return;
            const rect = zoomBar.getBoundingClientRect();
            const near = event.clientX >= rect.left - 24
                && event.clientX <= rect.right + 24
                && event.clientY >= rect.top - 24
                && event.clientY <= rect.bottom + 24;
            if (near && !zoomBarHover) {
                zoomBarHover = true;
                showZoomBar();
            } else if (!near && zoomBarHover) {
                zoomBarHover = false;
                scheduleZoomBarHide();
            }
        });

        let previewReturnFocus = null;
        let previewNative = false;
        let previewPushedHistory = false;
        let previewClosing = false;
        function teardownPreview() {
            const main = root.querySelector('.pkcal-main');
            app.classList.remove('is-preview');
            if (main) main.classList.remove('is-fullscreen-preview');
            const exit = root.querySelector('[data-pkcal-preview-exit]');
            if (exit) exit.hidden = true;
            selectedIds = []; selectedId = null; enteredGroupKey = null;
            renderOverlay();
            renderPreviewPager();
            lockScroll(false);
            if (previewReturnFocus && previewReturnFocus.focus) {
                previewReturnFocus.focus({ preventScroll: true });
            }
            previewReturnFocus = null;
            requestAnimationFrame(fitStage);
        }
        function exitNativeFullscreen() {
            if (!document.fullscreenElement || !document.exitFullscreen) {
                return false;
            }
            const request = document.exitFullscreen();
            if (request && request.catch) request.catch(() => {});
            return true;
        }
        /*
         * Back minimizes the preview. Opening from a click pushes
         * one history entry, so Back (popstate) or leaving native
         * fullscreen (Android Back / Esc) closes the preview and
         * consumes that entry instead of stacking a new one that
         * Forward would reopen. A preview opened from the URL
         * itself owns no entry: closing replaces the hash.
         */
        function closePreview(viaHistory) {
            if (!app.classList.contains('is-preview') || previewClosing) {
                return;
            }
            previewClosing = true;
            const pushed = previewPushedHistory;
            previewPushedHistory = false;
            if (viaHistory) {
                previewNative = false;
                teardownPreview();
                exitNativeFullscreen();
            } else if (document.fullscreenElement) {
                /* fullscreenchange finishes the close below. */
                previewPushedHistory = pushed;
                if (!exitNativeFullscreen()) {
                    previewPushedHistory = false;
                    teardownPreview();
                    if (pushed) window.history.back();
                    else setUrlState({ popup: null }, false);
                }
            } else {
                teardownPreview();
                if (pushed) window.history.back();
                else setUrlState({ popup: null }, false);
            }
            previewClosing = false;
        }
        function setPreview(on, native, viaHistory) {
            if (!app) return;
            const was = app.classList.contains('is-preview');
            if (!on) {
                if (was) closePreview(viaHistory);
                return;
            }
            if (on === was) return;
            const main = root.querySelector('.pkcal-main');
            app.classList.add('is-preview');
            if (main) main.classList.add('is-fullscreen-preview');
            const exit = root.querySelector('[data-pkcal-preview-exit]');
            if (exit) exit.hidden = false;
            selectedIds = []; selectedId = null; enteredGroupKey = null;
            renderOverlay();
            renderPreviewPager();
            lockScroll(true);
            previewReturnFocus = document.activeElement;
            previewPushedHistory = !viaHistory
                && urlState.popup !== 'preview';
            if (native !== false && main && main.requestFullscreen
                && !document.fullscreenElement) {
                const request = main.requestFullscreen();
                if (request && request.catch) request.catch(() => {});
            }
            if (exit) exit.focus({ preventScroll: true });
            requestAnimationFrame(fitStage);
            if (!app.classList.contains('is-editor-open')) {
                flushLandingShareSync();
            }
            setUrlState({ popup: 'preview' });
        }
        previewApi = { set: setPreview };
        const preview = root.querySelector('[data-pkcal-preview]');
        const previewExit = root.querySelector('[data-pkcal-preview-exit]');
        if (preview) preview.addEventListener('click', () => setPreview(true));
        if (previewExit) previewExit.addEventListener('click', () => setPreview(false));
        const fullscreenCenter = root.querySelector(
            '[data-pkcal-fullscreen-center]');
        if (fullscreenCenter) {
            fullscreenCenter.addEventListener('click',
                () => setPreview(true, true));
        }
        const fullPageBtn = root.querySelector('[data-pkcal-fullpage]');
        if (fullPageBtn) {
            fullPageBtn.addEventListener('click',
                () => setPreview(true, false));
        }
        document.addEventListener('fullscreenchange', () => {
            const main = root.querySelector('.pkcal-main');
            if (document.fullscreenElement) {
                previewNative = document.fullscreenElement === main;
            } else if (previewNative
                && app.classList.contains('is-preview')) {
                /* Android Back / Esc left native fullscreen:
                 * minimize the preview and consume its entry. */
                previewNative = false;
                const pushed = previewPushedHistory;
                previewPushedHistory = false;
                teardownPreview();
                if (pushed) window.history.back();
                else setUrlState({ popup: null }, false);
            } else {
                previewNative = false;
            }
            requestAnimationFrame(fitStage);
        });

        root.querySelectorAll('[data-pkcal-history-open]').forEach((historyOpen) =>
            historyOpen.addEventListener('click', () => {
                if (editLocked()) return;
                openPopup('[data-pkcal-history]');
                renderHistory();
            }));
        const historySave = root.querySelector('[data-pkcal-history-save]');
        if (historySave) historySave.addEventListener('click', () => {
            if (editLocked()) return;
            saveSnapshot().then(renderHistory);
        });

        document.addEventListener('keydown', (event) => {
            if (event.code !== 'Space' || event.repeat) return;
            if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement.tagName)
                || document.activeElement.isContentEditable) return;
            spaceHeld = true;
            event.preventDefault();
        });
        document.addEventListener('keyup', (event) => {
            if (event.code === 'Space') spaceHeld = false;
        });
        window.addEventListener('blur', () => { spaceHeld = false; });

        if (viewport) {
            viewport.addEventListener('pointerdown', (event) => {
                if (!editorIsOpen() && !previewIsOpen()) return;
                /*
                 * Pan starts here only on empty stage, or with
                 * Space / middle button anywhere on the stage.
                 * Element presses stopPropagation in startDrag, and
                 * panels and bars inside the viewport keep their
                 * own controls. Full page preview pans by dragging
                 * anywhere on the sheet.
                 */
                const chrome = event.target.closest
                    && event.target.closest('[data-pkcal-panel],'
                        + '[data-pkcal-export-panel],[data-pkcal-drawer],'
                        + '[data-pkcal-toolbar],.pkcal-rail,.pkcal-topbar,'
                        + '.pkcal-zoombar,.pkcal-popup,'
                        + '[data-pkcal-preview-exit]');
                if (chrome) return;
                /* Preview pan/pinch/double-tap is one gesture
                 * handler below; a separate pan here would fight
                 * the second finger of a pinch. */
                if (previewIsOpen()) return;
                const emptyStage = event.target === viewport
                    || event.target.hasAttribute('data-pkcal-transform')
                    || event.target.hasAttribute('data-pkcal-canvas-box')
                    || event.target.hasAttribute('data-pkcal-overlay');
                if (!emptyStage) return;
                event.preventDefault();
                if (spaceHeld || event.button === 1 || editLocked()) {
                    startPan(event);
                }
                else if (event.button === 0
                    && event.pointerType !== 'mouse') {
                    startPan(event, () => clearSelection());
                } else if (event.button === 0) {
                    startMarquee(event, event.shiftKey, null);
                }
            });
            viewport.addEventListener('wheel', (event) => {
                if (!editorIsOpen() && !previewIsOpen()) return;
                event.preventDefault();
                const rect = viewport.getBoundingClientRect();
                viewTouched = true;
                if (previewIsOpen()) {
                    view = zoomAt(view, event.clientX - rect.left,
                        event.clientY - rect.top,
                        Math.exp(-event.deltaY * 0.0015));
                } else if (event.ctrlKey || event.metaKey) {
                    view = zoomAt(view, event.clientX - rect.left,
                        event.clientY - rect.top, event.deltaY < 0 ? 1.1 : 1 / 1.1);
                } else {
                    view = { ...view, x: view.x - event.deltaX, y: view.y - event.deltaY };
                }
                view = clampView(view, viewport.clientWidth,
                    viewport.clientHeight, design.w, design.h);
                applyView();
            }, { passive: false });
            /*
             * Preview touch: one finger pans, two fingers pinch
             * zoom around their midpoint and pan with it, double
             * tap toggles fit / 100%. Mouse drag pans the same
             * way. touch-action: none on the preview surface
             * (CSS) keeps the browser from taking the gesture
             * over as page zoom, which used to cancel these
             * pointer events on mobile.
             */
            const pointers = new Map();
            let pinch = null;
            let lastTap = null;
            let doubleTapAt = 0;
            function previewChrome(event) {
                return event.target.closest
                    && event.target.closest('.pkcal-zoombar,'
                        + '[data-pkcal-preview-exit],.pkcal-preview-pager');
            }
            function togglePreviewZoom(clientX, clientY) {
                const rect = viewport.getBoundingClientRect();
                if (view.scale > 0.95) {
                    fitStage();
                    return;
                }
                viewTouched = true;
                view = clampView(zoomAt(view, clientX - rect.left,
                    clientY - rect.top, 1 / view.scale),
                    viewport.clientWidth, viewport.clientHeight,
                    design.w, design.h);
                applyView();
            }
            viewport.addEventListener('pointerdown', (event) => {
                if (!previewIsOpen() || previewChrome(event)) return;
                if (event.pointerType === 'mouse'
                    && event.button !== 0 && event.button !== 1) return;
                event.preventDefault();
                try {
                    viewport.setPointerCapture(event.pointerId);
                } catch (err) { /* capture is best effort */ }
                pointers.set(event.pointerId, {
                    x: event.clientX, y: event.clientY,
                    startX: event.clientX, startY: event.clientY,
                    time: event.timeStamp, type: event.pointerType
                });
                if (pointers.size === 2) {
                    const [a, b] = [...pointers.values()];
                    pinch = {
                        distance: Math.hypot(a.x - b.x, a.y - b.y),
                        midX: (a.x + b.x) / 2,
                        midY: (a.y + b.y) / 2
                    };
                    lastTap = null;
                }
            });
            viewport.addEventListener('pointermove', (event) => {
                if (!previewIsOpen() || !pointers.has(event.pointerId)) {
                    return;
                }
                event.preventDefault();
                const prev = pointers.get(event.pointerId);
                pointers.set(event.pointerId, { ...prev,
                    x: event.clientX, y: event.clientY });
                viewTouched = true;
                if (pointers.size === 2 && pinch) {
                    const [a, b] = [...pointers.values()];
                    const distance = Math.hypot(a.x - b.x, a.y - b.y);
                    const midX = (a.x + b.x) / 2;
                    const midY = (a.y + b.y) / 2;
                    const rect = viewport.getBoundingClientRect();
                    if (pinch.distance > 0 && distance > 0) {
                        view = zoomAt(view, midX - rect.left,
                            midY - rect.top, distance / pinch.distance);
                    }
                    view = clampView({ ...view,
                        x: view.x + midX - pinch.midX,
                        y: view.y + midY - pinch.midY },
                        viewport.clientWidth, viewport.clientHeight,
                        design.w, design.h);
                    pinch = { distance, midX, midY };
                } else if (pointers.size === 1) {
                    view = clampView({ ...view,
                        x: view.x + event.clientX - prev.x,
                        y: view.y + event.clientY - prev.y },
                        viewport.clientWidth, viewport.clientHeight,
                        design.w, design.h);
                } else {
                    return;
                }
                applyView();
            });
            ['pointerup', 'pointercancel'].forEach((name) =>
                viewport.addEventListener(name, (event) => {
                    const start = pointers.get(event.pointerId);
                    pointers.delete(event.pointerId);
                    if (pointers.size < 2) pinch = null;
                    if (name !== 'pointerup' || !start
                        || start.type === 'mouse' || pointers.size) {
                        return;
                    }
                    const quick = event.timeStamp - start.time < 300;
                    const still = Math.hypot(
                        event.clientX - start.startX,
                        event.clientY - start.startY) < 12;
                    if (!quick || !still) {
                        lastTap = null;
                        return;
                    }
                    if (lastTap
                        && event.timeStamp - lastTap.time < 350
                        && Math.hypot(event.clientX - lastTap.x,
                            event.clientY - lastTap.y) < 48) {
                        lastTap = null;
                        doubleTapAt = event.timeStamp;
                        togglePreviewZoom(event.clientX, event.clientY);
                    } else {
                        lastTap = { x: event.clientX, y: event.clientY,
                            time: event.timeStamp };
                    }
                }));
            viewport.addEventListener('dblclick', (event) => {
                if (!previewIsOpen()) return;
                /* Touch double-tap already toggled above. */
                if (event.timeStamp - doubleTapAt < 600) return;
                togglePreviewZoom(event.clientX, event.clientY);
            });
        }
        if (viewport) {
            const touchPointers = new Map();
            let editorPinch = null;
            const editorChrome = (event) => event.target.closest
                && event.target.closest('[data-pkcal-panel],'
                    + '[data-pkcal-export-panel],[data-pkcal-drawer],'
                    + '[data-pkcal-toolbar],.pkcal-rail,.pkcal-topbar,'
                    + '.pkcal-zoombar,.pkcal-pages,.pkcal-popup,'
                    + '[data-pkcal-preview-exit]');
            viewport.addEventListener('pointerdown', (event) => {
                if (!editorIsOpen() || previewIsOpen()
                    || event.pointerType === 'mouse'
                    || editorChrome(event)) return;
                touchPointers.set(event.pointerId,
                    { x: event.clientX, y: event.clientY });
                if (touchPointers.size === 1) {
                    /* Capture runs before the element press, so
                     * this is the selection before the first
                     * finger selects what it landed on. */
                    pinchSelection = { ids: [...selectedIds],
                        primary: selectedId, entered: enteredGroupKey };
                    return;
                }
                if (touchPointers.size !== 2) return;
                event.preventDefault();
                event.stopPropagation();
                const [first, second] = [...touchPointers.entries()];
                window.dispatchEvent(new PointerEvent('pointercancel',
                    { pointerId: first[0] }));
                if (pinchSelection) {
                    enteredGroupKey = pinchSelection.entered;
                    setSelection(pinchSelection.ids,
                        pinchSelection.primary);
                }
                pinchEndedAt = Date.now();
                editorPinch = {
                    distance: Math.hypot(first[1].x - second[1].x,
                        first[1].y - second[1].y),
                    midX: (first[1].x + second[1].x) / 2,
                    midY: (first[1].y + second[1].y) / 2
                };
            }, true);
            viewport.addEventListener('pointermove', (event) => {
                if (!touchPointers.has(event.pointerId)) return;
                touchPointers.set(event.pointerId,
                    { x: event.clientX, y: event.clientY });
                if (touchPointers.size !== 2) return;
                if (!editorPinch) {
                    const [seedA, seedB] = [...touchPointers.values()];
                    editorPinch = {
                        distance: Math.hypot(seedA.x - seedB.x,
                            seedA.y - seedB.y),
                        midX: (seedA.x + seedB.x) / 2,
                        midY: (seedA.y + seedB.y) / 2
                    };
                    return;
                }
                pinchEndedAt = Date.now();
                event.preventDefault();
                event.stopPropagation();
                const [a, b] = [...touchPointers.values()];
                const distance = Math.hypot(a.x - b.x, a.y - b.y);
                const midX = (a.x + b.x) / 2;
                const midY = (a.y + b.y) / 2;
                const rect = viewport.getBoundingClientRect();
                viewTouched = true;
                if (editorPinch.distance > 0 && distance > 0) {
                    view = zoomAt(view, midX - rect.left,
                        midY - rect.top, distance / editorPinch.distance);
                }
                view = clampView({ ...view,
                    x: view.x + midX - editorPinch.midX,
                    y: view.y + midY - editorPinch.midY },
                    viewport.clientWidth, viewport.clientHeight,
                    design.w, design.h);
                editorPinch = { distance, midX, midY };
                applyView();
            }, true);
            /* Window, not viewport: a finger lifted over the rail
             * or topbar never reaches the viewport, and its stale
             * entry would turn the next one-finger pan into a
             * pinch against a point that is no longer touching.
             * Synthetic cancels only stop the first finger's drag
             * when a pinch or long-press starts; that finger is
             * still touching, so it must stay in the map or the
             * pinch loses a point and zoom never moves. */
            ['pointerup', 'pointercancel'].forEach((name) =>
                window.addEventListener(name, (event) => {
                    if (!event.isTrusted) return;
                    if (editorPinch) pinchEndedAt = Date.now();
                    touchPointers.delete(event.pointerId);
                    if (touchPointers.size !== 2) editorPinch = null;
                    if (!touchPointers.size) pinchSelection = null;
                }, true));
        }
        let fitTimer = null;
        window.addEventListener('resize', () => {
            if (!viewFitted) return;
            clearTimeout(fitTimer);
            fitTimer = setTimeout(() => {
                if (!viewTouched) fitStage();
                renderOverlay();
            }, 120);
        });
    }

    let statusTimer = null;
    function setStatus(text) {
        if (!status) return;
        clearTimeout(statusTimer);
        const label = status.querySelector('[data-pkcal-status-text]');
        if (label) label.textContent = text || '';
        status.hidden = !text;
        /* Notices show once and leave on their own; a locked
         * editor must not keep the view-only note on the canvas. */
        if (text && text !== config.labels.preparing) {
            statusTimer = setTimeout(() => setStatus(''), 3500);
        }
    }
    if (status) {
        const statusClose = status.querySelector(
            '[data-pkcal-status-close]');
        if (statusClose) {
            statusClose.addEventListener('click', () => setStatus(''));
        }
    }

    function exportCanvas(target, scale, captureText) {
        const off = document.createElement('canvas');
        draw(off, scale || 2, { target: target || 'png',
            captureText: captureText || null });
        return off;
    }

    /*
     * The PDF page is the exact canvas raster, so it matches the
     * design pixel for pixel; an invisible text layer on top of
     * it (rendering mode 3) makes the same words selectable and
     * searchable without changing anything visible.
     */
    function addPdfTextLayer(doc, ops, originX, originY, mmPerPx) {
        (ops || []).forEach((op) => {
            const text = pdfSafeText(op.text);
            if (!text.trim() || !(op.size > 0)) return;
            const sizePt = op.size * mmPerPx * 72 / 25.4;
            if (sizePt < 1) return;
            doc.setFont('helvetica', op.bold ? 'bold' : 'normal');
            doc.setFontSize(sizePt);
            const natural = doc.getTextWidth(text);
            const target = op.width * mmPerPx;
            const fontMm = sizePt * 25.4 / 72;
            let charSpace = text.length > 1
                ? (target - natural) / (text.length - 1) : 0;
            charSpace = Math.max(-fontMm * 0.35,
                Math.min(fontMm * 1.5, charSpace));
            doc.text(text, originX + op.x * mmPerPx,
                originY + op.y * mmPerPx, {
                    renderingMode: 'invisible',
                    align: op.align,
                    angle: op.angle || 0,
                    charSpace
                });
        });
    }

    function fileName(ext) {
        return 'calendar-' + state.year + '-'
            + String(state.startMonth).padStart(2, '0') + '.' + ext;
    }

    /* The anchor must live in the document when clicked: a
     * detached anchor downloads once on Chrome Android and
     * silently does nothing on the next click. The blob URL
     * also outlives the click by a minute, because the phone
     * download manager may only start reading it after the
     * download dialog is confirmed. */
    function saveBlob(blob, name) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.style.display = 'none';
        wrapper.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    /*
     * Right-click menu, Canva style: actions depend on the element
     * under the cursor. Native menu is suppressed on the stage only.
     */
    function bindContextMenu() {
        const app = root.querySelector('[data-pkcal-app]');
        const viewport = root.querySelector('[data-pkcal-viewport]');
        if (!app || !viewport) return;
        const L = config.labels;
        const menu = document.createElement('div');
        menu.className = 'pkcal-context';
        menu.setAttribute('role', 'menu');
        menu.hidden = true;
        wrapper.appendChild(menu);

        function close() {
            menu.hidden = true;
            menu.innerHTML = '';
        }

        const ICONS = {
            copy: '<rect x="9" y="9" width="12" height="12"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
            paste: '<rect x="8" y="2" width="8" height="4"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
            duplicate: '<rect x="9" y="9" width="12" height="12"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
            delete: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
            edit: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
            font: '<path d="M5 20 12 4l7 16M7.6 14h8.8"/>',
            color: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="16" cy="10" r="1.3"/>',
            layer: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
            upload: '<path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
            image: '<rect x="3" y="5" width="18" height="14"/><circle cx="8.5" cy="10" r="1.6"/><path d="m5 19 5-5 3 3 3-3 3 3"/>',
            text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
            template: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>',
            fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
            hide: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><path d="m4 4 16 16"/>',
            settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
            group: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M11 7h6a4 4 0 0 1 4 4v2M13 17H7a4 4 0 0 1-4-4v-2"/>',
            lock: '<rect x="5" y="11" width="14" height="9"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
            align: '<path d="M4 4v16M8 8h9M8 16h6"/>'
        };
        function item(label, action, danger, icon, shortcut) {
            if (!icon) {
                if (label === L.edit_text) icon = 'edit';
                else if (label === L.font || label === L.typography) icon = 'font';
                else if (label === L.color || label === L.change_color) icon = 'color';
                else if (label === L.duplicate) icon = 'duplicate';
                else if (label === L.delete || label === L.hide) icon = 'delete';
                else if (label === L.upload_replace) icon = 'upload';
                else if (label === L.add_text) icon = 'text';
                else if (label === L.add_image) icon = 'image';
                else if (label === L.templates) icon = 'template';
                else if (label === L.reset_view) icon = 'fit';
                else icon = 'settings';
            }
            if (!shortcut) {
                if (label === L.duplicate) shortcut = 'Ctrl+D';
                else if (label === L.delete) shortcut = 'Delete';
                else if (label === L.reset_view) shortcut = 'Ctrl+0';
            }
            return { label, action, danger: !!danger,
                icon, shortcut: shortcut || '' };
        }
        function sep() {
            return { separator: true };
        }

        function duplicate(el) {
            duplicateElement(el);
        }

        function remove(el) {
            if (selectedIds.indexOf(el.id) === -1) selectElement(el.id);
            deleteSelection();
        }

        function toggleLock() {
            const members = selectedElements()
                .filter((item) => item.type !== 'background');
            const lock = members.some((item) => !item.locked);
            members.forEach((item) => {
                item.locked = lock;
                item.dirty = true;
            });
            render();
        }

        function openPanel() {
            const panel = root.querySelector('[data-pkcal-panel]');
            const gear = root.querySelector('[data-pkcal-gear]');
            if (panel && panel.hidden && gear) gear.click();
        }

        function toolbarSwatch() {
            const swatch = toolbar
                ? toolbar.querySelector('.pkcal-swatch') : null;
            if (swatch) swatch.click();
        }

        function itemsFor(el) {
            if (!el) {
                return [
                    ...(elementClipboard ? [
                        item(L.paste, () => pasteElement(), false, 'paste', 'Ctrl+V'),
                        sep()
                    ] : []),
                    item(L.add_text, () => {
                        const btn = root.querySelector('[data-pkcal-add-text]');
                        if (btn) btn.click();
                    }),
                    item(L.add_image, () => {
                        const btn = root.querySelector('[data-pkcal-add-image]');
                        if (btn) btn.click();
                    }),
                    item(L.templates, () => {
                        const btn = root.querySelector('[data-pkcal-templates-open]');
                        if (btn) btn.click();
                    }),
                    item(L.background, () => {
                        const btn = root.querySelector(
                            '[data-pkcal-rail="background"]');
                        if (btn) btn.click();
                    }, false, 'image'),
                    item(L.select_all, () => setSelection(state.elements
                        .filter((entry) => !entry.hidden && !entry.locked
                            && entry.type !== 'background')
                        .map((entry) => entry.id)),
                        false, 'group', 'Ctrl+A'),
                    sep(),
                    item(L.reset_view, () => fitStage())
                ];
            }
            if (selectedIds.length > 1
                && selectedIds.indexOf(el.id) !== -1) {
                const members = selectedElements();
                const grouped = members.some((entry) => entry.groupId)
                    || isHomogeneousGroup(members);
                const allLocked = members.every((entry) => entry.locked);
                const alignItem = (label, mode) => item(label, () => {
                    alignElements(members, mode, design);
                    render();
                }, false, 'align');
                return [
                    ...(isHomogeneousGroup(members) && !enteredGroupKey
                        ? [item(L.edit_section, () => enterGroup(el),
                            false, 'group')] : []),
                    ...(enteredGroupKey
                        ? [item(L.exit_section, () => exitGroup(true),
                            false, 'group', 'Esc')] : []),
                    item(grouped ? L.ungroup : L.group,
                        grouped ? ungroupSelection : groupSelection,
                        false, 'group',
                        grouped ? 'Shift+G' : 'Ctrl+G'),
                    sep(),
                    alignItem(L.align_left, 'left'),
                    alignItem(L.align_center, 'center'),
                    alignItem(L.align_right, 'right'),
                    alignItem(L.align_top, 'top'),
                    alignItem(L.align_middle, 'middle'),
                    alignItem(L.align_bottom, 'bottom'),
                    sep(),
                    ...['left', 'center', 'right', 'top', 'middle', 'bottom']
                        .map((mode) => item(L['align_page_' + mode], () => {
                            alignElements(members, mode, design, 'page');
                            render();
                        }, false, 'align')),
                    ...(members.length >= 3
                        && !isHomogeneousGroup(members) ? [
                        item(L.distribute_horizontal, () => {
                            distributeElements(members, 'horizontal');
                            render();
                        }, false, 'align'),
                        item(L.distribute_vertical, () => {
                            distributeElements(members, 'vertical');
                            render();
                        }, false, 'align')
                    ] : []),
                    sep(),
                    item(L.copy, () => copyElement(el), false, 'copy', 'Ctrl+C'),
                    item(L.duplicate, () => duplicate(el)),
                    item(allLocked ? L.unlock : L.lock, toggleLock,
                        false, 'lock', 'Ctrl+L'),
                    item(L.clamp_to_sheet, () => {
                        clampElementsToSheet(members, design);
                        render();
                    }, false, 'fit'),
                    sep(),
                    item(L.delete, () => remove(el), true)
                ];
            }
            const layer = [
                item(L.bring_to_front, () => applyLayer(el, 'front'),
                    false, 'layer', 'Ctrl+Shift+]'),
                item(L.bring_forward, () => applyLayer(el, 'forward'),
                    false, 'layer', 'Ctrl+]'),
                item(L.send_backward, () => applyLayer(el, 'backward'),
                    false, 'layer', 'Ctrl+['),
                item(L.send_to_back, () => applyLayer(el, 'back'),
                    false, 'layer', 'Ctrl+Shift+['),
                ...(elementGroupKey(el) && !enteredGroupKey
                    ? [item(L.edit_section, () => enterGroup(el),
                        false, 'group')] : []),
                ...(enteredGroupKey
                    ? [item(L.exit_section, () => exitGroup(true),
                        false, 'group', 'Esc')] : []),
                ...(elementGroupKey(el)
                    ? [item(L.ungroup, ungroupSelection,
                        false, 'group', 'Shift+G')] : []),
                item(el.locked ? L.unlock : L.lock, toggleLock,
                    false, 'lock', 'Ctrl+L'),
                item(L.clamp_to_sheet, () => {
                    clampElementsToSheet(selectedElements(), design);
                    render();
                }, false, 'fit')
            ];
            if (isTextElement(el)) {
                return [
                    item(L.edit_text, () => openInlineEdit(el)),
                    item(L.font, () => openFontPicker(el.id)),
                    item(L.typography, openPanel),
                    item(L.color, toolbarSwatch),
                    sep(),
                    item(L.copy, () => copyElement(el), false, 'copy', 'Ctrl+C'),
                    item(L.duplicate, () => duplicate(el)),
                    ...layer,
                    sep(),
                    item(['text'].indexOf(el.type) !== -1 ? L.delete : L.hide,
                        () => remove(el), true)
                ];
            }
            if (el.type === 'image') {
                return [
                    item(L.edit_text, () => openInlineEdit(el)),
                    item(L.font, () => openFontPicker(el.id)),
                    item(L.color, toolbarSwatch),
                    sep(),
                    item(L.upload_replace, () => openUpload(el.id)),
                    item(L.fit + ': ' + L.cover, () => {
                        el.fit = 'cover';
                        el.dirty = true;
                        render();
                    }),
                    item(L.fit + ': ' + L.contain, () => {
                        el.fit = 'contain';
                        el.dirty = true;
                        render();
                    }),
                    sep(),
                    item(L.copy, () => copyElement(el), false, 'copy', 'Ctrl+C'),
                    item(L.duplicate, () => duplicate(el)),
                    ...layer,
                    sep(),
                    item(L.delete, () => remove(el), true)
                ];
            }
            if (el.type === 'shape' || el.type === 'line') {
                return [
                    item(L.edit_text, () => openInlineEdit(el)),
                    item(L.font, () => openFontPicker(el.id)),
                    item(L.color, toolbarSwatch),
                    sep(),
                    item(L.copy, () => copyElement(el), false, 'copy', 'Ctrl+C'),
                    item(L.duplicate, () => duplicate(el)),
                    ...layer,
                    sep(),
                    item(L.delete, () => remove(el), true)
                ];
            }
            if (el.type === 'calendar') {
                return [
                    item(L.edit_text, () => openInlineEdit(el)),
                    item(L.font, () => openFontPicker(el.id)),
                    item(L.color, toolbarSwatch),
                    sep(),
                    item(L.layout_model, openPanel),
                    item(L.typography, openPanel),
                    item(L.year, openPanel),
                    item(L.country, openPanel),
                    sep(),
                    item(L.copy, () => copyElement(el), false, 'copy', 'Ctrl+C'),
                    item(L.duplicate, () => duplicate(el)),
                    ...layer,
                    sep(),
                    item(el.id === 'calendar' ? L.hide : L.delete,
                        () => remove(el), true)
                ];
            }
            if (el.type === 'list') {
                return [
                    item(L.edit_text, () => openInlineEdit(el)),
                    item(L.font, () => openFontPicker(el.id)),
                    item(L.color, toolbarSwatch),
                    item(L.typography, openPanel),
                    sep(),
                    item(L.copy, () => copyElement(el), false, 'copy', 'Ctrl+C'),
                    item(L.duplicate, () => duplicate(el)),
                    ...layer,
                    sep(),
                    item(L.hide, () => remove(el), true)
                ];
            }
            if (el.type === 'headerImage') {
                return [
                    item(L.edit_text, () => openInlineEdit(el)),
                    item(L.font, () => openFontPicker(el.id)),
                    item(L.change_color, toolbarSwatch),
                    item(L.upload_replace, () => openUpload(el.id)),
                    sep(),
                    item(L.copy, () => copyElement(el), false, 'copy', 'Ctrl+C'),
                    item(L.duplicate, () => duplicate(el)),
                    ...layer,
                    sep(),
                    item(L.hide, () => remove(el), true)
                ];
            }
            return [
                ...layer,
                sep(),
                item(L.hide, () => remove(el), true)
            ];
        }

        function open(event, el) {
            menu.innerHTML = '';
            itemsFor(el).forEach((entry) => {
                if (entry.separator) {
                    const line = document.createElement('div');
                    line.className = 'pkcal-context__sep';
                    menu.appendChild(line);
                    return;
                }
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'pkcal-context__item'
                    + (entry.danger ? ' is-danger' : '');
                button.setAttribute('role', 'menuitem');
                const icon = document.createElement('span');
                icon.className = 'pkcal-context__icon';
                icon.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16"'
                    + ' fill="none" stroke="currentColor" stroke-width="2"'
                    + ' stroke-linecap="round" stroke-linejoin="round"'
                    + ' aria-hidden="true">'
                    + (ICONS[entry.icon] || ICONS.settings) + '</svg>';
                const text = document.createElement('span');
                text.className = 'pkcal-context__label';
                text.textContent = entry.label;
                button.append(icon, text);
                if (entry.shortcut) {
                    const hint = document.createElement('span');
                    hint.className = 'pkcal-context__shortcut';
                    hint.textContent = entry.shortcut;
                    button.appendChild(hint);
                }
                button.addEventListener('click', () => {
                    close();
                    entry.action();
                });
                menu.appendChild(button);
            });
            menu.hidden = false;
            const width = menu.offsetWidth;
            const height = menu.offsetHeight;
            menu.style.left = Math.max(8,
                Math.min(event.clientX, window.innerWidth - width - 8)) + 'px';
            menu.style.top = Math.max(8,
                Math.min(event.clientY, window.innerHeight - height - 8)) + 'px';
            const first = menu.querySelector('.pkcal-context__item');
            if (first) first.focus({ preventScroll: true });
        }

        let longPressTimer = null;
        let longPressAt = 0;
        function cancelLongPress() {
            if (longPressTimer) clearTimeout(longPressTimer);
            longPressTimer = null;
        }
        viewport.addEventListener('pointerdown', (event) => {
            cancelLongPress();
            if (!editorIsOpen() || editLocked()
                || event.pointerType === 'mouse'
                || (event.target.closest && event.target.closest(
                    '[data-pkcal-panel],[data-pkcal-export-panel],'
                    + '[data-pkcal-drawer],[data-pkcal-toolbar],'
                    + '.pkcal-rail,.pkcal-topbar,.pkcal-zoombar,'
                    + '.pkcal-pages,.pkcal-popup'))) return;
            const startX = event.clientX;
            const startY = event.clientY;
            const pointerId = event.pointerId;
            longPressTimer = setTimeout(() => {
                longPressTimer = null;
                longPressAt = Date.now();
                window.dispatchEvent(new PointerEvent('pointercancel',
                    { pointerId }));
                const point = stagePoint(
                    { clientX: startX, clientY: startY });
                const el = point && resolveClickElement(
                    state.elements, point.x, point.y);
                if (el && selectedIds.indexOf(el.id) === -1) {
                    selectElement(el.id);
                }
                if (navigator.vibrate) navigator.vibrate(10);
                open({ clientX: startX, clientY: startY }, el || null);
            }, 550);
            viewport.dataset.pkcalLongPressX = String(startX);
            viewport.dataset.pkcalLongPressY = String(startY);
        }, true);
        viewport.addEventListener('pointermove', (event) => {
            if (!longPressTimer) return;
            if (Math.hypot(event.clientX
                    - Number(viewport.dataset.pkcalLongPressX || 0),
                event.clientY
                    - Number(viewport.dataset.pkcalLongPressY || 0)) > 10) {
                cancelLongPress();
            }
        }, true);
        ['pointerup', 'pointercancel'].forEach((name) =>
            viewport.addEventListener(name, cancelLongPress, true));
        viewport.addEventListener('contextmenu', (event) => {
            if (!editorIsOpen()) return;
            if (editLocked()) {
                event.preventDefault();
                return;
            }
            if (Date.now() - longPressAt < 800) {
                event.preventDefault();
                return;
            }
            event.preventDefault();
            const holder = event.target.closest
                ? event.target.closest('[data-element-id]') : null;
            const point = stagePoint(event);
            const resolved = point
                && resolveClickElement(state.elements, point.x, point.y);
            const el = resolved
                || (holder ? elementById(holder.dataset.elementId) : null);
            if (el && selectedIds.indexOf(el.id) === -1) {
                selectElement(el.id);
            }
            open(event, el);
        });
        document.addEventListener('pointerdown', (event) => {
            if (!menu.hidden && !menu.contains(event.target)) close();
        }, true);
        menu.addEventListener('keydown', (event) => {
            const items = [...menu.querySelectorAll('.pkcal-context__item')];
            const index = items.indexOf(document.activeElement);
            if (event.key === 'Escape') {
                event.preventDefault();
                close();
                viewport.focus({ preventScroll: true });
            } else if (event.key === 'Tab') {
                close();
            } else if (['ArrowDown', 'ArrowUp', 'Home', 'End']
                .indexOf(event.key) !== -1 && items.length) {
                event.preventDefault();
                const next = dropdownNextIndex(index, event.key, items.length);
                items[next].focus({ preventScroll: true });
            }
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !menu.hidden) close();
        });
        window.addEventListener('resize', close);
        root.addEventListener('scroll', (event) => {
            if (!menu.hidden && !menu.contains(event.target)) close();
        }, true);
    }


    function renderPageStack() {
        const transform = root.querySelector('[data-pkcal-transform]');
        const app = root.querySelector('[data-pkcal-app]');
        if (!transform || !app) return;
        transform.querySelectorAll('.pkcal-stack-page').forEach((el) => el.remove());
        const box = root.querySelector('[data-pkcal-canvas-box]');
        if (box) box.style.order = String(state.activePage);
        if (!app.classList.contains('is-editor-open') || state.pages.length < 2) return;
        state.pages.forEach((page, index) => {
            if (index === state.activePage || !page.state) return;
            const wrap = document.createElement('button');
            wrap.type = 'button';
            wrap.className = 'pkcal-stack-page';
            wrap.style.order = String(index);
            wrap.setAttribute('aria-label', config.labels.page + ' ' + (index + 1));
            const cv = document.createElement('canvas');
            wrap.appendChild(cv);
            wrap.addEventListener('click', () => switchPage(index));
            transform.appendChild(wrap);
            const saved = state;
            const savedDesign = design;
            drawingPageThumbs = true;
            state = { ...JSON.parse(JSON.stringify(page.state)),
                pages: saved.pages, activePage: index };
            try {
                const g = geometry(state, 0);
                draw(cv, Math.min(1, 900 / Math.max(1, g.w)));
                cv.style.width = g.w + 'px';
                cv.style.height = g.h + 'px';
            } catch (e) { /* stack page is best effort */ }
            state = saved;
            design = savedDesign;
            drawingPageThumbs = false;
        });
    }
    function renderPageStrip() {
        const strip = root.querySelector('[data-pkcal-pages]');
        if (!strip || drawingPageThumbs) return;
        renderPageStack();
        ensurePages(state);
        strip.innerHTML = '';
        state.pages.forEach((page, index) => {
            const item = document.createElement('div');
            item.className = 'pkcal-page' + (index === state.activePage ? ' is-active' : '');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pkcal-page__thumb';
            btn.setAttribute('aria-label', config.labels.page + ' ' + (index + 1));
            const cv = document.createElement('canvas');
            cv.width = 144; cv.height = 108;
            btn.appendChild(cv);
            const label = document.createElement('span');
            label.textContent = config.labels.page + ' ' + (index + 1);
            btn.appendChild(label);
            btn.addEventListener('click', () => switchPage(index));
            item.appendChild(btn);
            const tools = document.createElement('div');
            tools.className = 'pkcal-page__tools';
            const icons = {
                duplicate_page: '<rect x="9" y="9" width="11" height="11" rx="2"/>'
                    + '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
                move_page_left: '<path d="M15 5l-7 7 7 7"/>',
                move_page_right: '<path d="M9 5l7 7-7 7"/>',
                delete_page: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'
            };
            [['duplicate_page', () => duplicatePage(index), false],
             ['move_page_left', () => movePage(index, -1), index === 0],
             ['move_page_right', () => movePage(index, 1),
                 index === state.pages.length - 1],
             ['delete_page', () => deletePage(index),
                 state.pages.length < 2]].forEach(([key, fn, disabled]) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'pkcal-page__tool'
                    + (key === 'delete_page' ? ' is-danger' : '');
                b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" '
                    + 'fill="none" stroke="currentColor" stroke-width="1.8" '
                    + 'stroke-linecap="round" stroke-linejoin="round">'
                    + icons[key] + '</svg>';
                b.disabled = disabled || editLocked();
                b.dataset.tooltip = config.labels[key];
                b.setAttribute('aria-label', config.labels[key]);
                b.addEventListener('click', (event) => {
                    event.stopPropagation();
                    fn();
                });
                tools.appendChild(b);
            });
            item.appendChild(tools);
            strip.appendChild(item);
            if (page.state) {
                const saved = state;
                const savedDesign = design;
                drawingPageThumbs = true;
                state = { ...JSON.parse(JSON.stringify(page.state)),
                    pages: saved.pages, activePage: index };
                try { draw(cv, 144 / Math.max(1, geometry(state, 0).w)); }
                catch (e) { /* thumbnail is best effort */ }
                state = saved;
                design = savedDesign;
                drawingPageThumbs = false;
            }
        });
        const row = document.createElement('div');
        row.className = 'pkcal-pages__row';
        while (strip.firstChild) row.appendChild(strip.firstChild);
        strip.appendChild(row);
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'pkcal-page__add';
        add.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" '
            + 'stroke="currentColor" stroke-width="1.8" stroke-linecap="round">'
            + '<path d="M12 5v14M5 12h14"/></svg><span></span>';
        add.querySelector('span').textContent = config.labels.add_page;
        add.disabled = editLocked();
        add.dataset.tooltip = config.labels.add_page;
        add.setAttribute('aria-label', config.labels.add_page);
        add.addEventListener('click', addPage);
        row.appendChild(add);
        const globalLabel = document.createElement('label');
        globalLabel.className = 'pkcal-pages__global';
        const globalBox = document.createElement('input');
        globalBox.type = 'checkbox';
        globalBox.checked = !!state.globalEdit;
        globalBox.disabled = editLocked();
        globalBox.addEventListener('change', () => {
            state.globalEdit = globalBox.checked;
            if (state.globalEdit) applyStyleToPages(state);
            render();
        });
        globalLabel.appendChild(globalBox);
        globalLabel.appendChild(document.createTextNode(' ' + config.labels.global_edit));
        strip.appendChild(globalLabel);
    }
    /* All-pages versus current-page means nothing on a one-page
     * design, so the download options chevron only exists when
     * there is a choice to make. */
    function syncDownloadOptions() {
        const trigger = root.querySelector(
            '[data-pkcal-download-trigger]');
        if (!trigger) return;
        const single = (state.pages || []).length < 2;
        if (trigger.hidden === single) return;
        trigger.hidden = single;
        trigger.setAttribute('aria-expanded', 'false');
        const menu = root.querySelector('[data-pkcal-download-menu]');
        if (menu && single) menu.hidden = true;
    }

    function renderPreviewPager() {
        const pager = root.querySelector('[data-pkcal-preview-pager]');
        if (!pager) return;
        const total = (state.pages || []).length;
        pager.hidden = total < 2;
        if (total < 2) return;
        const label = pager.querySelector('[data-pkcal-preview-page]');
        if (label) {
            label.textContent = config.labels.page + ' '
                + (state.activePage + 1) + ' ' + config.labels.of + ' ' + total;
        }
        const prev = pager.querySelector('[data-pkcal-preview-prev]');
        const next = pager.querySelector('[data-pkcal-preview-next]');
        if (prev) prev.disabled = state.activePage <= 0;
        if (next) next.disabled = state.activePage >= total - 1;
        const thumbs = pager.querySelector('[data-pkcal-preview-thumbs]');
        const app = root.querySelector('[data-pkcal-app]');
        if (!thumbs || !app || !app.classList.contains('is-preview')) return;
        const key = total + ':' + state.activePage;
        if (thumbs.dataset.key === key && thumbs.children.length) return;
        thumbs.dataset.key = key;
        thumbs.innerHTML = '';
        ensurePages(state);
        state.pages.forEach((page, index) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pkcal-preview-thumb'
                + (index === state.activePage ? ' is-active' : '');
            btn.setAttribute('aria-label',
                config.labels.page + ' ' + (index + 1));
            btn.setAttribute('aria-current',
                index === state.activePage ? 'true' : 'false');
            const cv = document.createElement('canvas');
            cv.width = 144; cv.height = 108;
            btn.appendChild(cv);
            const num = document.createElement('span');
            num.textContent = String(index + 1);
            btn.appendChild(num);
            btn.addEventListener('click', () => switchPage(index));
            thumbs.appendChild(btn);
            if (page.state || index === state.activePage) {
                const saved = state;
                const savedDesign = design;
                drawingPageThumbs = true;
                state = page.state
                    ? { ...JSON.parse(JSON.stringify(page.state)),
                        pages: saved.pages, activePage: index }
                    : saved;
                try { draw(cv, 144 / Math.max(1, geometry(state, 0).w)); }
                catch (e) { /* thumbnail is best effort */ }
                state = saved;
                design = savedDesign;
                drawingPageThumbs = false;
            }
        });
        const active = thumbs.querySelector('.is-active');
        if (active) active.scrollIntoView({ block: 'nearest',
            inline: 'center' });
    }
    function switchPage(index) {
        if (index === state.activePage) return;
        state = loadPageState(state, index);
        selectedIds = []; selectedId = null; enteredGroupKey = null;
        viewFitted = false;
        syncPanel();
        render();
        fitStage();
    }
    function addPage() {
        if (editLocked()) return;
        syncActivePage(state);
        const copy = pageSnapshot(state);
        copy.startMonth = (copy.startMonth % 12) + 1;
        copy.elements = (copy.elements || []).filter((el) =>
            ['background','headerImage','title','subtitle','year','calendar','list','footer'].includes(el.id));
        state.pages.push({ id: uniqueElementId('page'), name: 'Page', state: copy });
        switchPage(state.pages.length - 1);
    }
    function duplicatePage(index) {
        if (editLocked()) return;
        syncActivePage(state);
        const copy = JSON.parse(JSON.stringify(state.pages[index]));
        copy.id = uniqueElementId('page');
        state.pages.splice(index + 1, 0, copy);
        switchPage(index + 1);
    }
    function deletePage(index) {
        if (editLocked() || state.pages.length < 2) return;
        syncActivePage(state);
        state.pages.splice(index, 1);
        state.activePage = Math.max(0, Math.min(index, state.pages.length - 1));
        const loaded = loadPageState({ ...state, activePage: state.activePage },
            state.activePage);
        state = loaded;
        viewFitted = false;
        syncPanel(); render(); fitStage();
    }
    function movePage(index, dir) {
        if (editLocked()) return;
        const next = index + dir;
        if (next < 0 || next >= state.pages.length) return;
        syncActivePage(state);
        const [page] = state.pages.splice(index, 1);
        state.pages.splice(next, 0, page);
        if (state.activePage === index) state.activePage = next;
        else if (state.activePage === next) state.activePage = index;
        render();
    }

    function bindExport() {
        const panel = root.querySelector('[data-pkcal-export-panel]');
        const opener = root.querySelector('[data-pkcal-export-open]');
        const download = root.querySelector('[data-pkcal-export-download]');
        if (!panel || !opener || !download) return;
        const opts = { format: 'png', scale: 2, pageSize: 'auto',
            orientation: 'auto', quality: 95 };
        let exporting = false;

        const PAGE_MM = { a2: [420, 594], a3: [297, 420],
            a4: [210, 297], a5: [148, 210], letter: [216, 279],
            legal: [216, 356], tabloid: [279, 432] };
        function pageSpec(widthPx, heightPx) {
            const orientation = opts.orientation === 'auto'
                || opts.pageSize === 'auto'
                ? (widthPx > heightPx ? 'landscape' : 'portrait')
                : opts.orientation;
            if (opts.pageSize === 'auto' || !PAGE_MM[opts.pageSize]) {
                // Design sheets are authored at 150dpi, so the PDF page
                // follows the design size exactly, full bleed.
                const w = widthPx / 150 * 25.4;
                const h = heightPx / 150 * 25.4;
                return { format: [w, h], orientation, mm: [w, h] };
            }
            const base = PAGE_MM[opts.pageSize];
            const mm = orientation === 'landscape'
                ? [base[1], base[0]] : base;
            return { format: opts.pageSize, orientation, mm };
        }
        function syncExport() {
            panel.querySelectorAll('[data-pkcal-export-format]').forEach((btn) => {
                const active = btn.getAttribute('data-pkcal-export-format') === opts.format;
                btn.classList.toggle('is-selected', active);
                btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
            const pageFields = panel.querySelector('[data-pkcal-export-page-fields]');
            if (pageFields) pageFields.hidden = opts.format === 'png';
            const orientationField = panel.querySelector(
                '[data-pkcal-export-dropdown="orientation"]');
            if (orientationField && orientationField.parentElement) {
                orientationField.parentElement.hidden =
                    opts.pageSize === 'auto';
            }
            const transparentRow = panel.querySelector(
                '[data-pkcal-export-transparent-row]');
            if (transparentRow) transparentRow.hidden = opts.format !== 'png';
            const summary = panel.querySelector('[data-pkcal-export-summary]');
            if (summary) {
                summary.textContent = design.w + ' x ' + design.h + ' px';
            }
            const output = panel.querySelector('[data-pkcal-export-output]');
            if (output) {
                const spec = pageSpec(design.w, design.h);
                output.textContent = config.labels.output_size + ': '
                    + Math.round(design.w * opts.scale) + ' x '
                    + Math.round(design.h * opts.scale) + ' px'
                    + (opts.format === 'png' ? '' : ' - '
                        + Math.round(spec.mm[0]) + ' x '
                        + Math.round(spec.mm[1]) + ' mm');
            }
            syncSizeInputs();
        }

        function drawPreview() {
            const preview = panel.querySelector('[data-pkcal-export-preview]');
            if (!preview) return;
            const scale = Math.min(720 / design.w, 520 / design.h);
            draw(preview, scale, { target: opts.format === 'png' ? 'png' : 'pdf' });
            renderOverlay();
        }

        function setOpen(open) {
            if (panel.hidden === !open) return;
            panel.hidden = !open;
            lockScroll(open);
            if (open) {
                guardScrollSurface(panel);
                syncExport();
                drawPreview();
            }
        }

        opener.addEventListener('click', () => setOpen(panel.hidden));
        const close = panel.querySelector('[data-pkcal-export-close]');
        if (close) close.addEventListener('click', () => setOpen(false));
        panel.querySelectorAll('[data-pkcal-export-format]').forEach((btn) => {
            btn.addEventListener('click', () => {
                opts.format = btn.getAttribute('data-pkcal-export-format');
                download.textContent = config.labels.download;
                syncExport();
                drawPreview();
            });
        });
        panel.querySelectorAll('[data-pkcal-export-dropdown]').forEach((dropdown) => {
            const key = dropdown.getAttribute('data-pkcal-export-dropdown');
            wireDropdown(dropdown, (value) => {
                opts[key] = key === 'scale' ? Number(value) : value;
                syncExport();
            });
        });
        const quality = panel.querySelector('[data-pkcal-export-quality]');
        if (quality) quality.addEventListener('input', () => {
            opts.quality = Number(quality.value) || 100;
        });
        panel.querySelectorAll('[data-pkcal-size]').forEach((input) => {
            input.addEventListener('change', () => {
                syncExport();
                drawPreview();
            });
        });

        function exportWithOptions(captureText) {
            const transparent = panel.querySelector(
                '[data-pkcal-export-transparent]');
            const previousMode = state.bgMode;
            if (opts.format === 'png' && transparent) {
                state.bgMode = transparent.checked ? 'transparent' : 'color';
            }
            try {
                return exportCanvas(opts.format, opts.scale, captureText);
            } finally {
                state.bgMode = previousMode;
            }
        }

        /* Hand the main thread back so the spinner paints and the
         * page stays responsive between heavy export steps. The
         * timeout race matters on phones: requestAnimationFrame
         * stops while the download dialog or another app is in
         * front, and a frame that never comes would leave the
         * export marked busy, so every later download click
         * would do nothing. */
        function yieldFrame() {
            return new Promise((resolve) => {
                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    setTimeout(resolve, 0);
                };
                requestAnimationFrame(finish);
                setTimeout(finish, 120);
            });
        }

        function canvasBlob(canvas, type, quality) {
            return new Promise((resolve, reject) => {
                const timer = setTimeout(
                    () => reject(new Error('encode timeout')), 30000);
                canvas.toBlob((blob) => {
                    clearTimeout(timer);
                    if (blob) resolve(blob);
                    else reject(new Error('encode'));
                }, type, quality);
            });
        }

        function run(trigger, scope) {
            if (exporting) return Promise.resolve();
            exporting = true;
            const btn = trigger || download;
            const original = btn.innerHTML;
            btn.disabled = true;
            download.disabled = true;
            opener.disabled = true;
            const landingBtns = root.querySelectorAll(
                '[data-pkcal-landing-export],'
                + ' [data-pkcal-download-format],'
                + ' [data-pkcal-download-trigger]');
            landingBtns.forEach((item) => { item.disabled = true; });
            btn.setAttribute('aria-busy', 'true');
            btn.innerHTML = '<span class="pkcal-btn__spinner"'
                + ' aria-hidden="true"></span> ' + config.labels.preparing;
            setStatus(config.labels.preparing);
            const setProgress = (done, total) => {
                const label = config.labels.preparing + ' '
                    + done + '/' + total;
                btn.innerHTML = '<span class="pkcal-btn__spinner"'
                    + ' aria-hidden="true"></span> ' + label;
                setStatus(label);
            };
            const task = yieldFrame()
                .then(() => Promise.race([ensureDesignFonts(),
                    new Promise((resolve) =>
                        setTimeout(resolve, 8000))]))
                .then(() => {
                if (opts.format === 'png') {
                    syncActivePage(state);
                    const savedState = state;
                    const savedDesign = design;
                    const indexes = scope === 'all'
                        ? state.pages.map((page, index) => index)
                        : [state.activePage || 0];
                    const savePage = (index, position) => {
                        setProgress(position + 1, indexes.length);
                        const pageState = savedState.pages[index].state;
                        state = { ...JSON.parse(JSON.stringify(pageState)),
                            pages: savedState.pages, activePage: index };
                        const off = exportWithOptions();
                        return canvasBlob(off, 'image/png')
                            .then((blob) => {
                                off.width = 0;
                                off.height = 0;
                                saveBlob(blob, indexes.length > 1
                                    ? fileName('png').replace(/\.png$/,
                                        '-page-' + (index + 1) + '.png')
                                    : fileName('png'));
                                return new Promise((resolve) =>
                                    setTimeout(resolve, 350));
                            });
                    };
                    return indexes.reduce((chain, index, position) =>
                        chain.then(() => yieldFrame())
                            .then(() => savePage(index, position)),
                        Promise.resolve())
                        .finally(() => {
                            state = savedState;
                            design = savedDesign;
                            render();
                        });
                }
                if (opts.format === 'pdf') {
                    return loadPdf().then(async () => {
                        if (normalizeBg(state).mode === 'transparent') {
                            setStatus(config.labels.transparent_white_note);
                        }
                        syncActivePage(state);
                        const savedState = state;
                        const savedDesign = design;
                        const pageStates = scope === 'current'
                            ? [state.pages[state.activePage || 0].state]
                            : state.pages.map((page) => page.state);
                        let doc = null;
                        try {
                            /* One page at a time, yielding between
                             * pages: rendering, encoding, and jsPDF
                             * compression of twelve full sheets in
                             * one synchronous loop froze the page. */
                            for (let pageIndex = 0;
                                pageIndex < pageStates.length; pageIndex++) {
                                setProgress(pageIndex + 1,
                                    pageStates.length);
                                await yieldFrame();
                                state = { ...JSON.parse(JSON.stringify(
                                        pageStates[pageIndex])),
                                    pages: savedState.pages,
                                    activePage: pageIndex };
                                const textOps = [];
                                const off = exportWithOptions(textOps);
                                const spec = pageSpec(
                                    off.width / opts.scale,
                                    off.height / opts.scale);
                                if (!doc) {
                                    doc = new window.jspdf.jsPDF({
                                        orientation: spec.orientation,
                                        unit: 'mm', format: spec.format,
                                        compress: true
                                    });
                                } else {
                                    doc.addPage(spec.format,
                                        spec.orientation);
                                }
                                const pageW = doc.internal.pageSize
                                    .getWidth();
                                const pageH = doc.internal.pageSize
                                    .getHeight();
                                const scale = Math.min(pageW / off.width,
                                    pageH / off.height);
                                const w = off.width * scale;
                                const h = off.height * scale;
                                const imageX = (pageW - w) / 2;
                                const imageY = (pageH - h) / 2;
                                /* Quality 100 embeds a lossless PNG,
                                 * so the PDF page is the canvas
                                 * itself, not a recompressed copy.
                                 * toBlob encodes off the critical
                                 * path, unlike toDataURL. */
                                const lossless = opts.quality >= 100;
                                const blob = await canvasBlob(off,
                                    lossless ? 'image/png' : 'image/jpeg',
                                    lossless ? undefined
                                        : opts.quality / 100);
                                const bytes = new Uint8Array(
                                    await blob.arrayBuffer());
                                /* FAST, never the jsPDF default:
                                 * with compress on, addImage falls
                                 * back to SLOW (deflate level 9 plus
                                 * row filtering in JS), which froze
                                 * phones on every full sheet. FAST
                                 * is still lossless, same pixels. */
                                doc.addImage(bytes,
                                    lossless ? 'PNG' : 'JPEG',
                                    imageX, imageY, w, h,
                                    undefined, 'FAST');
                                addPdfTextLayer(doc, textOps, imageX,
                                    imageY, w / (off.width / opts.scale));
                                off.width = 0;
                                off.height = 0;
                                await yieldFrame();
                            }
                        } finally {
                            state = savedState;
                            design = savedDesign;
                            render();
                        }
                        await yieldFrame();
                        /* Not the jsPDF save helper: it clicks a
                         * detached anchor, which Chrome Android
                         * honours once and then ignores. */
                        saveBlob(doc.output('blob'), fileName('pdf'));
                    });
                }
                return null;
            });
            return task.then(() => {
                if (!status.textContent
                    || status.textContent.indexOf(
                        config.labels.preparing) === 0) {
                    setStatus('');
                }
            }).catch(() => {
                setStatus(config.labels.export_failed);
            }).then(() => {
                exporting = false;
                btn.disabled = false;
                download.disabled = false;
                opener.disabled = false;
                landingBtns.forEach((item) => { item.disabled = false; });
                btn.removeAttribute('aria-busy');
                btn.innerHTML = original;
            });
        }
        download.addEventListener('click', () => run());
        root.querySelectorAll('[data-pkcal-landing-export]').forEach((btn) => {
            btn.addEventListener('click', () => {
                opts.format = btn.getAttribute('data-pkcal-landing-export');
                run(btn, btn.getAttribute('data-pkcal-export-scope'));
            });
        });
    }

    function loadPdf() {
        if (window.jspdf) return Promise.resolve();
        if (!pdfPromise) {
            pdfPromise = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = config.pdfUrl;
                const timer = setTimeout(() => fail(), 15000);
                function fail() {
                    clearTimeout(timer);
                    script.remove();
                    /* A failed load must not poison every later
                     * export click with the same rejection. */
                    pdfPromise = null;
                    reject(new Error('pdf load'));
                }
                script.onload = () => {
                    clearTimeout(timer);
                    if (window.jspdf) resolve();
                    else fail();
                };
                script.onerror = fail;
                document.head.appendChild(script);
            });
        }
        return pdfPromise;
    }

    if (typeof ResizeObserver !== 'undefined') {
        const observed = root.querySelector('[data-pkcal-viewport]');
        if (observed) {
            let lastW = 0;
            new ResizeObserver(() => {
                const w = observed.clientWidth;
                if (w && Math.abs(w - lastW) > 2) {
                    lastW = w;
                    const app = root.querySelector('[data-pkcal-app]');
                    if (!viewTouched || !(app && app.classList.contains('is-editor-open'))) {
                        fitStage();
                    }
                }
            }).observe(observed);
        }
    }
    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(render, 150);
    });

    function assetToken(asset) {
        if (!asset || (typeof asset !== 'object'
            && typeof asset !== 'function')) return 0;
        if (!assetTokens.has(asset)) {
            assetTokens.set(asset, nextAssetToken);
            nextAssetToken += 1;
        }
        return assetTokens.get(asset);
    }
    function currentEditorFingerprint() {
        syncActivePage(state);
        const assets = Object.keys(images).sort().map((id) => [
            'image', id, assetToken(images[id] && images[id].blob),
            assetToken(images[id] && images[id].img)
        ]);
        customFonts.forEach((entry) => {
            assets.push(['font', entry.id, entry.name,
                assetToken(entry.blob)]);
        });
        return editorFingerprint(state, assets);
    }
    function captureEditorBaseline(session) {
        const app = root.querySelector('[data-pkcal-app]');
        if (session !== editorSession || !app
            || !app.classList.contains('is-editor-open')) return;
        editorBaseline = currentEditorFingerprint();
    }
    function editorChangedSinceOpen() {
        return editorBaseline !== null
            && currentEditorFingerprint() !== editorBaseline;
    }
    function captureMemory() {
        syncActivePage(state);
        return {
            state,
            design: { ...design },
            view: { ...view },
            viewFitted,
            viewTouched,
            fittedKey,
            selectedId,
            selectedIds: [...selectedIds],
            enteredGroupKey,
            undoStack: [...undoStack],
            redoStack: [...redoStack],
            images: { ...images },
            customFonts: [...customFonts]
        };
    }
    function applyMemory(memory) {
        if (!memory) return;
        state = memory.state;
        state.editLocked = storedEditLock();
        design = { ...memory.design };
        view = { ...memory.view };
        viewFitted = memory.viewFitted;
        viewTouched = memory.viewTouched;
        fittedKey = memory.fittedKey;
        selectedId = memory.selectedId;
        selectedIds = [...memory.selectedIds];
        enteredGroupKey = memory.enteredGroupKey;
        undoStack = [...memory.undoStack];
        redoStack = [...memory.redoStack];
        Object.keys(images).forEach((key) => delete images[key]);
        Object.assign(images, memory.images);
        customFonts = [...memory.customFonts];
        historyBaseline();
        syncPanel();
        syncUndoRedoButtons();
    }
    function seedEditorMemory() {
        const seed = captureMemory();
        seed.state = JSON.parse(JSON.stringify(state));
        seed.selectedId = null;
        seed.selectedIds = [];
        seed.enteredGroupKey = null;
        seed.undoStack = [];
        seed.redoStack = [];
        seed.viewFitted = false;
        seed.viewTouched = false;
        editorMemory = seed;
        applyMemory(seed);
    }
    function requestCloseEditor() {
        if (inlineSession) finishInlineEdit(true);
        if (!editorChangedSinceOpen()) {
            setEditorOpen(false);
            return;
        }
        const popup = openPopup('[data-pkcal-leave]');
        const stay = popup
            && popup.querySelector('[data-pkcal-leave-stay]');
        if (stay) stay.focus();
    }
    function confirmLeaveEditor() {
        closePopup(root.querySelector('[data-pkcal-leave]'));
        flushSave().then(() => setEditorOpen(false));
    }

    function setEditorOpen(open) {
        if (!open) {
            editorSession += 1;
            editorBaseline = null;
        }
        if (!open && document.body.classList.contains('pkcal-editor-page')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('editor');
            window.location.assign(url.toString());
            return;
        }
        const app = root.querySelector('[data-pkcal-app]');
        const opener = root.querySelector('[data-pkcal-open-editor]');
        if (!app) return;
        const wasOpen = app.classList.contains('is-editor-open');
        const firstOpen = open && !editorBooted;
        if (open) editorBooted = true;
        if (open && !wasOpen && !applyingUrl) flushLandingShareSync();
        if (open && (!wasOpen || firstOpen)) {
            landingMemory = captureMemory();
            /* A landing choice made since the editor was last
             * seeded starts the editor from that choice; with no
             * new landing choice the editor keeps its own design. */
            if (!editorMemory || landingDirty) seedEditorMemory();
            else applyMemory(editorMemory);
        } else if (!open && wasOpen) {
            editorMemory = captureMemory();
            applyMemory(landingMemory);
        }
        app.classList.toggle('is-editor-open', open);
        if (!open && wasOpen && !applyingUrl && urlState.share) {
            applyShareState(urlState, true, true);
            urlState = { ...urlState, ...shareStateFromLanding() };
        }
        root.querySelectorAll('[data-pkcal-drawer], [data-pkcal-panel]')
            .forEach((surface) => { surface.hidden = true; });
        root.querySelectorAll('[data-pkcal-rail]').forEach((btn) =>
            btn.classList.remove('is-active'));
        if (opener) opener.setAttribute('aria-expanded', open ? 'true' : 'false');
        lockScroll(open);
        if (open) {
            editorSession += 1;
            const session = editorSession;
            editorBaseline = null;
            /* Direct editor documents already paint the shell and
             * skeleton; a full-screen preloader on top of that is
             * the double loader visitors used to wait through. */
            if (!editorReady
                && !document.body.classList.contains('pkcal-editor-page')) {
                showPreloader();
            }
            loadEditor().then(() => {
                hidePreloader();
                requestAnimationFrame(() => { fitStage(); renderOverlay(); });
                if (editorDataReady) {
                    Promise.race([editorDataReady,
                        new Promise((resolve) =>
                            setTimeout(resolve, 1500))]).then(() =>
                        captureEditorBaseline(session));
                } else {
                    captureEditorBaseline(session);
                }
            });
        } else {
            hidePreloader();
            if (opener) opener.focus({ preventScroll: true });
        }
        if (open !== wasOpen || firstOpen) render();
        requestAnimationFrame(() => { fitStage(); renderOverlay(); });
        setUrlState({ editor: open });
    }
    root.querySelectorAll('[data-pkcal-open-editor]').forEach((btn) =>
        btn.addEventListener('click', () => setEditorOpen(true)));
    root.querySelectorAll('[data-pkcal-close-editor]').forEach((btn) =>
        btn.addEventListener('click', requestCloseEditor));
    root.querySelectorAll('[data-pkcal-leave-confirm]').forEach((btn) =>
        btn.addEventListener('click', confirmLeaveEditor));
    /* Touch has no hover: tap the preview to show the fullscreen
     * icons, tap again (or anywhere else) to hide them. */
    document.addEventListener('pointerdown', (event) => {
        const app = root.querySelector('[data-pkcal-app]');
        if (!app || app.classList.contains('is-editor-open')) return;
        if (event.target.closest('.pkcal-preview-actions')) return;
        if (app.contains(event.target)) {
            app.classList.toggle('is-preview-actions-visible');
        } else {
            app.classList.remove('is-preview-actions-visible');
        }
    });
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        const app = root.querySelector('[data-pkcal-app]');
        if (!app || !app.classList.contains('is-editor-open')
            || app.classList.contains('is-preview')) return;
        if (event.pkcalHandled) return;
        if (root.querySelector('.pkcal-popup:not([hidden])')) return;
        requestCloseEditor();
    });

    function applyPreset(preset) {
        if (editorIsOpen() && editLocked()) return;
        delete images.background;
        if (state.globalEdit && state.pages && state.pages.length > 1) {
            syncActivePage(state);
            const active = state.activePage;
            state.pages.forEach((page, i) => {
                if (!page.state) return;
                const keep = { year: page.state.year,
                    startMonth: page.state.startMonth, months: page.state.months,
                    headerTitle: page.state.headerTitle, subtitle: page.state.subtitle };
                applyTemplate(page.state, preset, config.monthCounts,
                    config.years, defaults);
                Object.assign(page.state, keep);
                page.state.elements = [];
            });
            state = loadPageState({ ...state, activePage: active }, active);
        }
        applyTemplate(state, preset, config.monthCounts, config.years, defaults);
        if (state.layout === 'month' || state.layout === 'month-side') {
            const base = pageSnapshot(state);
            state.pages = Array.from({ length: 12 }, (_, i) => {
                const pageState = JSON.parse(JSON.stringify(base));
                pageState.startMonth = i + 1;
                pageState.months = 1;
                pageState.elements = [];
                return { id: 'page-' + (i + 1), name: 'Page ' + (i + 1),
                    state: pageState };
            });
            state.activePage = 0;
            state.startMonth = 1;
            state.months = 1;
        } else if (!state.globalEdit) {
            state.pages = [{ id: 'page-1', name: 'Page 1', state: null }];
            state.activePage = 0;
            state.startMonth = 1;
        }
        if (preset.cover || (preset.settings && preset.settings.cover)) {
            syncActivePage(state);
            const coverState = pageSnapshot(state);
            coverState.coverPage = true;
            coverState.blank = true;
            coverState.showHeader = true;
            coverState.showList = false;
            coverState.holidayNotesMode = 'off';
            coverState.layout = 'month';
            coverState.months = 1;
            coverState.startMonth = 1;
            coverState.elements = [];
            state.pages.unshift({ id: 'page-cover', name: 'Cover',
                state: coverState });
            state.activePage = 0;
            state = loadPageState(state, 0);
        } else {
            state.coverPage = false;
        }
        state.elements = (state.elements || []).filter((el) =>
            el.type === 'text' || (el.type === 'image' && images[el.id]));
        const months = monthSequence(state.year, state.startMonth, state.months);
        const g = geometry(state, visibleHolidays(months));
        state.elements.forEach((el) => fitElementToSheet(el, g));
        selectedIds = []; selectedId = null; enteredGroupKey = null;
        state.templateId = preset.id;
        syncPanel();
        ensureFont(state.font).then(() => {
            if (state.country !== 'none') fetchHolidays(state.country).then(render);
            else render();
        });
    }
    applyDefaultTemplate = function () {
        const preset = (config.templates || [])
            .find((item) => item.id === defaults.templateId)
            || (config.templates || [])[0];
        if (!preset) return;
        applyPreset(preset);
        root.querySelectorAll('[data-pkcal-gallery-template]')
            .forEach((card) => card.classList.toggle('is-active',
                card.getAttribute('data-pkcal-gallery-template')
                    === preset.id));
        if (templatePopupApi) templatePopupApi.selectById(preset.id);
    };
    function drawGallery() {
        root.querySelectorAll('[data-pkcal-gallery-preview]').forEach((cv) => {
            const card = cv.closest('[data-pkcal-gallery-template]');
            if (card && card.hidden) return;
            const preset = (config.templates || []).find((item) =>
                item.id === cv.getAttribute('data-pkcal-gallery-preview'));
            if (!preset) return;
            const savedState = state;
            const savedImages = { ...images };
            const preview = JSON.parse(JSON.stringify(state));
            preview.startMonth = 1;
            preview.elements = [];
            applyTemplate(preview, preset, config.monthCounts, config.years, defaults);
            preview.headerImage = false;
            preview.bgImage = false;
            state = preview;
            Object.keys(images).forEach((key) => delete images[key]);
            const months = monthSequence(state.year, state.startMonth, state.months);
            const g = geometry(state, visibleHolidays(months));
            draw(cv, 480 / g.w);
            state = savedState;
            Object.assign(images, savedImages);
        });
    }
    let galleryFilter = 'all';
    const GALLERY_LIMIT = 8;
    function templateMatches(item, category) {
        if (category === 'all') return true;
        if (category === 'wall' || category === 'desk') {
            return item.getAttribute('data-pkcal-template-kind') === category;
        }
        if (category === 'cover') {
            return item.getAttribute('data-pkcal-template-cover') === '1';
        }
        return item.getAttribute('data-pkcal-template-category') === category;
    }
    function applyGalleryLimit() {
        const cards = [...root.querySelectorAll('[data-pkcal-gallery-template]')];
        const matching = cards.filter((card) =>
            templateMatches(card, galleryFilter));
        cards.forEach((card) => { card.hidden = true; });
        matching.slice(0, GALLERY_LIMIT)
            .forEach((card) => { card.hidden = false; });
        const more = root.querySelector('[data-pkcal-gallery-more]');
        if (more) more.hidden = false;
        idle(() => drawGallery());
    }
    applyGalleryLimit();
    root.querySelectorAll('[data-pkcal-template-filter]').forEach((btn) =>
        btn.addEventListener('click', () => {
            const category = btn.getAttribute('data-pkcal-template-filter');
            const scope = btn.getAttribute('data-pkcal-template-scope');
            root.querySelectorAll('[data-pkcal-template-filter]')
                .forEach((item) => {
                    if (item.getAttribute('data-pkcal-template-scope') !== scope) return;
                    const active = item === btn;
                    item.classList.toggle('is-active', active);
                    item.setAttribute('aria-pressed', active ? 'true' : 'false');
                });
            if (scope !== 'gallery') return;
            galleryFilter = category;
            applyGalleryLimit();
        }));
    root.querySelectorAll('[data-pkcal-gallery-template]').forEach((card) =>
        card.addEventListener('click', () => {
            const preset = (config.templates || []).find((item) =>
                item.id === card.getAttribute('data-pkcal-gallery-template'));
            if (!preset) return;
            if (!editorIsOpen()) landingDirty = true;
            applyPreset(preset);
            syncLandingShare(true);
            root.querySelectorAll('[data-pkcal-gallery-template]')
                .forEach((item) => item.classList.toggle('is-active',
                    item === card));
            requestAnimationFrame(fitStage);
        }));

    function syncYearControl() {
        const value = root.querySelector('[data-pkcal-year-value]');
        if (value) value.textContent = String(state.year);
        const years = config.years || [];
        const prev = root.querySelector('[data-pkcal-year-prev]');
        const next = root.querySelector('[data-pkcal-year-next]');
        if (prev) prev.disabled = !years.length
            || state.year <= Math.min(...years);
        if (next) next.disabled = !years.length
            || state.year >= Math.max(...years);
    }
    function setYear(year) {
        const years = config.years || [];
        if (!years.length || years.indexOf(year) === -1
            || year === state.year) return;
        if (!editorIsOpen()) landingDirty = true;
        syncActivePage(state);
        (state.pages || []).forEach((page) => {
            if (!page.state) return;
            page.state.year = year;
            (page.state.elements || []).forEach((el) => {
                if (el.type === 'calendar' && el.settings) {
                    el.settings.year = year;
                }
            });
            clampToYears(page.state, years);
        });
        state.year = year;
        (state.elements || []).forEach((el) => {
            if (el.type === 'calendar' && el.settings) {
                el.settings.year = year;
            }
        });
        clampToYears(state, years);
        syncPanel();
        if (state.country !== 'none') fetchHolidays(state.country).then(render);
        else render();
        idle(() => drawGallery());
        syncLandingShare(false);
    }
    function openYearPicker() {
        const popup = root.querySelector('[data-pkcal-year-picker]');
        const grid = root.querySelector('[data-pkcal-year-grid]');
        if (!popup || !grid) return;
        grid.innerHTML = '';
        (config.years || []).forEach((year) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pkcal-year-picker__year'
                + (year === state.year ? ' is-selected' : '');
            btn.textContent = String(year);
            btn.setAttribute('role', 'option');
            btn.setAttribute('aria-selected',
                year === state.year ? 'true' : 'false');
            btn.addEventListener('click', () => {
                setYear(year);
                closePopup(popup);
            });
            grid.appendChild(btn);
        });
        openPopup('[data-pkcal-year-picker]');
        const selected = grid.querySelector('.is-selected');
        if (selected) selected.focus();
    }
    const yearValue = root.querySelector('[data-pkcal-year-picker-open]');
    if (yearValue) yearValue.addEventListener('click', openYearPicker);
    const yearPrev = root.querySelector('[data-pkcal-year-prev]');
    if (yearPrev) yearPrev.addEventListener('click', () =>
        setYear(state.year - 1));
    const yearNext = root.querySelector('[data-pkcal-year-next]');
    if (yearNext) yearNext.addEventListener('click', () =>
        setYear(state.year + 1));
    const pagerPrev = root.querySelector('[data-pkcal-preview-prev]');
    if (pagerPrev) pagerPrev.addEventListener('click', () =>
        switchPage(state.activePage - 1));
    const pagerNext = root.querySelector('[data-pkcal-preview-next]');
    if (pagerNext) pagerNext.addEventListener('click', () =>
        switchPage(state.activePage + 1));
    /*
     * Landing preview gestures: at fit size a horizontal swipe
     * turns the month page and vertical movement stays page
     * scroll (touch-action: pan-y hands it to the browser,
     * which cancels the swipe). Two fingers pinch zoom the
     * sheet around their midpoint instead of zooming the page;
     * while zoomed, one finger pans the sheet and pinching back
     * to fit size restores swipe and page scroll.
     */
    const landingViewport = root.querySelector('[data-pkcal-viewport]');
    if (landingViewport) {
        const landingPointers = new Map();
        let swipe = null;
        let landingPinch = null;
        let landingFitScale = 0;
        let suppressActionClickUntil = 0;
        const landingApp = () => root.querySelector('[data-pkcal-app]');
        const landingZoomed = () => {
            const app = landingApp();
            return !!(app && app.classList.contains('is-landing-zoomed'));
        };
        function clampLandingView(next) {
            const w = design.w * next.scale;
            const h = design.h * next.scale;
            const vw = landingViewport.clientWidth;
            const vh = landingViewport.clientHeight;
            return { scale: next.scale,
                x: w <= vw ? (vw - w) / 2
                    : Math.min(0, Math.max(vw - w, next.x)),
                y: h <= vh ? (vh - h) / 2
                    : Math.min(0, Math.max(vh - h, next.y)) };
        }
        function syncLandingZoom() {
            const app = landingApp();
            if (!app) return;
            const zoomed = landingFitScale > 0
                && view.scale > landingFitScale * 1.02;
            app.classList.toggle('is-landing-zoomed', zoomed);
            if (zoomed) {
                app.classList.remove('is-preview-actions-visible');
            }
        }
        landingViewport.addEventListener('pointerdown', (event) => {
            if (editorIsOpen() || previewIsOpen()) return;
            if (event.pointerType === 'mouse') return;
            const onActions = !!(event.target.closest
                && event.target.closest('.pkcal-preview-actions'));
            if (landingZoomed()) {
                try {
                    landingViewport.setPointerCapture(event.pointerId);
                } catch (err) { /* capture is best effort */ }
            }
            landingPointers.set(event.pointerId, {
                x: event.clientX, y: event.clientY,
                time: event.timeStamp
            });
            if (landingPointers.size === 2) {
                swipe = null;
                suppressActionClickUntil = event.timeStamp + 500;
                landingPointers.forEach((point, id) => {
                    try {
                        landingViewport.setPointerCapture(id);
                    } catch (err) { /* capture is best effort */ }
                });
                if (!landingZoomed()) landingFitScale = view.scale;
                const [a, b] = [...landingPointers.values()];
                landingPinch = {
                    distance: Math.hypot(a.x - b.x, a.y - b.y),
                    midX: (a.x + b.x) / 2,
                    midY: (a.y + b.y) / 2
                };
            } else if (landingPointers.size === 1 && !landingZoomed()
                && !onActions) {
                swipe = { id: event.pointerId, x: event.clientX,
                    y: event.clientY, time: event.timeStamp };
            }
        });
        landingViewport.addEventListener('pointermove', (event) => {
            if (!landingPointers.has(event.pointerId)
                || editorIsOpen() || previewIsOpen()) return;
            const prev = landingPointers.get(event.pointerId);
            landingPointers.set(event.pointerId, { ...prev,
                x: event.clientX, y: event.clientY });
            if (landingPointers.size === 2 && landingPinch) {
                event.preventDefault();
                suppressActionClickUntil = event.timeStamp + 500;
                const [a, b] = [...landingPointers.values()];
                const distance = Math.hypot(a.x - b.x, a.y - b.y);
                const midX = (a.x + b.x) / 2;
                const midY = (a.y + b.y) / 2;
                const rect = landingViewport.getBoundingClientRect();
                if (landingPinch.distance > 0 && distance > 0
                    && landingFitScale > 0) {
                    const maxScale = Math.min(4,
                        Math.max(1, landingFitScale * 4));
                    const scale = Math.max(landingFitScale,
                        Math.min(maxScale,
                            view.scale * distance / landingPinch.distance));
                    view = zoomAt(view, midX - rect.left,
                        midY - rect.top, scale / view.scale);
                }
                view = clampLandingView({ ...view,
                    x: view.x + midX - landingPinch.midX,
                    y: view.y + midY - landingPinch.midY });
                landingPinch = { distance, midX, midY };
                viewTouched = true;
                syncLandingZoom();
                applyView();
            } else if (landingPointers.size === 1 && landingZoomed()) {
                event.preventDefault();
                view = clampLandingView({ ...view,
                    x: view.x + event.clientX - prev.x,
                    y: view.y + event.clientY - prev.y });
                viewTouched = true;
                applyView();
            }
        });
        ['pointerup', 'pointercancel'].forEach((name) =>
            window.addEventListener(name, (event) => {
                if (!landingPointers.has(event.pointerId)) return;
                const wasPinch = !!landingPinch;
                landingPointers.delete(event.pointerId);
                if (landingPointers.size < 2) landingPinch = null;
                if (landingPointers.size === 1) {
                    /* The remaining finger pans from where it is;
                     * it must not jump or turn into a page swipe. */
                    const [id, point] = [...landingPointers.entries()][0];
                    landingPointers.set(id, { ...point,
                        time: event.timeStamp });
                    swipe = null;
                }
                if (wasPinch) {
                    swipe = null;
                    suppressActionClickUntil = event.timeStamp + 500;
                    if (!landingPointers.size && landingFitScale > 0
                        && view.scale <= landingFitScale * 1.02
                        && !editorIsOpen() && !previewIsOpen()) {
                        fitStage();
                    }
                    return;
                }
                if (!swipe || event.pointerId !== swipe.id) return;
                const start = swipe;
                swipe = null;
                if (name !== 'pointerup' || editorIsOpen()
                    || previewIsOpen() || landingZoomed()) return;
                const dx = event.clientX - start.x;
                const dy = event.clientY - start.y;
                if (Math.abs(dx) < 48
                    || Math.abs(dx) < Math.abs(dy) * 1.5
                    || event.timeStamp - start.time > 800) return;
                const total = (state.pages || []).length;
                const next = state.activePage + (dx < 0 ? 1 : -1);
                if (total < 2 || next < 0 || next >= total) return;
                const app = landingApp();
                if (app) app.classList.remove(
                    'is-preview-actions-visible');
                switchPage(next);
            }, true));
        /* A pinch that starts on the center preview buttons
         * must not fire their click when the fingers lift. */
        landingViewport.addEventListener('click', (event) => {
            if (event.timeStamp >= suppressActionClickUntil) return;
            if (event.target.closest
                && event.target.closest('.pkcal-preview-actions')) {
                event.preventDefault();
                event.stopPropagation();
            }
        }, true);
    }
    root.querySelectorAll('[data-pkcal-download-default]').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (btn.disabled) return;
            const original = btn.innerHTML;
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
            btn.innerHTML = '<span class="pkcal-btn__spinner"'
                + ' aria-hidden="true"></span> ' + config.labels.preparing;
            ensureDesignFonts().then(() => new Promise((resolve, reject) => {
                const timer = setTimeout(
                    () => reject(new Error('png timeout')), 30000);
                exportCanvas('png', 2).toBlob((blob) => {
                    clearTimeout(timer);
                    if (!blob) { reject(new Error('png')); return; }
                    saveBlob(blob, fileName('png'));
                    resolve();
                }, 'image/png');
            })).catch(() => setStatus(config.labels.export_failed))
                .then(() => {
                    btn.disabled = false;
                    btn.removeAttribute('aria-busy');
                    btn.innerHTML = original;
                });
        });
    });
    function bindSidebar() {
        root.querySelectorAll('[data-pkcal-side-toggle]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-pkcal-side-toggle');
                const body = root.querySelector(
                    '[data-pkcal-side-body="' + key + '"]');
                if (!body) return;
                body.hidden = !body.hidden;
                btn.setAttribute('aria-expanded',
                    body.hidden ? 'false' : 'true');
                if (key === 'templates' && !body.hidden) {
                    idle(() => drawGallery());
                }
            });
        });
        const gear = root.querySelector('[data-pkcal-settings-gear]');
        const panel = root.querySelector('[data-pkcal-settings-panel]');
        if (gear && panel) {
            gear.addEventListener('click', () => {
                panel.hidden = !panel.hidden;
                gear.setAttribute('aria-expanded',
                    panel.hidden ? 'false' : 'true');
            });
            panel.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') {
                    panel.hidden = true;
                    gear.setAttribute('aria-expanded', 'false');
                    gear.focus({ preventScroll: true });
                }
            });
        }
        const downloadBox = root.querySelector('[data-pkcal-download]');
        const trigger = root.querySelector('[data-pkcal-download-trigger]');
        const menu = root.querySelector('[data-pkcal-download-menu]');
        if (!downloadBox || !trigger || !menu) return;
        const items = Array.from(menu.querySelectorAll(
            '[data-pkcal-download-format]'));
        /* Picking a menu row only selects the scope for that
         * format and moves the check; nothing downloads until
         * the PDF or PNG pill itself is pressed. */
        function selectDownloadScope(format, scope, save) {
            let label = '';
            items.forEach((item) => {
                if (item.getAttribute('data-pkcal-download-format')
                    !== format) return;
                const selected = item.getAttribute(
                    'data-pkcal-export-scope') === scope;
                item.classList.toggle('is-selected', selected);
                item.setAttribute('aria-checked',
                    selected ? 'true' : 'false');
                if (selected) label = item.textContent.trim();
            });
            const pill = downloadBox.querySelector(
                '[data-pkcal-landing-export="' + format + '"]');
            if (pill) {
                pill.setAttribute('data-pkcal-export-scope', scope);
                if (label) {
                    pill.title = label;
                    pill.setAttribute('aria-label', label);
                }
            }
            if (save) {
                try {
                    const stored = JSON.parse(localStorage.getItem(
                        'pkcal-download-scope') || '{}');
                    stored[format] = scope;
                    localStorage.setItem('pkcal-download-scope',
                        JSON.stringify(stored));
                } catch (error) { /* private mode: session only */ }
            }
        }
        try {
            const stored = JSON.parse(localStorage.getItem(
                'pkcal-download-scope') || '{}');
            ['pdf', 'png'].forEach((format) => {
                if (stored[format] === 'all'
                    || stored[format] === 'current') {
                    selectDownloadScope(format, stored[format], false);
                }
            });
        } catch (error) { /* defaults from markup stand */ }
        function setMenu(open, focusItem) {
            menu.classList.remove('is-up');
            menu.hidden = !open;
            if (open) {
                /* Flip above the button when the menu would run past
                 * the viewport bottom and fits above instead. */
                const rect = menu.getBoundingClientRect();
                const box = downloadBox.getBoundingClientRect();
                if (rect.bottom > window.innerHeight - 8
                    && box.top - rect.height - 6 >= 8) {
                    menu.classList.add('is-up');
                }
            }
            trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
            if (open && focusItem !== undefined && items.length) {
                const selected = items.findIndex((item) =>
                    item.classList.contains('is-selected'));
                const index = focusItem < 0 ? items.length - 1
                    : (selected >= 0 ? selected : focusItem);
                items[index].focus({ preventScroll: true });
            }
        }
        trigger.addEventListener('click', () => setMenu(menu.hidden));
        trigger.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                setMenu(true, event.key === 'ArrowDown' ? 0 : -1);
            } else if (event.key === 'Escape' && !menu.hidden) {
                setMenu(false);
            }
        });
        items.forEach((item, index) => {
            item.addEventListener('click', () => {
                selectDownloadScope(
                    item.getAttribute('data-pkcal-download-format'),
                    item.getAttribute('data-pkcal-export-scope'), true);
                setMenu(false);
                trigger.focus({ preventScroll: true });
            });
            item.addEventListener('keydown', (event) => {
                const next = dropdownNextIndex(index, event.key, items.length);
                if (event.key === 'Escape') {
                    event.preventDefault();
                    setMenu(false);
                    trigger.focus({ preventScroll: true });
                } else if (event.key === 'Tab') {
                    setMenu(false);
                } else if (next !== index) {
                    event.preventDefault();
                    items[next].focus({ preventScroll: true });
                }
            });
        });
        document.addEventListener('click', (event) => {
            if (!menu.hidden && !downloadBox.contains(event.target)) {
                setMenu(false);
            }
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !menu.hidden) setMenu(false);
        });
    }
    /* Every icon button carries a native title tooltip matching
     * its aria-label, including toolbar and page-strip buttons
     * rendered later. Close buttons stay X only. */
    function syncIconTooltips(scope) {
        (scope || root).querySelectorAll(
            'button[aria-label]:not([title])').forEach((btn) => {
            const text = (btn.textContent || '').trim();
            if (text.length <= 2 || btn.querySelector('svg, img')
                || btn.classList.contains('pkcal-icon-btn')) {
                btn.title = btn.getAttribute('aria-label');
            }
        });
    }
    syncIconTooltips(root);
    new MutationObserver((records) => {
        records.forEach((record) => {
            record.addedNodes.forEach((node) => {
                if (node.nodeType !== 1) return;
                if (node.matches && node.matches('button[aria-label]')) {
                    syncIconTooltips(node.parentNode || root);
                } else if (node.querySelectorAll) {
                    syncIconTooltips(node);
                }
            });
        });
    }).observe(root, { childList: true, subtree: true });
    bindSidebar();
    bindPanel();
    bindTemplates();
    bindFontPicker();
    bindEditor();
    bindContextMenu();
    bindStage();
    bindExport();
    bindUploadsPanel();
    /* A shared hash is the landing design: apply it before the
     * first render so the default never paints, and mark the
     * landing as chosen so the editor seeds from it instead of
     * restoring a saved design over it. */
    const initialUrl = parseUrlState(window.location.hash,
        window.location.search);
    urlState = { ...initialUrl };
    if (applyDefaultTemplate) applyDefaultTemplate();
    if (initialUrl.share) {
        landingDirty = true;
        applyShareState(initialUrl, true, true);
        urlState = { ...initialUrl, ...shareStateFromLanding() };
    }
    render();
    window.addEventListener('popstate', onUrlNavigate);
    window.addEventListener('hashchange', onUrlNavigate);
    if (initialUrl.share) writeUrlState(false);
    if (initialUrl.editor || initialUrl.popup) {
        applyUrlState(urlState);
    }
    lastAppliedUrl = window.location.search + window.location.hash;
    requestAnimationFrame(() => requestAnimationFrame(fitStage));
    window.addEventListener('load', () => {
        if (!viewTouched) fitStage();
    }, { once: true });
    /* Gallery previews are below the fold: draw them when idle. */
    idle(() => drawGallery());
}
