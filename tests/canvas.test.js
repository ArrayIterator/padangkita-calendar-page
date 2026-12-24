'use strict';

const assert = require('assert');
const { parseTrace, pickCountry, monthSequence, clampToYears, applyTemplate, geometry, SPECS,
    defaultElements: auditElements, estimateTextEm, fitTitleSize,
    textDrawBox, labelShift,
    pageSnapshot, ensurePages, syncActivePage, loadPageState, applyStyleToPages,
    normalizeOptionDefaults, legendEntries, readableOn, contrastRatio,
    headerSurface, pdfSafeText, holidayNoteGroups, partitionHolidayNotes,
    monthNotesUnderMonths } =
    require('../assets/js/calendar-canvas.js');

assert.strictEqual(parseTrace('fl=1\nloc=ID\n'), 'id');
assert.strictEqual(parseTrace('loc=XX\n'), 'xx');
assert.strictEqual(parseTrace(''), '');
assert.strictEqual(parseTrace(null), '');
assert.strictEqual(pickCountry('us', ['id', 'us'], 'id'), 'us');
assert.strictEqual(pickCountry('gb', ['id', 'us'], 'id'), 'id');
assert.strictEqual(pickCountry('xx', ['id'], 'id'), 'id');
assert.deepStrictEqual(monthSequence(2026, 11, 3), [[2026, 11], [2026, 12], [2027, 1]]);
assert.deepStrictEqual(
    clampToYears({ year: 2030, startMonth: 6, months: 12 }, [2026, 2027]),
    { year: 2027, startMonth: 6, months: 7 });
assert.deepStrictEqual(
    clampToYears({ year: 2020, startMonth: 1, months: 12 }, [2026, 2027]),
    { year: 2026, startMonth: 1, months: 12 });
assert.deepStrictEqual(
    clampToYears({ year: 2027, startMonth: 12, months: 3 }, [2026, 2027]),
    { year: 2027, startMonth: 12, months: 1 });
const applied = applyTemplate(
    { year: 2027, startMonth: 11, months: 1, layout: 'month', country: 'us',
        showHolidayLabel: true,
        colors: { bg: '#fff', accent: '#000' } },
    { id: 'x', settings: { layout: 'twelve-grid', font: 'serif',
        showHolidayLabel: false,
        colors: { accent: '#f00', headerBg: '#123456' } } },
    { 'twelve-grid': 12 }, [2026, 2027]);
assert.strictEqual(applied.showHolidayLabel, undefined,
    'legacy date-label toggle is dropped, never rendered');
assert.strictEqual(applied.layout, 'twelve-grid');
assert.strictEqual(applied.startMonth, 1);
assert.strictEqual(applied.months, 12);
assert.strictEqual(applied.country, 'us');
assert.strictEqual(applied.colors.bg, '#fff');
assert.strictEqual(applied.colors.accent, '#f00');

const base = { year: 2026, startMonth: 1, showHeader: true, headerImage: false,
    showHolidays: true, showList: true, country: 'id', footerText: '' };
Object.keys(SPECS).forEach((layout) => {
    const months = layout === 'descending' ? 2
        : layout.startsWith('twelve') ? 12
        : layout === 'six-months' ? 6
        : layout === 'three-months' ? 3
        : layout === 'two-months' ? 2 : 1;
    const g = geometry({ ...base, layout, months }, 4);
    assert.ok(g.w > 0 && g.h > 0 && Number.isFinite(g.h), layout);
    assert.strictEqual(g.months.length, months, layout);
});
const noHeader = geometry({ ...base, layout: 'month', months: 1, showHeader: false }, 2);
const header = geometry({ ...base, layout: 'month', months: 1 }, 2);
assert.ok(header.h > noHeader.h);



// Every template: header, months, legend, holiday list, and footer
// stay inside the sheet with consistent margins, even with every
// toggle on and long title, subtitle, and footer text.
{
    const { execFileSync } = require('child_process');
    const php = "define('ABSPATH', '/tmp/');"
        + ' function __($t, $d = null) { return $t; }'
        + " require 'inc/Renderer.php';"
        + ' echo json_encode([Padangkita\\CalendarPage\\Renderer::templates(),'
        + ' Padangkita\\CalendarPage\\Renderer::MONTH_COUNTS]);';
    const [templates, monthCounts] = JSON.parse(execFileSync(
        'php', ['-r', php], { cwd: __dirname + '/..' }));
    assert.strictEqual(templates.length, 70, 'template count');
    const holidayCounts = { 'month': 4, 'month-side': 4, 'two-months': 6,
        'three-months': 8, 'six-months': 14, 'twelve-grid': 30,
        'twelve-poster': 30, 'descending': 6 };
    const overlaps = (a, b) => a.x < b.x + b.w - 0.5
        && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5
        && b.y < a.y + a.h - 0.5;
    const navyCorporate = templates.filter((template) =>
        /navy|corporate|company|classic|master|spiral|contact/
            .test(template.id));
    assert.ok(navyCorporate.length >= 12, 'navy corporate templates');
    templates.forEach((template) => {
        [false, true].forEach((adversarial) => {
            const base = { year: 2026, startMonth: 1, months: 12,
                layout: 'twelve-grid', country: 'id', language: 'id',
                showHolidays: true, showList: false, showLegend: true,
                showHeader: true, headerTitle: adversarial
                    ? 'Padangkita Insider Calendar' : 'Padangkita',
                subtitle: adversarial
                    ? 'Hari libur nasional dan cuti bersama resmi pemerintah'
                    : '',
                footerText: adversarial
                    ? 'padangkita.com - printable calendars for home'
                    : '',
                colors: { text: '#111111' }, typography: {} };
            const state = applyTemplate(base,
                JSON.parse(JSON.stringify(template)),
                monthCounts, [2026, 2027],
                { headerTitle: 'Padangkita', subtitle: '' });
            if (adversarial) {
                state.showList = true;
                state.showLegend = true;
                state.showHijri = true;
                state.showJavanese = true;
            }
            const g = geometry(state, holidayCounts[state.layout]);
            const elements = auditElements(state, g);
            const byId = {};
            elements.forEach((el) => { byId[el.id] = el; });
            const tag = template.id + (adversarial ? ' adversarial' : '');
            elements.filter((el) => !el.hidden && el.id !== 'background')
                .forEach((el) => {
                    assert.ok(el.w > 0 && el.h > 0, tag + ' ' + el.id);
                    assert.ok(el.x >= -0.5 && el.y >= -0.5
                        && el.x + el.w <= g.w + 0.5
                        && el.y + el.h <= g.h + 0.5,
                        tag + ' ' + el.id + ' inside sheet');
                });
            [['title', 'subtitle'], ['subtitle', 'calendar'],
                ['calendar', 'list'], ['list', 'footer'],
                ['calendar', 'footer']].forEach(([a, b]) => {
                if (!byId[a].hidden && !byId[b].hidden) {
                    assert.ok(!overlaps(byId[a], byId[b]),
                        tag + ' ' + a + '/' + b + ' overlap');
                }
            });
            assert.ok(Math.abs(byId.calendar.x - g.pad) <= 1,
                tag + ' left margin');
            const bottom = !byId.footer.hidden ? byId.footer
                : !byId.list.hidden ? byId.list : byId.calendar;
            assert.ok(Math.abs(g.h - (bottom.y + bottom.h) - g.pad) <= 2,
                tag + ' bottom margin');
            /* Long title fits its zone: estimated wrapped lines
             * at the drawn size stay inside the title box, and
             * the box stays on the sheet. */
            const drawnTitle = byId.title.fontSize
                * (state.typography.title.size / 100);
            const titleLines = Math.max(1, Math.ceil(
                estimateTextEm(byId.title.text) * drawnTitle
                / byId.title.w));
            assert.ok(byId.title.h + 1 >= drawnTitle * 1.18
                + (titleLines - 1) * drawnTitle * 1.1,
                tag + ' title lines fit box h=' + byId.title.h
                + ' size=' + drawnTitle.toFixed(1)
                + ' lines=' + titleLines);
            assert.ok(byId.title.x >= 0
                && byId.title.x + byId.title.w <= g.w + 0.5,
                tag + ' title box on sheet');
            if (state.layout !== 'month-side') {
                assert.ok(byId.subtitle.y + byId.subtitle.h <= g.headerH - 4,
                    tag + ' subtitle inside header');
                assert.ok(Math.abs(g.w
                    - (byId.calendar.x + byId.calendar.w) - g.pad) <= 2,
                    tag + ' right margin');
            }
            // Month title font fits its band after sheet shrink.
            const monthFont = Math.max(17, g.baseTitleH * 0.62) * 1.12;
            assert.ok(monthFont <= g.titleH * 0.95,
                tag + ' month font ' + monthFont.toFixed(1)
                + ' vs titleH ' + g.titleH.toFixed(1));
            const dayFont = Math.min(30,
                Math.max(13, g.baseCellH * 0.36)) * 1.12;
            assert.ok(dayFont * 1.15 <= g.cellH - 2, tag + ' day font');
            if (state.showList
                && monthNotesUnderMonths(state, g.months.length)) {
                /* Per month notes sit under each month in one
                 * uniform area, never as a list under the sheet. */
                assert.strictEqual(g.listH, 0, tag + ' no bottom list');
                assert.ok(g.monthNoteH >= 40,
                    tag + ' month note height ' + g.monthNoteH);
                assert.ok(byId.list.hidden, tag + ' list element hidden');
            } else if (state.showList) {
                assert.ok(g.listH >= 48, tag + ' list height ' + g.listH);
                assert.ok(g.listScale >= 0.98,
                    tag + ' list scale ' + g.listScale);
                assert.ok(16 * g.listScale * 1.08 >= 16,
                    tag + ' list font readable');
            }
            assert.ok(g.legendH >= 36, tag + ' legend height');
            /* Render visibility audit: title and subtitle sit on
             * the header surface, calendar ink on the sheet. Navy
             * corporate/contact included, no invisible text. */
            const surface = headerSurface(state);
            ['title', 'subtitle'].forEach((id) => {
                assert.ok(contrastRatio(byId[id].color, surface) >= 4.5,
                    tag + ' ' + id + ' visible ' + byId[id].color
                    + ' on ' + surface);
            });
            ['text', 'day', 'friday', 'saturday', 'sunday', 'holiday',
                'joint'].forEach((key) => {
                assert.ok(contrastRatio(
                    readableOn(state.colors[key], state.colors.bg, 4.5),
                    state.colors.bg) >= 4.5,
                    tag + ' ' + key + ' visible on sheet');
            });
            assert.ok(contrastRatio(
                readableOn(state.colors.accent, state.colors.bg, 3),
                state.colors.bg) >= 3, tag + ' accent visible on sheet');
            assert.ok(contrastRatio(
                readableOn(state.colors.text, surface, 3), surface) >= 3,
                tag + ' header year visible');
            if (template.id === 'corporate-navy'
                || template.id === 'contact-navy') {
                assert.strictEqual(byId.title.color, '#ffffff',
                    tag + ' white title on navy header');
                assert.ok(contrastRatio(
                    readableOn(state.colors.accent, '#ffffff', 4.5),
                    '#ffffff') >= 4.5, tag + ' contact text visible');
            }
        });
    });
}


