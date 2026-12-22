'use strict';

const assert = require('assert');
const { parseTrace, pickCountry, monthSequence, clampToYears, applyTemplate, geometry, SPECS } =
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
        colors: { bg: '#fff', accent: '#000' } },
    { id: 'x', settings: { layout: 'twelve-grid', font: 'serif',
        colors: { accent: '#f00', headerBg: '#123456' } } },
    { 'twelve-grid': 12 }, [2026, 2027]);
assert.strictEqual(applied.layout, 'twelve-grid');
assert.strictEqual(applied.months, 2);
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

console.log('CANVAS TESTS PASSED');

// Editor element model.
const { defaultElements, hitTest, moveElement, resizeElement, compressPlan,
    formatBytes, createDesignStore } = require('../assets/js/calendar-canvas.js');
const editorState = { ...base, layout: 'month', months: 1, headerTitle: 'Kalender',
    subtitle: 'Sub', footerText: '', colors: { text: '#202b3c' } };
const eg = geometry(editorState, 2);
const elements = defaultElements(editorState, eg);
assert.deepStrictEqual(elements.map((el) => el.id),
    ['background', 'headerImage', 'calendar', 'list', 'title', 'subtitle', 'footer']);
assert.strictEqual(hitTest(elements, elements[4].x + 10, elements[4].y + 10).id, 'title');
assert.strictEqual(hitTest(elements, 2, 2).id, 'background');
const moved = moveElement({ ...elements[4] }, 10000, 0, eg);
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

const { fitView, zoomAt } = require('../assets/js/calendar-canvas.js');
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