// Title fit and sheet-clamped text drawing.
{
    const fit = fitTitleSize('Padangkita Insider', 524, 64, 100);
    assert.ok(fit.size < 64 && fit.lines === 1,
        'long title shrinks to one line in a narrow zone');
    const long = fitTitleSize(
        'Padangkita Insider Printable Calendar Maker', 524, 64, 160);
    assert.ok(long.size >= 18
        && long.size * 1.18 + (long.lines - 1) * long.size * 1.1 <= 160,
        'very long title wraps inside the header height');
    assert.deepStrictEqual(
        textDrawBox({ x: 900, y: 10, w: 500, h: 80 }, { w: 1000, h: 700 }),
        { x: 900, y: 10, w: 100, h: 80 },
        'title box past the right edge wraps in the visible part');
    assert.strictEqual(
        textDrawBox({ x: 1200, y: 10, w: 200, h: 80 },
            { w: 1000, h: 700 }),
        null, 'fully off-sheet text paints nothing');
    assert.strictEqual(labelShift(
        { left: -30, right: 90 }, { left: 8, right: 382 }), 38,
        'section label shifted in from the left edge');
    assert.strictEqual(labelShift(
        { left: 320, right: 430 }, { left: 8, right: 382 }), -48,
        'section label shifted in from the right edge');
    assert.strictEqual(labelShift(
        { left: 40, right: 160 }, { left: 8, right: 382 }), 0,
        'section label inside bounds does not move');
    assert.deepStrictEqual(
        textDrawBox({ x: -40, y: -10, w: 300, h: 90 },
            { w: 1000, h: 700 }),
        { x: 0, y: 0, w: 260, h: 80 },
        'title box past the left/top edge clamps to the sheet');
}

// Editor element model.
const { defaultElements, hitTest, moveElement, resizeElement, compressPlan,
    formatBytes, createDesignStore } = require('../assets/js/calendar-canvas.js');
const editorState = { ...base, layout: 'month', months: 1, headerTitle: 'Kalender',
    subtitle: 'Sub', footerText: '', colors: { text: '#202b3c' } };
const eg = geometry(editorState, 2);
const elements = defaultElements(editorState, eg);
assert.deepStrictEqual(elements.map((el) => el.id),
    ['headerImage', 'calendar', 'list', 'title', 'subtitle', 'year', 'footer'],
    'global background is not an element');
assert.deepStrictEqual(elements.map((el) => el.sectionId),
    ['header', 'calendar', 'holidays', 'header', 'header', 'header', 'footer'],
    'core parts carry their section');
assert.strictEqual(hitTest(elements, elements[3].x + 10, elements[3].y + 10).id, 'title');
const yearEl = elements.find((el) => el.id === 'year');
assert.strictEqual(yearEl.type, 'year', 'year is its own element');
assert.strictEqual(yearEl.text, String(editorState.year), 'year text follows state');
assert.ok(yearEl.fontSize > 20 && yearEl.w > 80, 'year sized for editing');
assert.strictEqual(hitTest(elements, 2, 2).id, 'headerImage',
    'header flush edge-to-edge covers top corner');
assert.deepStrictEqual([elements[0].x, elements[0].y, elements[0].w],
    [0, 0, eg.w], 'header default full width edge-to-edge');
const moved = moveElement({ ...elements[3] }, 10000, 0, eg);
assert.ok(moved.x <= eg.w && moved.dirty);
const resized = resizeElement({ x: 0, y: 0, w: 200, h: 100 }, 'se', 50, 10, true);
assert.deepStrictEqual([resized.w, resized.h], [250, 125]);
const resizedWest = resizeElement({ x: 100, y: 0, w: 200, h: 100 }, 'w', 40, 0, false);
assert.deepStrictEqual([resizedWest.x, resizedWest.w], [140, 160]);
assert.deepStrictEqual(compressPlan(4000, 3000), { width: 1920, height: 1440, scaled: true });
assert.deepStrictEqual(compressPlan(800, 600), { width: 800, height: 600, scaled: false });
assert.strictEqual(formatBytes(1536), '1.5 KB');

// IndexedDB wrapper against a minimal stub.
const fakeData = {};
const fakeStore = {
    get: (key) => fakeRequest(fakeData[key]),
    put: (value, key) => { fakeData[key] = value; return fakeRequest(key); },
    delete: (key) => { delete fakeData[key]; return fakeRequest(undefined); }
};
function fakeRequest(result) {
    const request = { result };
    setImmediate(() => request.onsuccess && request.onsuccess());
    return request;
}
const fakeIdb = {
    open: () => {
        const request = { result: {
            createObjectStore: () => {},
            transaction: () => ({ objectStore: () => fakeStore })
        } };
        setImmediate(() => {
            if (request.onupgradeneeded) request.onupgradeneeded();
            request.onsuccess();
        });
        return request;
    }
};
const designStore = createDesignStore(fakeIdb);
designStore.put('current', { state: { layout: 'month' } })
    .then(() => designStore.get('current'))
    .then((saved) => {
        assert.strictEqual(saved.state.layout, 'month');
        return designStore.remove('current');
    })
    .then(() => designStore.get('current'))
    .then((saved) => assert.strictEqual(saved, undefined))
    .catch((error) => { console.error(error); process.exit(1); });

const { javaneseDate, javaneseYearLength } =
    require('../assets/js/calendar-canvas.js');
// Anchors: 1 Suro 1959 Dal, 1 Suro 1960 Be, proclamation day
// 9 Poso 1876 Jumat Legi, and the 1633 epoch itself.
assert.deepStrictEqual(javaneseDate(2025, 6, 27),
    { day: 1, month: 1, monthName: 'Suro', year: 1959, pasaran: 'Kliwon' });
assert.deepStrictEqual(javaneseDate(2026, 6, 17),
    { day: 1, month: 1, monthName: 'Suro', year: 1960, pasaran: 'Kliwon' });
assert.deepStrictEqual(javaneseDate(1945, 8, 17),
    { day: 9, month: 9, monthName: 'Poso', year: 1876, pasaran: 'Legi' });
assert.deepStrictEqual(javaneseDate(1633, 7, 8),
    { day: 1, month: 1, monthName: 'Suro', year: 1555, pasaran: 'Legi' });
assert.strictEqual(javaneseDate(2026, 12, 22).pasaran, 'Pon');
assert.strictEqual(javaneseYearLength(1959), 355);
assert.strictEqual(javaneseYearLength(1960), 354);
assert.strictEqual(javaneseYearLength(1986), 354);
const { dropdownPlacement } = require('../assets/js/calendar-canvas.js');
{
    const fixed = normalizeOptionDefaults(
        { colors: { holiday: '#d92323', joint: '#D92323' } });
    assert.strictEqual(fixed.colors.joint, '#b45309');
    const entries = legendEntries(
        { id: { id: 'Hari libur nasional', joint: 'Cuti bersama' } },
        'id', 'id', fixed.colors, {});
    assert.strictEqual(entries[0][0], '#d92323');
    assert.strictEqual(entries[1][0], '#b45309');
}
{
    const below = dropdownPlacement({ top: 70, bottom: 118 }, 348, 1280, 800);
    assert.strictEqual(below.up, false);
    assert.strictEqual(below.top, 124);
    assert.strictEqual(below.height, 340);
    const above = dropdownPlacement({ top: 700, bottom: 748 }, 348, 1280, 800);
    assert.strictEqual(above.up, true);
    assert.ok(above.top >= 8 && above.top + above.height <= 694);
    const tiny = dropdownPlacement({ top: 90, bottom: 138 }, 348, 360, 320);
    assert.ok(tiny.top >= 8 && tiny.top + tiny.height <= 312);
    assert.ok(tiny.height >= 96);
}
const { fitView, zoomAt, dragDelta, createInlineEdit, inlineEditInput,
    inlineEditCommit, inlineEditCancel } = require('../assets/js/calendar-canvas.js');
const fitted = fitView(1048, 848, 1000, 800);
assert.strictEqual(fitted.scale, 1);
assert.deepStrictEqual([fitted.x, fitted.y], [24, 24]);
const zoomed = zoomAt(fitted, 524, 424, 2);
assert.strictEqual(zoomed.scale, 2);
assert.strictEqual(zoomed.x, 524 - (524 - 24) * 2);
assert.strictEqual(zoomAt(fitted, 0, 0, 100).scale, 4);


// Font picker pure logic.
const { parseFontValue, googleFontUrl, fontStack, validateCustomFont,
    customFontDisplayName, CUSTOM_FONT_MAX_BYTES } =
    require('../assets/js/calendar-canvas.js');
assert.deepStrictEqual(parseFontValue('g:Playfair Display'),
    { kind: 'google', family: 'Playfair Display' });
assert.deepStrictEqual(parseFontValue('c:abc123'), { kind: 'custom', id: 'abc123' });
assert.deepStrictEqual(parseFontValue('serif'), { kind: 'system', key: 'serif' });
assert.deepStrictEqual(parseFontValue(''), { kind: 'system', key: 'sans' });
assert.strictEqual(googleFontUrl('Plus Jakarta Sans', [400, 700]),
    'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;700&display=swap');
assert.strictEqual(googleFontUrl('Bebas Neue', [400]),
    'https://fonts.googleapis.com/css2?family=Bebas+Neue:wght@400&display=swap');
const sysFonts = { sans: 'Arial, sans-serif', serif: 'Georgia, serif' };
assert.strictEqual(fontStack('g:Inter', sysFonts, []), '"Inter", Arial, sans-serif');
assert.strictEqual(fontStack('serif', sysFonts, []), 'Georgia, serif');
assert.strictEqual(fontStack('unknown', sysFonts, []), 'Arial, sans-serif');
assert.strictEqual(fontStack('c:x1', sysFonts, [{ id: 'x1', name: 'Mine' }]),
    '"PkcalCustom-x1", Arial, sans-serif');
assert.strictEqual(fontStack('c:gone', sysFonts, []), 'Arial, sans-serif');
assert.deepStrictEqual(validateCustomFont('MyFont.woff2', 1024), { ok: true, error: '' });
assert.deepStrictEqual(validateCustomFont('MyFont.TTF', 1024), { ok: true, error: '' });
assert.deepStrictEqual(validateCustomFont('evil.exe', 1024), { ok: false, error: 'type' });
assert.deepStrictEqual(validateCustomFont('big.otf', CUSTOM_FONT_MAX_BYTES + 1),
    { ok: false, error: 'size' });
assert.deepStrictEqual(validateCustomFont('empty.woff', 0), { ok: false, error: 'type' });
assert.strictEqual(customFontDisplayName('Plus-Jakarta_Sans-Bold.woff2'),
    'Plus Jakarta Sans Bold');
assert.strictEqual(customFontDisplayName('.woff2'), 'Custom font');


// 0.5.2 stage fit: centered both axes, topbar inset, no overflow.
const fitLand = fitView(1440, 900, 1600, 900, 84);
assert.ok(Math.abs((fitLand.x + 1600 * fitLand.scale / 2) - 720) < 0.001);
assert.ok(Math.abs((fitLand.y + 900 * fitLand.scale / 2) - (84 + (900 - 84) / 2)) < 0.001);
assert.ok(fitLand.x >= 20 && fitLand.y >= 84);
assert.ok(fitLand.x + 1600 * fitLand.scale <= 1440 - 20);
assert.ok(fitLand.y + 900 * fitLand.scale <= 900 - 20);
const fitPort = fitView(800, 1000, 900, 1400, 84);
assert.ok(Math.abs((fitPort.x + 900 * fitPort.scale / 2) - 400) < 0.001);
assert.ok(fitPort.y >= 84 && fitPort.y + 1400 * fitPort.scale <= 1000 - 20);
const fitNoInset = fitView(1048, 848, 1000, 800);
assert.deepStrictEqual([fitNoInset.x, fitNoInset.y], [24, 24]);
// Narrow screens fit with slim padding so the sheet uses the width.
const fitPhone = fitView(390, 844, 1600, 1280, 70, 212, 84, 12);
assert.ok(Math.abs(fitPhone.scale - (390 - 84 - 12 - 16) / 1600) < 0.0001);
assert.ok(fitPhone.x >= 84 && fitPhone.x + 1600 * fitPhone.scale <= 390 - 12);

// Header title/subtitle never overlap, every layout.
Object.keys(SPECS).forEach((layout) => {
    const months = layout === 'descending' ? 2
        : layout.startsWith('twelve') ? 12
        : layout === 'six-months' ? 6
        : layout === 'three-months' ? 3
        : layout === 'two-months' ? 2 : 1;
    [false, true].forEach((headerImage) => {
        const st = { ...editorState, layout, months, headerImage };
        const els = defaultElements(st, geometry(st, 4));
        const title = els.find((el) => el.id === 'title');
        const sub = els.find((el) => el.id === 'subtitle');
        const head = els.find((el) => el.id === 'headerImage');
        assert.ok(sub.y >= title.y + title.fontSize + 10
            && sub.y <= title.y + title.fontSize + 18,
            layout + ' subtitle just below title baseline');
        assert.ok(sub.y + sub.h <= head.y + head.h + 1,
            layout + ' subtitle inside header');
        assert.ok(title.y >= head.y + 30, layout + ' title below accent bar');
    });
});

// Drag delta at any zoom, click vs drag threshold.
assert.deepStrictEqual(dragDelta(100, 100, 150, 80, 0.5),
    { dx: 100, dy: -40, moved: true });
assert.deepStrictEqual(dragDelta(100, 100, 102, 101, 2),
    { dx: 1, dy: 0.5, moved: false });
const dragTitle = { ...elements[4] };
const beforeDrag = { x: dragTitle.x, y: dragTitle.y };
const dd = dragDelta(0, 0, 60, 30, 0.5);
moveElement(dragTitle, dd.dx, dd.dy, eg);
assert.strictEqual(dragTitle.x, beforeDrag.x + 120);
assert.strictEqual(dragTitle.y, beforeDrag.y + 60);

// Inline edit session commit/cancel.
const session = createInlineEdit('Kalender');
assert.strictEqual(inlineEditInput(session, 'Kalender 2027'), 'Kalender 2027');
assert.strictEqual(inlineEditCommit(session), 'Kalender 2027');
const cancelled = createInlineEdit('Asli');
inlineEditInput(cancelled, 'Berubah');
assert.strictEqual(inlineEditCancel(cancelled), 'Asli');


// 0.5.3 Google Fonts fetch/search pure logic.
const { normalizeGoogleFamily, googleFontFetchUrl, filterGoogleFonts,
    normalizeHex, hexToHsl, hslToHex, dropdownNextIndex } =
    require('../assets/js/calendar-canvas.js');
assert.strictEqual(normalizeGoogleFamily('  plus   jakarta sans '),
    'Plus Jakarta Sans');
assert.strictEqual(normalizeGoogleFamily('PT Serif'), 'PT Serif');
assert.strictEqual(normalizeGoogleFamily('"Inter"'), 'Inter');
assert.strictEqual(normalizeGoogleFamily(''), '');
assert.strictEqual(normalizeGoogleFamily('evil;family'), '');
assert.strictEqual(normalizeGoogleFamily('a'.repeat(61)), '');
assert.strictEqual(googleFontFetchUrl('Plus Jakarta Sans'),
    'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans&display=swap');
const fontSpecs = [
    { family: 'Inter', category: 'sans' },
    { family: 'Lora', category: 'serif' },
    { family: 'Inter Tight', category: 'sans' },
];
assert.deepStrictEqual(filterGoogleFonts(fontSpecs, 'inter', 'all')
    .map((spec) => spec.family), ['Inter', 'Inter Tight']);
assert.deepStrictEqual(filterGoogleFonts(fontSpecs, '', 'serif')
    .map((spec) => spec.family), ['Lora']);
assert.deepStrictEqual(filterGoogleFonts(fontSpecs, 'lora', 'sans'), []);

// Custom color popover conversions.
assert.strictEqual(normalizeHex('#F4B942'), '#f4b942');
assert.strictEqual(normalizeHex('abc'), '#aabbcc');
assert.strictEqual(normalizeHex('#12'), '');
assert.strictEqual(normalizeHex('zzzzzz'), '');
assert.deepStrictEqual(hexToHsl('#ff0000'), { h: 0, s: 100, l: 50 });
assert.strictEqual(hslToHex(0, 100, 50), '#ff0000');
assert.strictEqual(hslToHex(120, 100, 25), '#008000');
['#052962', '#f4b942', '#15803d', '#ffffff', '#000000'].forEach((hex) => {
    const hsl = hexToHsl(hex);
    const back = hexToHsl(hslToHex(hsl.h, hsl.s, hsl.l));
    assert.ok(Math.abs(back.l - hsl.l) <= 1, hex + ' lightness roundtrip');
});

// Custom dropdown keyboard movement wraps and jumps.
assert.strictEqual(dropdownNextIndex(0, 'ArrowDown', 3), 1);
assert.strictEqual(dropdownNextIndex(2, 'ArrowDown', 3), 0);
assert.strictEqual(dropdownNextIndex(0, 'ArrowUp', 3), 2);
assert.strictEqual(dropdownNextIndex(-1, 'ArrowDown', 3), 0);
assert.strictEqual(dropdownNextIndex(1, 'Home', 3), 0);
assert.strictEqual(dropdownNextIndex(1, 'End', 3), 2);
assert.strictEqual(dropdownNextIndex(1, 'ArrowDown', 0), -1);

// 0.5.4 fit with WP admin bar (32px) + topbar inset: fully visible.
const { clampView } = require('../assets/js/calendar-canvas.js');
[32, 46].forEach((adminBar) => {
    const shellH = 900 - adminBar;
    const fit = fitView(1440, shellH, 1600, 1200, 84);
    assert.ok(fit.y >= 84, 'below topbar, admin bar ' + adminBar);
    assert.ok(fit.y + 1200 * fit.scale <= shellH - 20,
        'bottom inside shell, admin bar ' + adminBar);
    assert.ok(Math.abs((fit.y + 1200 * fit.scale / 2)
        - (84 + (shellH - 84) / 2)) < 0.001, 'centered, admin bar ' + adminBar);
});
const fitBottom = fitView(1440, 900, 1600, 1200, 84, 32);
assert.ok(fitBottom.y + 1200 * fitBottom.scale <= 900 - 32 - 20);
assert.ok(Math.abs((fitBottom.y + 1200 * fitBottom.scale / 2)
    - (84 + (900 - 84 - 32) / 2)) < 0.001);

// Pan clamp keeps the design reachable on stage at any zoom.
assert.deepStrictEqual(clampView({ scale: 0.5, x: 0, y: 99999 },
    1440, 868, 1600, 1200), { scale: 0.5, x: 0, y: 788 });
assert.deepStrictEqual(clampView({ scale: 0.5, x: -99999, y: -99999 },
    1440, 868, 1600, 1200), { scale: 0.5, x: -720, y: -520 });
assert.deepStrictEqual(clampView({ scale: 2, x: 100, y: 100 },
    1440, 868, 1600, 1200), { scale: 2, x: 100, y: 100 });

// Empty image elements never persist; stale subtitle migrates clear.
const { pruneEmptyImages, fixSubtitleGap } =
    require('../assets/js/calendar-canvas.js');
const mixed = [
    { id: 'background', type: 'background' },
    { id: 'image-1', type: 'image' },
    { id: 'image-2', type: 'image' },
    { id: 'text-1', type: 'text' }
];
assert.deepStrictEqual(
    pruneEmptyImages(mixed, { 'image-2': { blob: 1 } }).map((el) => el.id),
    ['image-2', 'text-1'],
    'legacy background element stripped on save');
assert.deepStrictEqual(
    pruneEmptyImages(mixed, []).map((el) => el.id),
    ['text-1']);
const stale = [
    { id: 'title', type: 'title', y: 106, fontSize: 64 },
    { id: 'subtitle', type: 'subtitle', y: 172, fontSize: 20 }
];
fixSubtitleGap(stale);
assert.strictEqual(stale[1].y, 106 + 64 + 18);
const subtitleCapTop = stale[1].y + stale[1].fontSize * 0.3;
const titleDescender = stale[0].y + stale[0].fontSize * 1.26;
assert.ok(subtitleCapTop - titleDescender >= 6
    && subtitleCapTop - titleDescender <= 14,
    'subtitle sits just below title descenders');
const roomy = [
    { id: 'title', type: 'title', y: 56, fontSize: 64 },
    { id: 'subtitle', type: 'subtitle', y: 220, fontSize: 20 }
];
fixSubtitleGap(roomy);
assert.strictEqual(roomy[1].y, 220);

// Layout background presets, patterns, transparent export plan.
const { normalizeBg, applyBgPreset, bgPaintPlan } =
    require('../assets/js/calendar-canvas.js');
const bgState = { colors: { bg: '#ffffff', text: '#202b3c' } };
assert.deepStrictEqual(normalizeBg(bgState),
    { mode: 'color', pattern: 'plain', color: '#ffffff',
        patternColor: '#d7e0ec' });
applyBgPreset(bgState, 'dark');
assert.strictEqual(bgState.colors.bg, '#111827');
assert.strictEqual(bgState.colors.text, '#f8fafc');
applyBgPreset(bgState, 'transparent');
assert.strictEqual(bgState.bgMode, 'transparent');
bgState.bgPattern = 'dots';
assert.deepStrictEqual(bgPaintPlan(bgState, 'editor'),
    { fill: null, checkerIndicator: true, pattern: 'dots',
        patternColor: '#334155', transparent: true });
assert.strictEqual(bgPaintPlan(bgState, 'png').fill, null);
assert.strictEqual(bgPaintPlan(bgState, 'png').checkerIndicator, false);
assert.strictEqual(bgPaintPlan(bgState, 'pdf').fill, '#ffffff');
bgState.bgPattern = 'checker';
assert.strictEqual(bgPaintPlan(bgState, 'png').pattern, 'plain',
    'editor checker indicator never exports as design pattern');
applyBgPreset(bgState, 'light');
assert.strictEqual(bgState.bgMode, 'color');
assert.strictEqual(bgPaintPlan(bgState, 'png').pattern, 'plain',
    'checkerboard is indicator only, never a design pattern');
assert.strictEqual(bgPaintPlan(bgState, 'editor').checkerIndicator, false);
assert.strictEqual(normalizeBg({ bgMode: 'x', bgPattern: 'x' }).pattern,
    'plain');

// Free images and layer order: real elements only, the global
// background has no layer and legacy rows are stripped.
const { normalizeLayerOrder, moveLayerOrder, nextLayerZ,
    newImageElement } = require('../assets/js/calendar-canvas.js');
function layerFixture() {
    return [
        { id: 'background', type: 'background', z: 0 },
        { id: 'headerImage', type: 'headerImage', z: 1 },
        { id: 'calendar', type: 'calendar', z: 2 },
        { id: 'title', type: 'title', z: 3 },
        { id: 'image-1', type: 'image', z: 4 },
        { id: 'image-2', type: 'image', z: 5 }
    ];
}
const order = (els) => [...els].sort((a, b) => a.z - b.z)
    .map((el) => el.id).join(',');
let els = layerFixture();
assert.strictEqual(moveLayerOrder(els, 'background', 'front'), false,
    'background is not a layer');
assert.strictEqual(moveLayerOrder(els, 'image-2', 'back'), true);
normalizeLayerOrder(els);
assert.strictEqual(order(els),
    'image-2,headerImage,calendar,title,image-1',
    'send to back lands behind header/calendar/text, no background row');
assert.strictEqual(els.find((el) => el.id === 'image-2').z, 0);
assert.strictEqual(moveLayerOrder(els, 'image-2', 'backward'), false);
assert.strictEqual(moveLayerOrder(els, 'image-2', 'forward'), true);
assert.strictEqual(order(els),
    'headerImage,image-2,calendar,title,image-1');
assert.strictEqual(moveLayerOrder(els, 'image-2', 'front'), true);
assert.strictEqual(order(els),
    'headerImage,calendar,title,image-1,image-2');
assert.strictEqual(moveLayerOrder(els, 'image-2', 'front'), false);
assert.strictEqual(moveLayerOrder(els, 'calendar', 'back'), true);
assert.strictEqual(order(els).split(',')[0], 'calendar',
    'calendar can go behind images');
els = layerFixture();
els[1].z = 99;
normalizeLayerOrder(els);
assert.strictEqual(order(els),
    'calendar,title,image-1,image-2,headerImage',
    'normalize strips background and renumbers real elements');
assert.deepStrictEqual(els.map((el) => el.z), [0, 1, 2, 3, 4]);
assert.strictEqual(nextLayerZ(els), 5);
const imgEl = newImageElement('image-x', { w: 1440, h: 1000 },
    1600, 800, { x: 720, y: 500 }, 2);
assert.strictEqual(imgEl.type, 'image');
assert.ok(Math.abs(imgEl.w / imgEl.h - 2) < 0.02, 'aspect kept');
assert.ok(imgEl.w <= 420 && imgEl.h <= 420);
assert.strictEqual(imgEl.x, Math.round(720 - imgEl.w / 2 + 56),
    'cascade offset at drop point');
const tall = newImageElement('image-y', { w: 900, h: 900 },
    400, 1600, null, 0);
assert.ok(tall.h <= 405 && tall.w < tall.h);
console.log('CANVAS TESTS PASSED');


// 0.6.0 typography + design size geometry scaling.
const { normalizeTypography, typoFor, typoSize, normalizeDesignSize,
    SIZE_PRESETS } = require('../assets/js/calendar-canvas.js');
const typo = normalizeTypography({ holiday: { size: 999, bold: true },
    day: { size: 10, letterSpacing: 99 } });
assert.strictEqual(typo.holiday.size, 220);
assert.strictEqual(typo.holiday.bold, true);
assert.strictEqual(typo.day.size, 50);
assert.strictEqual(typo.day.letterSpacing, 14);
assert.strictEqual(typo.title.bold, true);
assert.strictEqual(typoSize(20, { size: 150 }), 30);
assert.strictEqual(typoFor({}, 'holiday').size, 100);
const geoBase = geometry({ ...base, layout: 'six-months', months: 6 }, 8);
const geoBigHoliday = geometry({ ...base, layout: 'six-months', months: 6,
    typography: { holiday: { size: 200 }, day: { size: 150 },
        month: { size: 150 }, list: { size: 150 } } }, 8);
assert.ok(geoBigHoliday.cellH > geoBase.cellH, 'holiday size grows cells');
assert.ok(geoBigHoliday.titleH > geoBase.titleH, 'month size grows title row');
assert.ok(geoBigHoliday.h > geoBase.h, 'typography grows design height');
assert.deepStrictEqual(normalizeDesignSize({ sizePreset: 'a4-portrait' }),
    { preset: 'a4-portrait', width: 1240, height: 1754 });
assert.deepStrictEqual(SIZE_PRESETS.square, [1080, 1080]);
const geoA4 = geometry({ ...base, layout: 'month', months: 1,
    sizePreset: 'a4-portrait' }, 4);
assert.deepStrictEqual([geoA4.w, geoA4.h], [1240, 1754]);
const geoCustom = geometry({ ...base, layout: 'month', months: 1,
    sizePreset: 'custom', designWidth: 1080, designHeight: 1080 }, 4);
assert.deepStrictEqual([geoCustom.w, geoCustom.h], [1080, 1080]);
const geoStory = geometry({ ...base, layout: 'month', months: 1,
    sizePreset: 'story' }, 4);
assert.deepStrictEqual([geoStory.w, geoStory.h], [1080, 1920]);
const appliedTypo = applyTemplate(
    { year: 2026, startMonth: 1, months: 1, layout: 'month', colors: {} },
    { settings: { layout: 'month', typography: { holiday: { size: 130 } } } },
    { month: 1 }, [2026, 2027]);
assert.strictEqual(appliedTypo.typography.holiday.size, 130);
assert.strictEqual(appliedTypo.typography.title.size, 100);

// 0.6.2 drag isolation: only the dragged element moves, the pinned
// background never moves, pan is empty stage / Space / middle only.
const { pointerDragAction } = require('../assets/js/calendar-canvas.js');
assert.strictEqual(pointerDragAction(0, false, 'image'), 'element');
assert.strictEqual(pointerDragAction(0, false, 'background'), 'none',
    'background has no element press');
assert.strictEqual(pointerDragAction(0, false, null), 'pan');
assert.strictEqual(pointerDragAction(0, true, 'image'), 'pan');
assert.strictEqual(pointerDragAction(1, false, 'image'), 'pan');
assert.strictEqual(pointerDragAction(2, false, 'image'), 'none');

// Touch one-finger drag scrolls the zoomed stage: unselected
// elements and viewport-sized selected sections pan, a selected
// element that fits the screen still moves, handles always edit.
const { touchDragAction } = require('../assets/js/calendar-canvas.js');
assert.strictEqual(touchDragAction(false, false, false), 'pan');
assert.strictEqual(touchDragAction(false, true, false), 'pan');
assert.strictEqual(touchDragAction(true, true, false), 'pan',
    'selected section larger than viewport scrolls, never moves');
assert.strictEqual(touchDragAction(true, false, false), 'element');
assert.strictEqual(touchDragAction(true, true, true), 'element',
    'resize/rotate handles still edit at any zoom');
assert.strictEqual(touchDragAction(false, false, true), 'element');
const isoEls = [
    { id: 'background', type: 'background', x: 0, y: 0, w: 1440, h: 1000, z: 0 },
    { id: 'calendar', type: 'calendar', x: 50, y: 300, w: 1340, h: 600, z: 1 },
    { id: 'image-1', type: 'image', x: 400, y: 200, w: 500, h: 700, z: 2 },
];
const isoBefore = JSON.parse(JSON.stringify(isoEls));
moveElement(isoEls[2], 120, 260, { w: 1440, h: 1000 });
assert.strictEqual(isoEls[2].x, isoBefore[2].x + 120);
assert.strictEqual(isoEls[2].y, isoBefore[2].y + 260);
assert.deepStrictEqual(isoEls[0], isoBefore[0], 'background untouched by image drag');
assert.deepStrictEqual(isoEls[1], isoBefore[1], 'calendar untouched by image drag');
moveElement(isoEls[0], 300, 300, { w: 1440, h: 1000 });
assert.deepStrictEqual([isoEls[0].x, isoEls[0].y], [0, 0],
    'background cannot be moved');
resizeElement(isoEls[0], 'se', 300, 300, false);
assert.deepStrictEqual([isoEls[0].w, isoEls[0].h], [1440, 1000],
    'background cannot be resized');

// 0.6.5 sheet bounds: default and template compositions always fit
// the sheet completely, including exact/custom sizes. A saved core
// composition from a larger sheet is repaired, never clipped.
const { elementInsideSheet, fitElementToSheet, repairCoreElements } =
    require('../assets/js/calendar-canvas.js');
const boundsLayouts = { month: 1, 'month-side': 1, 'two-months': 2,
    'three-months': 3, 'six-months': 6, 'twelve-grid': 12,
    'twelve-poster': 12, descending: 2 };
const boundsSizes = [{},
    { sizePreset: 'custom', designWidth: 900, designHeight: 1024 },
    { sizePreset: 'custom', designWidth: 320, designHeight: 320 },
    { sizePreset: 'square' }, { sizePreset: 'a4-portrait' },
    { sizePreset: 'a4-landscape' }, { sizePreset: 'story' }];
Object.entries(boundsLayouts).forEach(([layout, months]) => {
    boundsSizes.forEach((size) => {
        [0, 4, 25, 60].forEach((holidayCount) => {
            [undefined, { title: { size: 220 }, subtitle: { size: 220 },
                month: { size: 220 }, weekday: { size: 220 },
                day: { size: 220 }, holiday: { size: 220 },
                list: { size: 220 }, footer: { size: 220 } }]
                .forEach((typography) => {
                    const st = { layout, months, year: 2027, startMonth: 2,
                        showHeader: true, showHolidays: true, showList: true,
                        country: 'id', footerText: 'Footer',
                        headerTitle: 'Kalender', subtitle: 'Sub',
                        colors: { text: '#111111' }, typography, ...size };
                    const g = geometry(st, holidayCount);
                    const els = defaultElements(st, g);
                    els.filter((el) => !el.hidden).forEach((el) => {
                        assert.ok(elementInsideSheet(el, g),
                            layout + ' ' + (size.sizePreset || 'auto')
                            + ' ' + el.id + ' inside ' + g.w + 'x' + g.h);
                    });
                    const head = els.find((el) => el.id === 'headerImage');
                    const sub = els.find((el) => el.id === 'subtitle');
                    assert.ok(sub.y + sub.h <= head.y + head.h + 1,
                        layout + ' subtitle inside header');
                });
        });
    });
});
const templateSized = applyTemplate(
    { year: 2027, startMonth: 2, months: 1, layout: 'month', colors: {},
        sizePreset: 'custom', designWidth: 900, designHeight: 1024,
        blank: true },
    { settings: { layout: 'month' } }, { month: 1 }, [2026, 2027]);
assert.deepStrictEqual(
    [templateSized.sizePreset, templateSized.designWidth,
        templateSized.designHeight, templateSized.blank],
    ['custom', 1754, 2480, false],
    'template fixed A3 wall sheet, no dynamic height');
assert.strictEqual(templateSized.printSize, 'a3');
assert.strictEqual(geometry(templateSized, 0).h, 2480);
assert.strictEqual(geometry(templateSized, 30).h, 2480,
    'sheet height identical whatever the holiday count');
const shotState = { ...editorState, layout: 'month', months: 1,
    sizePreset: 'custom', designWidth: 900, designHeight: 1024 };
const shotGeometry = geometry(shotState, 2);
const shotDefaults = defaultElements(shotState, shotGeometry);
const brokenCore = shotDefaults.map((el) => ({ ...el, dirty: true }));
Object.assign(brokenCore.find((el) => el.id === 'headerImage'),
    { x: 32, y: 32, w: 836, h: 340 });
Object.assign(brokenCore.find((el) => el.id === 'calendar'),
    { x: 32, y: 660, w: 2100, h: 1500 });
Object.assign(brokenCore.find((el) => el.id === 'title'),
    { color: '#f4b942', font: 'g:Lobster' });
const repairedCore = repairCoreElements(brokenCore, shotDefaults,
    shotGeometry);
repairedCore.filter((el) => !el.hidden).forEach((el) => {
    assert.ok(elementInsideSheet(el, shotGeometry),
        'repaired ' + el.id + ' inside sheet');
});
assert.strictEqual(repairedCore.find((el) => el.id === 'title').color,
    '#f4b942', 'repair keeps visitor styling');
assert.strictEqual(repairedCore.find((el) => el.id === 'calendar').w,
    shotDefaults.find((el) => el.id === 'calendar').w,
    'clipped calendar restored to complete default width');
const placedCore = shotDefaults.map((el) => ({ ...el, dirty: true,
    sheetW: shotGeometry.w, sheetH: shotGeometry.h }));
Object.assign(placedCore.find((el) => el.id === 'calendar'),
    { x: -80, y: 700, w: 1100, h: 420, text: 'Heading',
        font: 'g:Lobster', color: '#123456' });
const keptCore = repairCoreElements(placedCore, shotDefaults,
    shotGeometry);
assert.deepStrictEqual(
    [keptCore.find((el) => el.id === 'calendar').x,
        keptCore.find((el) => el.id === 'calendar').w],
    [-80, 1100], 'user placement kept even outside sheet');
const scaledCore = repairCoreElements(placedCore, shotDefaults,
    { ...shotGeometry, w: shotGeometry.w * 2, h: shotGeometry.h * 2 });
assert.strictEqual(scaledCore.find((el) => el.id === 'calendar').w,
    2200, 'placement scales with sheet, never reset');
const freeYearCore = shotDefaults.map((el) => ({ ...el }));
Object.assign(freeYearCore.find((el) => el.id === 'year'),
    { text: 'My Year', customText: true, dirty: false });
const keptYear = repairCoreElements(freeYearCore, shotDefaults,
    shotGeometry).find((el) => el.id === 'year');
assert.strictEqual(keptYear.text, 'My Year',
    'non-dirty core swap keeps free-text year');
assert.strictEqual(keptYear.customText, true,
    'non-dirty core swap keeps customText flag');
const fittedWidget = fitElementToSheet(
    { id: 'calendar-1', type: 'calendar', x: 800, y: 900, w: 900, h: 800 },
    shotGeometry);
assert.ok(elementInsideSheet(fittedWidget, shotGeometry),
    'calendar widget fitted inside sheet');

// Editor completeness: multi-select, group, align, distribute,
// lock, opacity, rotate, snap, and clamp.
const { normalizeRotation, elementOpacity, elementAabb, selectionBounds,
    elementsInMarquee, groupElements, ungroupElements, moveElements,
    resizeElements, rotateElements, alignElements, distributeElements,
    snapMoveDelta, clampElementsToSheet } =
    require('../assets/js/calendar-canvas.js');
function editorFixture() {
    return [
        { id: 'background', type: 'background', x: 0, y: 0, w: 900, h: 900, z: 0 },
        { id: 'a', type: 'shape', x: 100, y: 100, w: 100, h: 80, z: 1 },
        { id: 'b', type: 'text', x: 300, y: 160, w: 120, h: 60, z: 2,
            fontSize: 24 },
        { id: 'c', type: 'image', x: 560, y: 120, w: 140, h: 100, z: 3 },
        { id: 'locked', type: 'shape', x: 120, y: 400, w: 80, h: 80, z: 4,
            locked: true }
    ];
}
let editorEls = editorFixture();
assert.deepStrictEqual(
    elementsInMarquee(editorEls, { x: 650, y: 300, w: -600, h: -250 }),
    ['a', 'b', 'c'], 'marquee reverse drag, background/locked excluded');
assert.strictEqual(groupElements(editorEls, ['a', 'b', 'locked'], 'g1'), 2);
assert.strictEqual(editorEls[1].groupId, 'g1');
assert.strictEqual(editorEls[4].groupId, undefined, 'locked cannot group');
assert.strictEqual(ungroupElements(editorEls, ['a']), 2);
assert.strictEqual(editorEls[1].groupId, undefined);
moveElements([editorEls[1], editorEls[2], editorEls[4]], 50, 30,
    { w: 900, h: 900 });
assert.deepStrictEqual([editorEls[1].x, editorEls[1].y], [150, 130]);
assert.deepStrictEqual([editorEls[4].x, editorEls[4].y], [120, 400],
    'locked does not move with group');
editorEls = editorFixture();
resizeElements([editorEls[1], editorEls[2]], 'se', 320, 80, false);
assert.ok(editorEls[1].w > 100 && editorEls[2].x > 300,
    'group resize scales members and positions');
assert.ok(editorEls[2].fontSize > 24, 'group resize scales text');
editorEls = editorFixture();
alignElements([editorEls[1], editorEls[2], editorEls[3]], 'left',
    { w: 900, h: 900 });
assert.ok(editorEls.slice(1, 4).every((el) => el.x === 100),
    'align left to selection bounds');
alignElements([editorEls[1]], 'center', { w: 900, h: 900 });
assert.strictEqual(editorEls[1].x, 400, 'single align to sheet center');
editorEls = editorFixture();
editorEls[2].x = 340;
distributeElements(editorEls.slice(1, 4), 'horizontal');
const centers = editorEls.slice(1, 4).map((el) => el.x + el.w / 2);
assert.ok(Math.abs((centers[1] - centers[0])
    - (centers[2] - centers[1])) < 0.001, 'distribute equal centers');
assert.strictEqual(normalizeRotation(270), -90);
assert.strictEqual(elementOpacity({ opacity: 2 }), 1);
assert.strictEqual(elementOpacity({ opacity: 0.35 }), 0.35);
editorEls = editorFixture();
rotateElements([editorEls[1]], 90);
assert.strictEqual(editorEls[1].rotation, 90);
assert.deepStrictEqual(
    [Math.round(elementAabb(editorEls[1]).w),
        Math.round(elementAabb(editorEls[1]).h)], [80, 100],
    'rotated AABB swaps dimensions');
assert.strictEqual(hitTest(editorEls, 150, 95).id, 'a',
    'hit test follows rotation');
editorEls = editorFixture();
rotateElements([editorEls[1], editorEls[2]], 90);
assert.ok(editorEls[1].rotation === 90 && editorEls[2].rotation === 90,
    'group rotate rotates members');
editorEls = editorFixture();
assert.deepStrictEqual(
    snapMoveDelta([editorEls[1]], -96, 0, { w: 900, h: 900 }, 8),
    { dx: -100, dy: 0 }, 'snap to sheet left edge');
const overflowEls = [
    { id: 't', type: 'text', x: 760, y: -40, w: 320, h: 120,
        fontSize: 40 }
];
assert.ok(!elementInsideSheet(overflowEls[0], { w: 900, h: 900 }),
    'overflow detected outside sheet');
clampElementsToSheet(overflowEls, { w: 900, h: 900 });
assert.ok(elementInsideSheet(overflowEls[0], { w: 900, h: 900 }),
    'clamp brings overflow fully inside sheet');
// Align to page: grouped moves as unit, multi aligns each to page.
editorEls = editorFixture();
groupElements(editorEls, ['a', 'b'], 'g-page');
alignElements([editorEls[1], editorEls[2]], 'center', { w: 900, h: 900 }, 'page');
assert.strictEqual(editorEls[2].x - editorEls[1].x, 200,
    'grouped align keeps member offsets');
assert.strictEqual((editorEls[1].x + editorEls[2].x + editorEls[2].w) / 2, 450,
    'group centered on page');
alignElements([editorEls[1], editorEls[2]], 'bottom', { w: 900, h: 900 }, 'page');
assert.strictEqual(Math.max(editorEls[1].y + editorEls[1].h,
    editorEls[2].y + editorEls[2].h), 900, 'group bottom on page');
editorEls = editorFixture();
alignElements([editorEls[1], editorEls[2]], 'right', { w: 900, h: 900 }, 'page');
assert.ok(editorEls[1].x + editorEls[1].w === 900
    && editorEls[2].x + editorEls[2].w === 900,
    'multi-select align right to page');
alignElements([editorEls[1]], 'middle', { w: 900, h: 900 });
assert.strictEqual(editorEls[1].y + editorEls[1].h / 2, 450,
    'single align middle to page');
console.log('EDITOR TESTS PASSED');

// Holiday names sit under the month, never on the date: the
// cell carries the number, the marker, and the Javanese date.
const { holidayDisplayName, holidayCellLayout, arabicHijriDay,
    dayNumberSize, adjacentDays, stripLegacySubtitle, monthBasedLayout,
    holidayNotesVisible } =
    require('../assets/js/calendar-canvas.js');
assert.deepStrictEqual(adjacentDays(2026, 12, 'sunday'),
    [{ cell: 0, day: 29 }, { cell: 1, day: 30 },
        { cell: 33, day: 1 }, { cell: 34, day: 2 }],
    'empty cells carry the adjacent month, printed-calendar style');
assert.deepStrictEqual(adjacentDays(2027, 2, 'monday'), [],
    'whole empty weeks stay empty, no second month underneath');
assert.deepStrictEqual(adjacentDays(2027, 1, 'monday'),
    [{ cell: 0, day: 28 }, { cell: 1, day: 29 },
        { cell: 2, day: 30 }, { cell: 3, day: 31 }],
    'leading cells wrap over the year boundary');
assert.strictEqual(adjacentDays(2027, 5, 'monday').length, 11,
    'May 2027 fills five leading and six trailing cells');
assert.strictEqual(normalizeOptionDefaults({}).showAdjacent, true,
    'adjacent month dates default on for saved designs');
assert.strictEqual(applyTemplate(
    { year: 2027, startMonth: 1, months: 12, layout: 'twelve-grid',
        showAdjacent: false, colors: {} },
    { id: 'y', kind: 'wall', settings: { layout: 'twelve-grid',
        showAdjacent: true, colors: {} } },
    { 'twelve-grid': 12 }, [2027]).showAdjacent, false,
    'template pick never overrides the adjacent dates toggle');
assert.strictEqual(arabicHijriDay(2026, 12, 1),
    String.fromCharCode(0x662, 0x661),
    '1 Dec 2026 is 21 Jumada II in Arabic numerals');
assert.strictEqual(arabicHijriDay(2027, 1, 1),
    String.fromCharCode(0x662, 0x663),
    '1 Jan 2027 is 23 Rajab in Arabic numerals');
const dayTypo = normalizeTypography(null).day;
assert.ok(dayNumberSize(172, 232, dayTypo, 1) > 30,
    'big single-month sheet gets big date numbers, no 30px cap');
assert.ok(dayNumberSize(172, 60, dayTypo, 1) <= 60 * 0.38,
    'date number bounded by cell width');
assert.ok(holidayCellLayout(220, 62, 'dot').markerSize > 6,
    'holiday marker scales with the date number');
assert.strictEqual(holidayDisplayName(
    { name: 'Kelahiran Yesus Kristus', type: 'joint_leave' },
    'Cuti Bersama'), 'Cuti Bersama Kelahiran Yesus Kristus');
assert.strictEqual(holidayDisplayName(
    { name: 'Kelahiran Yesus Kristus', type: 'national' },
    'Cuti Bersama'), 'Kelahiran Yesus Kristus');
const holidayNames = { 'Kelahiran Yesus Kristus':
    { en: 'Christmas Day', id: 'Kelahiran Yesus Kristus', ja: 'Christmas JA' } };
assert.strictEqual(holidayDisplayName(
    { name: 'Kelahiran Yesus Kristus', type: 'joint_leave' },
    'Joint leave', 'en', 'translate', holidayNames),
    'Joint leave Christmas Day');
assert.strictEqual(holidayDisplayName(
    { name: 'Kelahiran Yesus Kristus', type: 'national' },
    'Joint leave', 'ja', 'official', holidayNames),
    'Kelahiran Yesus Kristus');
assert.strictEqual(holidayDisplayName(
    { name: 'Kelahiran Yesus Kristus', type: 'national' },
    'Joint leave', 'ja', 'english', holidayNames), 'Christmas Day');
const holidayLayout = holidayCellLayout(88, 30, 'dot');
assert.ok(holidayLayout.markerY > holidayLayout.numberBaseline,
    'marker below day number');
assert.strictEqual(holidayLayout.labelBaseline, undefined,
    'no holiday label baseline on the date cell');
const javCell = holidayCellLayout(88, 30, 'dot', 20, true);
assert.strictEqual(javCell.markerY, null,
    'Javanese date replaces the dot marker');
/* Exact twelve-grid sheet: a legacy date-label flag in a saved
 * design changes nothing in the cells. */
const gridState = { year: 2027, startMonth: 1, months: 12,
    layout: 'twelve-grid', country: 'id', language: 'id',
    showHolidays: true, showList: true, showLegend: true,
    showHeader: true, designStyle: 'modular', sizePreset: 'custom',
    designWidth: 2480, designHeight: 1754, headerTitle: 'Padangkita',
    subtitle: '', footerText: '', typography: {
        day: { size: 112 }, holiday: { size: 122 } } };
const gridOff = geometry({ ...gridState, showHolidayLabel: false }, 30);
const gridOn = geometry({ ...gridState, showHolidayLabel: true }, 30);
assert.strictEqual(gridOn.cellH, gridOff.cellH,
    'legacy date label does not grow twelve-grid cells');
assert.strictEqual(gridOn.h, 1754, 'sheet height stays exact');
assert.strictEqual(gridOn.listH, gridOff.listH,
    'per-month notes keep their space');
/* One notes choice: "Show holidays" on desk pages, "Show
 * holiday labels per month" on wall layouts. On shows the
 * notes under the month, off hides them. */
const deskNotes = { layout: 'month', country: 'id',
    showHolidays: true, showList: true };
assert.strictEqual(monthBasedLayout(deskNotes), true);
assert.strictEqual(monthBasedLayout({ layout: 'month-side' }), true);
assert.strictEqual(monthBasedLayout({ layout: 'twelve-grid' }), false);
assert.strictEqual(holidayNotesVisible(deskNotes), true,
    'desk holidays on shows month notes');
assert.strictEqual(holidayNotesVisible(
    { ...deskNotes, showList: false }), false,
    'desk holidays off hides month notes');
assert.strictEqual(holidayNotesVisible(
    { ...deskNotes, layout: 'twelve-grid', showList: false }), false,
    'wall per-month off hides month notes');
assert.strictEqual(holidayNotesVisible(
    { ...deskNotes, layout: 'twelve-grid' }), true,
    'wall per-month on shows month notes');
assert.strictEqual(holidayNotesVisible(
    { ...deskNotes, showList: false, holidayNotesMode: 'year' }), true,
    'per year radio shows notes');
assert.strictEqual(holidayNotesVisible(
    { ...deskNotes, showList: false, holidayNotesMode: 'off' }), false,
    'off radio hides notes');
assert.strictEqual(normalizeOptionDefaults(
    { holidayNotesMode: 'year', pages: [] }).showList, true,
    'per year keeps notes on');
assert.strictEqual(normalizeOptionDefaults(
    { showList: true, pages: [] }).holidayNotesMode, 'month',
    'old notes toggle migrates to per month');
assert.strictEqual(holidayNotesVisible(
    { ...deskNotes, holidayNotesOff: true }), false,
    'deleted notes stay deleted');
assert.strictEqual(holidayNotesVisible(
    { ...deskNotes, blank: true }), false,
    'blank canvas has no month notes');
const deskGeom = geometry({ year: 2027, startMonth: 12, months: 1,
    layout: 'month', country: 'id', language: 'id',
    showHolidays: true, showList: true,
    showLegend: true, showHeader: true, designStyle: 'numerals',
    sizePreset: 'custom', designWidth: 1754, designHeight: 1240,
    headerTitle: 'Padangkita', subtitle: '', footerText: '' }, 2);
assert.ok(deskGeom.listH > 0,
    'desk holidays on reserves month notes space');
assert.strictEqual(geometry({ ...gridState, showList: false }, 30).listH, 0,
    'notes off reserves no month notes space');
/* Per month notes sit under each month in one uniform area;
 * per year is one balanced list under the sheet. Month blocks
 * keep equal width and height and the bottom margin is pad. */
{
    const idItems = [
        ['2027-01-01', 'Tahun Baru 2027 Masehi', 'national'],
        ['2027-01-05', 'Isra Mikraj Nabi Muhammad S.A.W. 1448 Hijriah', 'national'],
        ['2027-03-08', 'Hari Suci Nyepi (Tahun Baru Saka 1949)', 'national'],
        ['2027-03-09', 'Idul Fitri 1448 Hijriah', 'joint_leave'],
        ['2027-03-10', 'Idul Fitri 1448 Hijriah', 'national'],
        ['2027-03-11', 'Idul Fitri 1448 Hijriah', 'national'],
        ['2027-03-12', 'Idul Fitri 1448 Hijriah', 'joint_leave'],
        ['2027-03-15', 'Idul Fitri 1448 Hijriah', 'joint_leave'],
        ['2027-03-25', 'Wafat Yesus Kristus', 'joint_leave'],
        ['2027-03-26', 'Wafat Yesus Kristus', 'national'],
        ['2027-03-28', 'Kebangkitan Yesus Kristus (Paskah)', 'national'],
        ['2027-12-24', 'Kelahiran Yesus Kristus', 'joint_leave'],
        ['2027-12-25', 'Kelahiran Yesus Kristus', 'national']
    ].map(([date, name, type]) => ({ date, name, type }));
    const monthNamesId = ['Januari', 'Februari', 'Maret', 'April', 'Mei',
        'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November',
        'Desember'];
    const groups = holidayNoteGroups(idItems, 12, 'month',
        (i) => monthNamesId[i], (item) => item.name);
    assert.deepStrictEqual(groups.map((group) => group.heading),
        ['Januari 2027', 'Maret 2027', 'Desember 2027'],
        'per month groups only months with holidays');
    assert.strictEqual(groups[0].entries[0].dateLabel, '1',
        'per month date is the day only');
    const yearGroups = holidayNoteGroups(idItems, 12, 'year',
        (i) => monthNamesId[i], (item) => item.name);
    assert.strictEqual(yearGroups[0].entries[0].dateLabel, '1 Jan',
        'per year date carries a short month');
    const columns = partitionHolidayNotes(
        [{ height: 9 }, { height: 2 }, { height: 2 }, { height: 2 },
            { height: 2 }], 2);
    assert.deepStrictEqual(columns.map((column) => column.length), [1, 4],
        'columns balance by height in reading order');
    const perMonth = geometry({ ...gridState, holidayNotesMode: 'month',
        footerText: 'padangkita.com' }, idItems);
    assert.strictEqual(perMonth.listH, 0,
        'per month has no list under the sheet');
    assert.ok(perMonth.monthNoteH > 0,
        'per month reserves notes under each month');
    const perMonthEls = auditElements({ ...gridState,
        holidayNotesMode: 'month', footerText: 'padangkita.com',
        colors: { text: '#111111', bg: '#ffffff' } },
        perMonth);
    const calendarEl = perMonthEls.find((el) => el.id === 'calendar');
    const footerEl = perMonthEls.find((el) => el.id === 'footer');
    assert.ok(perMonthEls.find((el) => el.id === 'list').hidden,
        'per month list element hidden');
    assert.ok(Math.abs(perMonth.h - (footerEl.y + footerEl.h)
        - perMonth.pad) <= 2, 'bottom margin equals pad');
    const monthW = (calendarEl.w - 3 * perMonth.gap) / 4;
    const monthH = (calendarEl.h - perMonth.gap - perMonth.legendH
        - 2 * perMonth.gap) / 3;
    assert.ok(monthW > 0 && monthH > perMonth.monthNoteH,
        'equal month blocks hold grid plus notes');
    const perYear = geometry({ ...gridState, holidayNotesMode: 'year',
        footerText: 'padangkita.com' }, idItems);
    assert.ok(perYear.listH > 0 && perYear.monthNoteH === 0,
        'per year keeps one list under the sheet');
}
const stripped = stripLegacySubtitle({
    subtitle: 'Hari libur nasional dan cuti bersama',
    elements: [{ type: 'subtitle',
        text: 'Hari libur nasional dan cuti bersama.' }],
    pages: [{ state: { subtitle:
        'Public holidays and joint leave, straight from the official decree.',
        elements: [] } }] });
assert.strictEqual(stripped.subtitle, '',
    'default subtitle is blank, not decree wording');
assert.strictEqual(stripped.elements[0].text, '');
assert.strictEqual(stripped.pages[0].state.subtitle, '');
assert.strictEqual(stripLegacySubtitle(
    { subtitle: 'Kalender keluarga' }).subtitle, 'Kalender keluarga',
    'a real subtitle is kept');
console.log('HOLIDAY LABEL TESTS PASSED');

// 0.6.7 delete/undo persistence, toolbar placement, click resolution.
const { uniqueElementId, removableElementIds, deleteElements,
    resolveClickElement, toolbarPlacement } =
    require('../assets/js/calendar-canvas.js');
assert.notStrictEqual(uniqueElementId('calendar'), uniqueElementId('calendar'));
const addedEls = [
    { id: 'background', type: 'background', x: 0, y: 0, w: 900, h: 900, z: 0 },
    { id: 'calendar', type: 'calendar', x: 50, y: 300, w: 800, h: 500, z: 1 },
    { id: 'calendar-x', type: 'calendar', x: 200, y: 200, w: 400, h: 400, z: 2 },
    { id: 'shape-x', type: 'shape', x: 100, y: 100, w: 100, h: 80, z: 3 },
    { id: 'shape-locked', type: 'shape', x: 0, y: 0, w: 10, h: 10, z: 4,
        locked: true }
];
assert.deepStrictEqual(removableElementIds(addedEls.slice(1)),
    ['calendar-x', 'shape-x'], 'added widget/shape removable, core kept');
assert.deepStrictEqual(
    deleteElements(addedEls, ['calendar-x', 'shape-x']).map((el) => el.id),
    ['background', 'calendar', 'shape-locked'],
    'delete removes added widget and shape for good');
const clickEls = [
    { id: 'calendar-x', type: 'calendar', x: 100, y: 100, w: 600, h: 500, z: 2 },
    { id: 'title', type: 'title', x: 100, y: 100, w: 600, h: 70, z: 5,
        text: 'Kalender', fontSize: 48, align: 'left' }
];
assert.strictEqual(resolveClickElement(clickEls, 650, 140).id, 'calendar-x',
    'empty title box area falls through to calendar widget');
assert.strictEqual(resolveClickElement(clickEls, 160, 130).id, 'title',
    'actual title text still selects title');
assert.strictEqual(resolveClickElement(clickEls, 400, 400).id, 'calendar-x');
const tbView = { scale: 0.5, x: 100, y: 80 };
const tbAbove = toolbarPlacement({ x: 200, y: 400, w: 400, h: 200 },
    tbView, { w: 1200, h: 800 }, { w: 500, h: 48 }, { top: 60, left: 80 });
assert.strictEqual(tbAbove.placement, 'above');
assert.strictEqual(tbAbove.y, 80 + 200 - 48 - 12);
assert.strictEqual(tbAbove.x, 80, 'centered then clamped clear of rail');
const tbBelow = toolbarPlacement({ x: 200, y: 20, w: 400, h: 200 },
    tbView, { w: 1200, h: 800 }, { w: 500, h: 48 }, { top: 60, left: 80 });
assert.strictEqual(tbBelow.placement, 'below',
    'near topbar toolbar goes below element');
assert.strictEqual(tbBelow.y, 80 + 10 + 100 + 12);
const tbClamp = toolbarPlacement({ x: 0, y: 400, w: 100, h: 100 },
    tbView, { w: 1200, h: 800 }, { w: 500, h: 48 }, { top: 60, left: 80 });
assert.strictEqual(tbClamp.x, 80, 'toolbar clamped clear of rail');
console.log('DELETE TOOLBAR CLICK TESTS PASSED');

// 0.6.8 print text, header zones, sheet-clamped toolbar.
const tbSheet = toolbarPlacement({ x: 1300, y: 400, w: 200, h: 80 },
    { scale: 0.5, x: 100, y: 80 }, { w: 1200, h: 800 },
    { w: 500, h: 48 }, { top: 60, left: 80 }, { w: 1600, h: 1200 });
assert.ok(tbSheet.x + 500 <= 100 + 1600 * 0.5 - 8,
    'title toolbar clamped inside sheet right edge');
['yeargrid', 'modular', 'blackposter', 'redframe', 'numerals', 'hero']
    .forEach((designStyle) => {
        const st = { ...base, layout: designStyle === 'hero'
                ? 'month-side' : 'six-months', months: designStyle === 'hero' ? 1 : 6,
            designStyle, headerTitle: 'Kalender',
            subtitle: 'Hari libur nasional dan cuti bersama yang panjang sekali',
            colors: { text: '#111111', title: '#111111', subtitle: '#333333' } };
        const g = geometry(st, 25);
        const els = defaultElements(st, g);
        const title = els.find((el) => el.id === 'title');
        const sub = els.find((el) => el.id === 'subtitle');
        const head = els.find((el) => el.id === 'headerImage');
        const zoneRight = designStyle === 'hero' ? g.w : g.w * 0.62;
        assert.ok(title.x + title.w <= zoneRight, designStyle + ' title clear of year');
        assert.ok(sub.x + sub.w <= zoneRight, designStyle + ' subtitle clear of year');
        assert.ok(sub.y + sub.h <= head.y + head.h + 1,
            designStyle + ' subtitle inside header');
        assert.ok(sub.h >= sub.fontSize * 1.3, designStyle + ' subtitle wrap height');
    });
console.log('PRINT HEADER TOOLBAR TESTS PASSED');


// 0.6.9 admin default title/subtitle fill only empty text on template apply.
const filled = applyTemplate(
    { year: 2026, startMonth: 1, months: 1, layout: 'month',
        headerTitle: ' ', subtitle: '', colors: {} },
    { settings: { layout: 'month', colors: {} } },
    { month: 1 }, [2026, 2027],
    { headerTitle: 'Padangkita', subtitle: 'Sub admin' });
assert.strictEqual(filled.headerTitle, 'Padangkita');
assert.strictEqual(filled.subtitle, 'Sub admin');
const keptText = applyTemplate(
    { year: 2026, startMonth: 1, months: 1, layout: 'month',
        headerTitle: 'Judulku', subtitle: 'Subku', colors: {} },
    { settings: { layout: 'month', colors: {} } },
    { month: 1 }, [2026, 2027],
    { headerTitle: 'Padangkita', subtitle: 'Sub admin' });
assert.strictEqual(keptText.headerTitle, 'Judulku');
assert.strictEqual(keptText.subtitle, 'Subku');
console.log('DEFAULT TEXT TESTS PASSED');

const pageState = { layout: 'month', months: 1, startMonth: 1, font: 'g:Inter',
    colors: { text: '#111111' }, elements: [] };
ensurePages(pageState);
syncActivePage(pageState);
pageState.pages.push({ id: 'page-2', name: 'Page 2',
    state: { ...pageSnapshot(pageState), startMonth: 2 } });
const loadedPage = loadPageState(pageState, 1);
assert.strictEqual(loadedPage.startMonth, 2);
assert.strictEqual(loadedPage.pages.length, 2);
loadedPage.colors = { text: '#ff0000' };
applyStyleToPages(loadedPage);
assert.strictEqual(loadedPage.pages[0].state.colors.text, '#ff0000');
console.log('MULTI PAGE TESTS PASSED');

// 0.7.3 December single-month state applying a 12-month template
// must land on the full January-December sheet, with no grid boxes.
const yearSheet = applyTemplate(
    { year: 2027, startMonth: 12, months: 1, layout: 'month',
        gridStyle: 'cells', headerTitle: 'Kalender', subtitle: '',
        colors: {} },
    { settings: { layout: 'twelve-grid', gridStyle: 'cells', colors: {} } },
    { 'twelve-grid': 12 }, [2026, 2027], null);
assert.deepStrictEqual(
    [yearSheet.startMonth, yearSheet.months, yearSheet.gridStyle],
    [1, 12, 'none'], 'full 12-month sheet, no grid boxes');
console.log('NO BOX TEMPLATE TESTS PASSED');

// Sidebar options: legend on by default, and a saved design
// with the old date-label toggle migrates to per-month notes.
const optionState = normalizeOptionDefaults({ pages: [
    { id: 'page-1', state: {} }, { id: 'page-2', state: null }] });
assert.strictEqual(optionState.showHolidayLabel, undefined);
assert.strictEqual(optionState.showLegend, true);
assert.strictEqual(optionState.pages[0].state.showHolidayLabel, undefined);
assert.strictEqual(optionState.pages[0].state.showLegend, true);
const keptOptions = normalizeOptionDefaults(
    { showHolidayLabel: true, showLegend: false, pages: [] });
assert.strictEqual(keptOptions.showHolidayLabel, undefined);
assert.strictEqual(keptOptions.showList, true,
    'old date-label on becomes per-month notes on');
assert.strictEqual(keptOptions.showLegend, false);
const legendOff = geometry({ ...base, layout: 'month', months: 1,
    showLegend: false }, 2);
const legendOn = geometry({ ...base, layout: 'month', months: 1,
    showLegend: true }, 2);
assert.strictEqual(legendOff.legendH, 0);
assert.ok(legendOn.legendH > 0);
console.log('SIDEBAR OPTION TESTS PASSED');

// Legend wording follows language and country; joint leave is
// Indonesia only and today never appears.
const legendWords = {
    id: { id: 'Hari libur nasional', us: 'Hari libur federal',
        joint: 'Cuti bersama' },
    en: { id: 'National holiday', us: 'Federal holiday',
        gb: 'Bank holiday', joint: 'Joint leave' } };
const legendColors = { holiday: '#d00', joint: '#a60', accent: '#00d' };
assert.deepStrictEqual(
    legendEntries(legendWords, 'id', 'id', legendColors, {}),
    [['#d00', 'Hari libur nasional'], ['#a60', 'Cuti bersama']]);
assert.deepStrictEqual(
    legendEntries(legendWords, 'en', 'us', legendColors, {}),
    [['#d00', 'Federal holiday']]);
assert.deepStrictEqual(
    legendEntries(legendWords, 'en', 'gb', legendColors, {}),
    [['#d00', 'Bank holiday']]);
assert.deepStrictEqual(
    legendEntries(legendWords, 'id', 'us', legendColors, {}),
    [['#d00', 'Hari libur federal']]);
console.log('LEGEND TESTS PASSED');

// Section grouping: header children act as one group, arbitrary
// group wins over section, ungroup falls back, then section off.
const { elementGroupKey, groupMemberElements, isHomogeneousGroup,
    stripBackgroundElements } = require('../assets/js/calendar-canvas.js');
function sectionFixture() {
    return [
        { id: 'background', type: 'background', x: 0, y: 0, w: 900, h: 900, z: 0 },
        { id: 'headerImage', type: 'headerImage', sectionId: 'header',
            x: 0, y: 0, w: 900, h: 220, z: 1 },
        { id: 'title', type: 'title', sectionId: 'header',
            x: 40, y: 40, w: 400, h: 70, z: 2, fontSize: 56 },
        { id: 'subtitle', type: 'subtitle', sectionId: 'header',
            x: 40, y: 130, w: 400, h: 40, z: 3, fontSize: 20 },
        { id: 'calendar', type: 'calendar', sectionId: 'calendar',
            x: 40, y: 260, w: 820, h: 500, z: 4, fontSize: 100 },
        { id: 'list', type: 'list', sectionId: 'holidays',
            x: 40, y: 780, w: 820, h: 80, z: 5, fontSize: 100 },
        { id: 'footer', type: 'footer', sectionId: 'footer',
            x: 40, y: 880, w: 820, h: 30, z: 6, fontSize: 17 }
    ];
}
let sectionEls = sectionFixture();
assert.deepStrictEqual(
    stripBackgroundElements(sectionEls).map((el) => el.id),
    ['headerImage', 'title', 'subtitle', 'calendar', 'list', 'footer']);
assert.strictEqual(elementGroupKey(sectionEls[2]), 'section:header');
assert.strictEqual(elementGroupKey(sectionEls[0]), null,
    'background never groups');
assert.deepStrictEqual(
    groupMemberElements(sectionEls, sectionEls[2]).map((el) => el.id),
    ['headerImage', 'title', 'subtitle'],
    'clicking title selects whole header section');
assert.ok(isHomogeneousGroup(sectionEls.slice(1, 4)));
assert.ok(!isHomogeneousGroup([sectionEls[2], sectionEls[4]]));
// Section resize scales children and pixel fonts, not percent fonts.
resizeElements(sectionEls.slice(1, 4), 'se', 450, 110, true);
assert.ok(sectionEls[2].fontSize > 56, 'section resize scales title font');
assert.ok(sectionEls[2].x > 40, 'section resize scales child position');
sectionEls = sectionFixture();
resizeElements([sectionEls[4]], 'se', 410, 250, true);
assert.strictEqual(sectionEls[4].fontSize, 100,
    'calendar percent font not double scaled');
// Arbitrary group over two sections, then ungroup back to sections.
sectionEls = sectionFixture();
groupElements(sectionEls, ['title', 'subtitle', 'headerImage', 'calendar'], 'g-x');
assert.strictEqual(elementGroupKey(sectionEls[2]), 'group:g-x');
assert.deepStrictEqual(
    groupMemberElements(sectionEls, sectionEls[4]).map((el) => el.id),
    ['headerImage', 'title', 'subtitle', 'calendar']);
assert.strictEqual(ungroupElements(sectionEls, ['title']), 4);
assert.strictEqual(elementGroupKey(sectionEls[2]), 'section:header',
    'ungroup arbitrary falls back to section');
// Ungroup section: children stay editable individually.
assert.strictEqual(ungroupElements(sectionEls, ['title']), 3);
assert.strictEqual(elementGroupKey(sectionEls[2]), null);
assert.deepStrictEqual(
    groupMemberElements(sectionEls, sectionEls[2]).map((el) => el.id),
    ['title'], 'ungrouped child selects alone');
// Section align as one unit keeps offsets.
sectionEls = sectionFixture();
alignElements(sectionEls.slice(1, 4), 'center', { w: 1200, h: 1000 });
assert.strictEqual(sectionEls[1].x, 150, 'header section centered as unit');
assert.strictEqual(sectionEls[2].x - sectionEls[1].x, 40,
    'section align keeps child offset');
console.log('SECTION GROUP TESTS PASSED');

// URL state: hash first, query fallback, invalid values dropped.
const { parseUrlState, formatUrlState } =
    require('../assets/js/calendar-canvas.js');
const emptyShare = { template: null, year: null, country: null,
    lang: null, holidays: null, legend: null, hijri: null,
    jawa: null, arab: null, adjacent: null, title: null,
    subtitle: null, footer: null, share: false };
assert.deepStrictEqual(
    parseUrlState('#template=wall-a3&editor=1&popup=templates', ''),
    { ...emptyShare, template: 'wall-a3', share: true,
        editor: true, popup: 'templates' });
assert.deepStrictEqual(
    parseUrlState('', '?template=desk-a4&popup=preview'),
    { ...emptyShare, template: 'desk-a4', share: true,
        editor: false, popup: 'preview' });
assert.deepStrictEqual(
    parseUrlState('#template=../x&editor=yes&popup=upload', ''),
    { ...emptyShare, share: true, editor: false, popup: null });
assert.strictEqual(
    formatUrlState({ template: 'wall-a3', editor: true, popup: null }),
    '#template=wall-a3');
assert.strictEqual(
    formatUrlState({ template: null, editor: false, popup: null }), '');
assert.deepStrictEqual(
    parseUrlState(formatUrlState(
        { template: 'a-1', editor: false, popup: 'fonts' }), ''),
    { ...emptyShare, template: 'a-1', share: true,
        editor: false, popup: 'fonts' });
// Shared landing choices round-trip, including a default-on
// toggle switched off and an explicitly emptied subtitle.
const shared = { template: 'year-grid', year: 2027, country: 'id',
    lang: 'id', holidays: 'month', legend: false, hijri: true,
    jawa: true, arab: true, adjacent: false,
    title: 'Kalender Saya', subtitle: '', footer: 'padangkita.com',
    share: true, editor: false, popup: null };
assert.strictEqual(formatUrlState(shared),
    '#template=year-grid&year=2027&country=ID&lang=id'
    + '&holidays=month&legend=0&hijri=1&jawa=1&arab=1&adjacent=0'
    + '&title=Kalender+Saya&subtitle=&footer=padangkita.com');
assert.deepStrictEqual(
    parseUrlState(formatUrlState(shared), ''), shared);
const invalidShare = parseUrlState(
    '#year=27&country=Indonesia&lang=ind&holidays=weekly'
    + '&legend=yes&hijri=2&title=' + 'x'.repeat(200), '');
assert.strictEqual(invalidShare.year, null);
assert.strictEqual(invalidShare.country, null);
assert.strictEqual(invalidShare.lang, null);
assert.strictEqual(invalidShare.holidays, null);
assert.strictEqual(invalidShare.legend, null);
assert.strictEqual(invalidShare.hijri, null);
assert.strictEqual(invalidShare.title.length, 160);
// Template apply resets background photo flag.
const bgTemplateState = { ...base, bgImage: true, bgMode: 'transparent',
    bgPattern: 'dots', colors: { bg: '#000000' } };
applyTemplate(bgTemplateState,
    { kind: 'wall', settings: { layout: 'month', font: 'system' } },
    { month: 1 }, [2026], null);
assert.strictEqual(bgTemplateState.bgImage, false,
    'template apply resets background image');
assert.strictEqual(bgTemplateState.bgMode, 'color');
assert.strictEqual(bgTemplateState.bgPattern, 'plain');
console.log('URL STATE TESTS PASSED');

// View-only lock is global to the design, never per page.
const lockedState = { layout: 'month', months: 1, startMonth: 1,
    editLocked: true, globalEdit: false, elements: [] };
ensurePages(lockedState);
syncActivePage(lockedState);
assert.strictEqual('editLocked' in lockedState.pages[0].state, false);
lockedState.pages.push({ id: 'page-2', name: 'Page 2',
    state: { ...pageSnapshot(lockedState), startMonth: 2 } });
assert.strictEqual(loadPageState(lockedState, 1).editLocked, true);
assert.strictEqual(pdfSafeText('Hari Libur \u2014 \u201cCuti\u201d \u2026'),
    'Hari Libur - "Cuti" ...');
console.log('EDIT LOCK + PDF TEXT TESTS PASSED');


// Leave confirmation fingerprint: design changes count, view state
// and generated core elements do not.
const { editorFingerprint } = require('../assets/js/calendar-canvas.js');
const leaveBase = { year: 2027, activePage: 0, globalEdit: false,
    editLocked: false, elements: [
        { id: 'title', type: 'title', dirty: false, x: 40, z: 3,
            text: 'Calendar' },
        { id: 'text-1', type: 'text', dirty: true, x: 10, z: 7,
            text: 'Hello', sheetW: 900, sheetH: 900 }
    ],
    pages: [{ id: 'page-1', name: 'Page 1', state: { year: 2027,
        elements: [] } }] };
const leaveViewOnly = JSON.parse(JSON.stringify(leaveBase));
leaveViewOnly.activePage = 1;
leaveViewOnly.globalEdit = true;
leaveViewOnly.editLocked = true;
leaveViewOnly.elements[0].x = 80;
leaveViewOnly.elements[1].z = 2;
leaveViewOnly.elements[1].sheetW = 1200;
leaveViewOnly.pages[0].state.elements = [
    { id: 'title', type: 'title', dirty: false, x: 20, text: 'Calendar' }
];
assert.strictEqual(editorFingerprint(leaveBase, [['image', 'a', 1]]),
    editorFingerprint(leaveViewOnly, [['image', 'a', 1]]),
    'page, lock, generated core and layer renumber are not changes');
const leaveChanged = JSON.parse(JSON.stringify(leaveBase));
leaveChanged.elements[1].text = 'Changed';
assert.notStrictEqual(editorFingerprint(leaveBase, []),
    editorFingerprint(leaveChanged, []), 'one text change counts');
const leaveSwitchedBase = JSON.parse(JSON.stringify(leaveBase));
leaveSwitchedBase.startMonth = 1;
leaveSwitchedBase.pages[0].state = { year: 2027, startMonth: 1,
    elements: JSON.parse(JSON.stringify(leaveBase.elements)) };
leaveSwitchedBase.pages.push({ id: 'page-2', name: 'Page 2',
    state: { year: 2027, startMonth: 2, elements: [] } });
const leaveSwitched = JSON.parse(JSON.stringify(leaveSwitchedBase));
leaveSwitched.activePage = 1;
leaveSwitched.startMonth = 2;
leaveSwitched.elements = [];
assert.strictEqual(editorFingerprint(leaveSwitchedBase, []),
    editorFingerprint(leaveSwitched, []),
    'switching page alone is not a change');
assert.notStrictEqual(editorFingerprint(leaveBase, [['image', 'a', 1]]),
    editorFingerprint(leaveBase, [['image', 'a', 2]]),
    'replaced image counts');
console.log('LEAVE FINGERPRINT TESTS PASSED');
