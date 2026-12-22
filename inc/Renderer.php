<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

use DateTimeImmutable;

/*
 * Server shell for the client-side calendar tool: builder panel markup,
 * canvas element, JSON payload with built-in defaults and the initial
 * country's holidays, plus real HTML heading and holiday list around
 * the canvas for search engines and no-JS visitors. All customization
 * after that happens in the browser (assets/js/calendar-canvas.js);
 * nothing is stored server-side.
 */
final class Renderer
{
    /** @var array<string, int> */
    public const MONTH_COUNTS = [
        'month' => 1,
        'month-side' => 1,
        'two-months' => 2,
        'three-months' => 3,
        'six-months' => 6,
        'twelve-grid' => 12,
        'twelve-poster' => 12,
        'descending' => 2,
    ];

    /** @var array<string, string> */
    public const FONTS = [
        'sans' => '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        'serif' => 'Georgia, "Times New Roman", Times, serif',
        'rounded' => 'ui-rounded, "SF Pro Rounded", "Trebuchet MS", "Segoe UI", sans-serif',
        'mono' => 'ui-monospace, "SF Mono", Consolas, "Liberation Mono", monospace',
        'display' => '"Arial Narrow", "Liberation Sans Narrow", "Helvetica Neue", Arial, sans-serif',
    ];

    /*
     * Curated Google Fonts the visitor can pick in the font picker.
     * Loaded from Google only when picked (or previewed in the
     * picker); weights are the ones requested from the CSS2 API.
     *
     * @var array<int, array{family:string, category:string, weights:int[]}>
     */
    public const GOOGLE_FONTS = [
        ['family' => 'Inter', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Poppins', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Montserrat', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Roboto', 'category' => 'sans', 'weights' => [400, 500, 700]],
        ['family' => 'Open Sans', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Lato', 'category' => 'sans', 'weights' => [400, 700]],
        ['family' => 'Plus Jakarta Sans', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Nunito', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Raleway', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Work Sans', 'category' => 'sans', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Playfair Display', 'category' => 'serif', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Merriweather', 'category' => 'serif', 'weights' => [400, 700]],
        ['family' => 'Lora', 'category' => 'serif', 'weights' => [400, 600, 700]],
        ['family' => 'PT Serif', 'category' => 'serif', 'weights' => [400, 700]],
        ['family' => 'Oswald', 'category' => 'display', 'weights' => [400, 500, 600, 700]],
        ['family' => 'Bebas Neue', 'category' => 'display', 'weights' => [400]],
        ['family' => 'Archivo Black', 'category' => 'display', 'weights' => [400]],
        ['family' => 'Anton', 'category' => 'display', 'weights' => [400]],
        ['family' => 'Dancing Script', 'category' => 'handwriting', 'weights' => [400, 600, 700]],
        ['family' => 'Pacifico', 'category' => 'handwriting', 'weights' => [400]],
        ['family' => 'Caveat', 'category' => 'handwriting', 'weights' => [400, 600, 700]],
        ['family' => 'Satisfy', 'category' => 'handwriting', 'weights' => [400]],
        ['family' => 'JetBrains Mono', 'category' => 'mono', 'weights' => [400, 600, 700, 800]],
        ['family' => 'Space Mono', 'category' => 'mono', 'weights' => [400, 700]],
    ];

    /**
     * Built-in defaults the tool starts from. The visitor changes them
     * in the panel; a page reload returns to these.
     *
     * @return array<string, mixed>
     */
    public static function defaults(string $pageTitle = ''): array
    {
        $today = Frontend::today();
        $country = self::initialCountry();
        return [
            'layout' => 'month',
            'months' => 1,
            'year' => Admin::clampYear((int) $today->format('Y')),
            'startMonth' => (int) $today->format('n'),
            'countryMode' => 'auto',
            'country' => $country,
            'language' => Admin::initialLanguage(),
            'font' => 'sans',
            'size' => 'standard',
            'weekStart' => 'monday',
            'headerTitle' => $pageTitle,
            'subtitle' => __('Public holidays and joint leave, straight from the official decree.', 'padangkita-calendar-page'),
            'footerText' => '',
            'showHolidays' => true,
            'showList' => true,
            'showHeader' => true,
            'showToday' => true,
            'bgMode' => 'color',
            'bgPattern' => 'plain',
            'headerStyle' => 'flat',
            'titleAlign' => 'left',
            'accentStyle' => 'bar',
            'gridStyle' => 'none',
            'holidayStyle' => 'fill',
            'colors' => [
                'headerBg' => '#052962',
                'bg' => '#ffffff',
                'bgPattern' => '#d7e0ec',
                'text' => '#202b3c',
                'accent' => '#c62828',
                'day' => '#202b3c',
                'friday' => '#202b3c',
                'saturday' => '#202b3c',
                'sunday' => '#c62828',
                'holiday' => '#c62828',
                'joint' => '#b7791f',
                'title' => '#ffffff',
                'subtitle' => '#e8eef7',
            ],
            'dayNames' => ['', '', '', '', '', '', ''],
            'monthNames' => array_fill(0, 12, ''),
        ];
    }

    /*
     * First guess before the browser reads /cdn-cgi/trace: Cloudflare
     * sets CF-IPCountry on proxied requests. Unknown, XX, and T1 have
     * no pack, so they fall back to Indonesia.
     */
    public static function initialCountry(): string
    {
        $header = isset($_SERVER['HTTP_CF_IPCOUNTRY'])
            ? strtolower(trim((string) $_SERVER['HTTP_CF_IPCOUNTRY'])) : '';
        if (Admin::isSupportedCountry($header)) {
            return $header;
        }
        $supported = Admin::supported()['countries'];
        return in_array('id', $supported, true) ? 'id' : $supported[0];
    }

    /** @return array<string, string> */
    public static function layouts(): array
    {
        return [
            'month' => __('Single month', 'padangkita-calendar-page'),
            'month-side' => __('Single month, side panel', 'padangkita-calendar-page'),
            'two-months' => __('Two months', 'padangkita-calendar-page'),
            'three-months' => __('Three months (quarter)', 'padangkita-calendar-page'),
            'six-months' => __('Six months (half year)', 'padangkita-calendar-page'),
            'twelve-grid' => __('Twelve months, one page', 'padangkita-calendar-page'),
            'twelve-poster' => __('Twelve months poster', 'padangkita-calendar-page'),
            'descending' => __('Descending (stacked)', 'padangkita-calendar-page'),
        ];
    }

    /*
     * Template presets for the front-page gallery: design combos in
     * the spirit of printed wall and desk calendars. Colors and
     * gradients only, never external images. Applying one merges its
     * settings into the visitor state; year, country, language, and
     * header text stay theirs to keep customizing.
     *
     * @return array<int, array{id:string, name:string, settings:array<string, mixed>}>
     */
    public static function templates(): array
    {
        $t = 'padangkita-calendar-page';
        $preset = static function (string $id, string $name, array $settings): array {
            return ['id' => $id, 'name' => $name, 'settings' => $settings];
        };
        $colors = static function (array $c): array {
            return $c + ['friday' => $c['day'], 'saturday' => $c['day'],
                'holiday' => $c['sunday'], 'joint' => '#a16207',
                'title' => '#ffffff', 'subtitle' => '#e8eef7'];
        };
        return [
            $preset('meja-kayu', __('Wooden Desk', $t), [
                'layout' => 'descending', 'font' => 'g:Lora', 'size' => 'standard',
                'headerStyle' => 'flat', 'titleAlign' => 'left',
                'accentStyle' => 'rule', 'gridStyle' => 'lines',
                'holidayStyle' => 'dot', 'weekStart' => 'monday',
                'showHeader' => true, 'showList' => true,
                'colors' => $colors(['headerBg' => '#f3ead9', 'bg' => '#faf5ea',
                    'text' => '#3d2c1e', 'accent' => '#9a3412', 'day' => '#3d2c1e',
                    'sunday' => '#b91c1c', 'title' => '#3d2c1e',
                    'subtitle' => '#7c5c3e', 'joint' => '#a16207']),
            ]),
            $preset('masjid-agung', __('Grand Mosque Poster', $t), [
                'layout' => 'twelve-poster', 'font' => 'g:Playfair Display',
                'size' => 'standard', 'headerStyle' => 'flat',
                'titleAlign' => 'center', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'ring',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => false,
                'colors' => $colors(['headerBg' => '#064e3b', 'bg' => '#f7f5ec',
                    'text' => '#12312a', 'accent' => '#c19a3d', 'day' => '#12312a',
                    'friday' => '#047857', 'sunday' => '#b91c1c',
                    'subtitle' => '#cfe3d8']),
            ]),
            $preset('galeri-putih', __('White Gallery', $t), [
                'layout' => 'month', 'font' => 'g:Inter', 'size' => 'standard',
                'headerStyle' => 'flat', 'titleAlign' => 'left',
                'accentStyle' => 'none', 'gridStyle' => 'lines',
                'holidayStyle' => 'dot', 'weekStart' => 'monday',
                'showHeader' => false, 'showList' => true,
                'colors' => $colors(['headerBg' => '#ffffff', 'bg' => '#ffffff',
                    'text' => '#171717', 'accent' => '#171717', 'day' => '#262626',
                    'saturday' => '#737373', 'sunday' => '#dc2626',
                    'title' => '#171717', 'subtitle' => '#737373']),
            ]),
            $preset('arsip-korporat', __('Corporate Archive', $t), [
                'layout' => 'twelve-grid', 'font' => 'g:Inter', 'size' => 'large',
                'headerStyle' => 'flat', 'titleAlign' => 'left',
                'accentStyle' => 'bar', 'gridStyle' => 'lines',
                'holidayStyle' => 'fill', 'weekStart' => 'monday',
                'showHeader' => true, 'showList' => false,
                'colors' => $colors(['headerBg' => '#1e3a5f', 'bg' => '#f8fafc',
                    'text' => '#1e293b', 'accent' => '#d97706', 'day' => '#1e293b',
                    'saturday' => '#64748b', 'sunday' => '#b91c1c',
                    'subtitle' => '#bfdbfe']),
            ]),
            $preset('sawah-subuh', __('Dawn Rice Field', $t), [
                'layout' => 'three-months', 'font' => 'g:Plus Jakarta Sans',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'fill',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => true,
                'colors' => $colors(['headerBg' => '#365314', 'bg' => '#fbfaf3',
                    'text' => '#2a3316', 'accent' => '#ca8a04', 'day' => '#2a3316',
                    'friday' => '#4d7c0f', 'sunday' => '#c2410c',
                    'subtitle' => '#e7ecc8']),
            ]),
            $preset('panel-pesisir', __('Coastal Panel', $t), [
                'layout' => 'month-side', 'font' => 'g:Montserrat',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'fill',
                'weekStart' => 'sunday', 'showHeader' => true, 'showList' => true,
                'colors' => $colors(['headerBg' => '#0f4c5c', 'bg' => '#fdf8ee',
                    'text' => '#173a42', 'accent' => '#e76f51', 'day' => '#173a42',
                    'saturday' => '#5f7a80', 'sunday' => '#c2410c',
                    'subtitle' => '#cde3e0']),
            ]),
            $preset('malam-elegan', __('Elegant Night', $t), [
                'layout' => 'two-months', 'font' => 'g:Playfair Display',
                'size' => 'standard', 'headerStyle' => 'flat',
                'titleAlign' => 'center', 'accentStyle' => 'rule',
                'gridStyle' => 'lines', 'holidayStyle' => 'ring',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => true,
                'colors' => $colors(['headerBg' => '#1c1917', 'bg' => '#faf8f2',
                    'text' => '#292524', 'accent' => '#b08d3e', 'day' => '#292524',
                    'saturday' => '#78716c', 'sunday' => '#991b1b',
                    'subtitle' => '#d6cdb8']),
            ]),
            $preset('bata-nusantara', __('Nusantara Brick', $t), [
                'layout' => 'six-months', 'font' => 'g:Oswald', 'size' => 'large',
                'headerStyle' => 'flat', 'titleAlign' => 'left',
                'accentStyle' => 'bar', 'gridStyle' => 'cells',
                'holidayStyle' => 'fill', 'weekStart' => 'monday',
                'showHeader' => true, 'showList' => false,
                'colors' => $colors(['headerBg' => '#7c2d12', 'bg' => '#fffaf0',
                    'text' => '#431407', 'accent' => '#d97706', 'day' => '#431407',
                    'saturday' => '#9a6a4a', 'sunday' => '#b91c1c',
                    'subtitle' => '#fed7aa']),
            ]),
            $preset('studio-mono', __('Mono Studio', $t), [
                'layout' => 'month', 'font' => 'g:JetBrains Mono',
                'size' => 'standard', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'rule',
                'gridStyle' => 'cells', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => true,
                'colors' => $colors(['headerBg' => '#fafafa', 'bg' => '#ffffff',
                    'text' => '#111111', 'accent' => '#111111', 'day' => '#111111',
                    'saturday' => '#737373', 'sunday' => '#dc2626',
                    'title' => '#111111', 'subtitle' => '#525252']),
            ]),
        ];
    }

    /** @return array<string, string> */
    public static function labels(): array
    {
        return [
            'national' => __('National holiday', 'padangkita-calendar-page'),
            'joint_leave' => __('Joint leave', 'padangkita-calendar-page'),
            'source' => __('Source', 'padangkita-calendar-page'),
            'no_holidays' => __('No public holidays in this period.', 'padangkita-calendar-page'),
            'not_decreed' => __('Holiday decree for %d has not been issued yet.', 'padangkita-calendar-page'),
            'showing' => __('Showing holidays:', 'padangkita-calendar-page'),
            'preparing' => __('Preparing export...', 'padangkita-calendar-page'),
            'export_failed' => __('Export failed. Please try again.', 'padangkita-calendar-page'),
            'today' => __('Today', 'padangkita-calendar-page'),
            'edit_text' => __('Edit text', 'padangkita-calendar-page'),
            'font_size' => __('Size', 'padangkita-calendar-page'),
            'font' => __('Font', 'padangkita-calendar-page'),
            'system_fonts' => __('System fonts', 'padangkita-calendar-page'),
            'google_fonts' => __('Google Fonts', 'padangkita-calendar-page'),
            'custom_fonts' => __('Your fonts', 'padangkita-calendar-page'),
            'upload_custom_font' => __('Upload custom font', 'padangkita-calendar-page'),
            'custom_font_hint' => __('WOFF2, WOFF, TTF, or OTF up to 5 MB. Stored only in your browser, never uploaded to the server.', 'padangkita-calendar-page'),
            'custom_font_drop' => __('Drag and drop a font file here, or', 'padangkita-calendar-page'),
            'font_invalid' => __('That file is not a supported font (WOFF2, WOFF, TTF, OTF).', 'padangkita-calendar-page'),
            'font_too_large' => __('Font file is too large (max 5 MB).', 'padangkita-calendar-page'),
            'font_load_failed' => __('Font could not be loaded, using a fallback font.', 'padangkita-calendar-page'),
            'delete_font' => __('Delete font', 'padangkita-calendar-page'),
            'font_search' => __('Search fonts, or type any Google Fonts family name', 'padangkita-calendar-page'),
            'font_fetch' => __('Fetch from Google Fonts', 'padangkita-calendar-page'),
            'font_fetching' => __('Fetching...', 'padangkita-calendar-page'),
            'font_not_found' => __('Google Fonts family "%s" was not found. Check the spelling.', 'padangkita-calendar-page'),
            'font_no_results' => __('No matching font here. Fetch it from Google Fonts instead:', 'padangkita-calendar-page'),
            'font_all' => __('All', 'padangkita-calendar-page'),
            'font_preview' => __('Calendar 2027', 'padangkita-calendar-page'),
            'choose_color' => __('Choose color', 'padangkita-calendar-page'),
            'hex_color' => __('Hex', 'padangkita-calendar-page'),
            'hue' => __('Hue', 'padangkita-calendar-page'),
            'saturation' => __('Saturation', 'padangkita-calendar-page'),
            'lightness' => __('Lightness', 'padangkita-calendar-page'),
            'font_categories' => [
                'sans' => __('Sans', 'padangkita-calendar-page'),
                'serif' => __('Serif', 'padangkita-calendar-page'),
                'display' => __('Display', 'padangkita-calendar-page'),
                'handwriting' => __('Handwriting', 'padangkita-calendar-page'),
                'mono' => __('Mono', 'padangkita-calendar-page'),
                'rounded' => __('Rounded', 'padangkita-calendar-page'),
            ],
            'color' => __('Color', 'padangkita-calendar-page'),
            'bold' => __('Bold', 'padangkita-calendar-page'),
            'align' => __('Align', 'padangkita-calendar-page'),
            'left' => __('Left', 'padangkita-calendar-page'),
            'center' => __('Center', 'padangkita-calendar-page'),
            'right' => __('Right', 'padangkita-calendar-page'),
            'upload_replace' => __('Upload / replace image', 'padangkita-calendar-page'),
            'remove_image' => __('Remove image', 'padangkita-calendar-page'),
            'fit' => __('Fit', 'padangkita-calendar-page'),
            'cover' => __('Cover', 'padangkita-calendar-page'),
            'contain' => __('Contain', 'padangkita-calendar-page'),
            'delete' => __('Delete', 'padangkita-calendar-page'),
            'hide' => __('Hide', 'padangkita-calendar-page'),
            'layout_model' => __('Layout model', 'padangkita-calendar-page'),
            'calendar_hint' => __('Day colors and holidays are in the side panel.', 'padangkita-calendar-page'),
            'saved' => __('Saved in your browser', 'padangkita-calendar-page'),
            'saving' => __('Saving...', 'padangkita-calendar-page'),
            'storage_unavailable' => __('Browser storage unavailable, design kept for this visit only.', 'padangkita-calendar-page'),
            'selected' => __('Selected:', 'padangkita-calendar-page'),
            'duplicate' => __('Duplicate', 'padangkita-calendar-page'),
            'bring_to_front' => __('Bring to front', 'padangkita-calendar-page'),
            'bring_forward' => __('Bring forward', 'padangkita-calendar-page'),
            'send_backward' => __('Send backward', 'padangkita-calendar-page'),
            'send_to_back' => __('Send to back', 'padangkita-calendar-page'),
            'images_selected' => __('%d images selected', 'padangkita-calendar-page'),
            'add_text' => __('Add text', 'padangkita-calendar-page'),
            'add_image' => __('Add image', 'padangkita-calendar-page'),
            'templates' => __('Templates', 'padangkita-calendar-page'),
            'reset_view' => __('Reset view', 'padangkita-calendar-page'),
            'year' => __('Year', 'padangkita-calendar-page'),
            'country' => __('Country', 'padangkita-calendar-page'),
            'change_color' => __('Change color', 'padangkita-calendar-page'),
            'bg_light' => __('Light', 'padangkita-calendar-page'),
            'bg_dark' => __('Dark', 'padangkita-calendar-page'),
            'bg_transparent' => __('Transparent', 'padangkita-calendar-page'),
            'bg_pattern' => __('Background pattern', 'padangkita-calendar-page'),
            'pattern_plain' => __('Plain', 'padangkita-calendar-page'),
            'pattern_dots' => __('Dots', 'padangkita-calendar-page'),
            'pattern_grid' => __('Grid', 'padangkita-calendar-page'),
            'pattern_checker' => __('Checkerboard', 'padangkita-calendar-page'),
            'transparent_white_note' => __('Transparent background is exported as white in PDF and print.', 'padangkita-calendar-page'),
            'restore' => __('Restore', 'padangkita-calendar-page'),
            'no_history' => __('No snapshots yet.', 'padangkita-calendar-page'),
            'elements' => [
                'background' => __('Background', 'padangkita-calendar-page'),
                'headerImage' => __('Header image', 'padangkita-calendar-page'),
                'title' => __('Title', 'padangkita-calendar-page'),
                'subtitle' => __('Subtitle', 'padangkita-calendar-page'),
                'calendar' => __('Calendar', 'padangkita-calendar-page'),
                'list' => __('Holiday list', 'padangkita-calendar-page'),
                'footer' => __('Footer text', 'padangkita-calendar-page'),
                'image' => __('Image', 'padangkita-calendar-page'),
                'text' => __('Text', 'padangkita-calendar-page'),
            ],
        ];
    }

    public static function render(string $pageTitle = ''): string
    {
        $defaults = self::defaults($pageTitle);
        $today = Frontend::today();
        $holidays = Holidays::all($defaults['country']);
        $payload = self::payload($defaults, $holidays);
        $title = $pageTitle !== '' ? $pageTitle
            : __('Calendar Builder', 'padangkita-calendar-page');

        $html = '<div class="pkcal-tool" data-pkcal-root>';
        $html .= '<div class="pkcal-tool__head"><h1 class="pkcal-tool__title">'
            . esc_html($title) . '</h1>'
            . '<p class="pkcal-tool__subtitle">' . esc_html($defaults['subtitle']) . '</p></div>';
        $html .= '<section class="pkcal-app" data-pkcal-app aria-label="'
            . esc_attr__('Calendar preview and export', 'padangkita-calendar-page') . '">';
        $html .= self::topbarHtml($title);
        $html .= '<p class="pkcal-stage__status" data-pkcal-status aria-live="polite"></p>';
        $aria = sprintf(
            /* translators: %s: calendar title. */
            __('Calendar preview: %s', 'padangkita-calendar-page'),
            $title
        );
        $html .= '<div class="pkcal-viewport" data-pkcal-viewport>'
            . '<div class="pkcal-transform" data-pkcal-transform>'
            . '<div class="pkcal-canvas-box" data-pkcal-canvas-box>'
            . '<canvas class="pkcal-canvas"'
            . ' data-pkcal-canvas role="img" aria-label="' . esc_attr($aria) . '"'
            . ' width="900" height="900"></canvas>'
            . '<div class="pkcal-overlay" data-pkcal-overlay></div>'
            . '<textarea class="pkcal-inline-editor" data-pkcal-inline-editor hidden'
            . ' aria-label="' . esc_attr__('Edit text', 'padangkita-calendar-page')
            . '"></textarea>'
            . '</div></div>'
            . '<div class="pkcal-toolbar" data-pkcal-toolbar hidden></div>'
            . self::panelHtml($defaults)
            . '<button type="button" class="pkcal-topbar-expand" data-pkcal-topbar-expand hidden'
            . ' aria-label="' . esc_attr__('Show toolbar', 'padangkita-calendar-page') . '">'
            . '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"'
            . ' stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg></button>'
            . '<button type="button" class="pkcal-btn pkcal-preview-exit" data-pkcal-preview-exit hidden>'
            . esc_html__('Exit preview', 'padangkita-calendar-page') . '</button>'
            . '<div class="pkcal-preloader" data-pkcal-preloader role="status">'
            . '<span class="pkcal-preloader__spinner" aria-hidden="true"></span>'
            . '<span>' . esc_html__('Preparing your calendar...', 'padangkita-calendar-page')
            . '</span></div>'
            . '</div>';
        $html .= '</section>';
        $html .= '<script type="application/json" data-pkcal-config>'
            . wp_json_encode($payload) . '</script>';
        $html .= '<noscript><style>.pkcal-app{display:none}'
            . '.pkcal-fallback{display:block}</style></noscript>';
        $html .= '<div class="pkcal-fallback">'
            . self::monthHtml((int) $today->format('Y'), (int) $today->format('n'), $holidays)
            . '</div>';
        $html .= self::holidayListHtml($defaults, $holidays);
        $html .= self::templatesPopupHtml();
        $html .= self::editorPopupsHtml();
        $html .= '</div>';
        return $html;
    }

    /**
     * @param array<string, mixed> $defaults
     * @param array<string, array{name:string, type:string}> $holidays
     * @return array<string, mixed>
     */
    public static function payload(array $defaults, array $holidays): array
    {
        $years = Admin::allowedYears();
        $decrees = [];
        foreach (Holidays::years($defaults['country']) as $year => $pack) {
            if (!in_array($year, $years, true)) {
                continue;
            }
            $decrees[(string) $year] = [
                'decree' => (string) $pack['decree'],
                'source' => (string) $pack['source'],
            ];
        }
        $holidays = array_filter(
            $holidays,
            static fn (string $iso): bool => in_array((int) substr($iso, 0, 4), $years, true),
            ARRAY_FILTER_USE_KEY
        );
        return [
            'defaults' => $defaults,
            'years' => $years,
            'templates' => self::templates(),
            'today' => Frontend::today()->format('Y-m-d'),
            'countries' => Admin::supportedCountries(),
            'languages' => array_intersect_key(Admin::LANGUAGES, array_flip(Admin::supported()['languages'])),
            'siteLocale' => get_locale(),
            'monthCounts' => self::MONTH_COUNTS,
            'layouts' => self::layouts(),
            'fonts' => self::FONTS,
            'fontLabels' => [
                'sans' => __('Sans', 'padangkita-calendar-page'),
                'serif' => __('Serif', 'padangkita-calendar-page'),
                'rounded' => __('Rounded', 'padangkita-calendar-page'),
                'mono' => __('Mono', 'padangkita-calendar-page'),
                'display' => __('Condensed display', 'padangkita-calendar-page'),
            ],
            'googleFonts' => self::GOOGLE_FONTS,
            'names' => [
                'id' => ['months' => self::monthNames('id'), 'days' => self::dayNames('id')],
                'en' => ['months' => self::monthNames('en'), 'days' => self::dayNames('en')],
            ],
            'holidays' => $holidays,
            'decrees' => $decrees,
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'pdfUrl' => PKCAL_URL . 'assets/vendor/jspdf-2.5.2.umd.min.js',
            'labels' => self::labels(),
        ];
    }

    /** @return string[] January first. */
    public static function monthNames(string $language): array
    {
        return $language === 'en'
            ? ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December']
            : ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
                'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    }

    /** @return string[] Monday first abbreviations. */
    public static function dayNames(string $language): array
    {
        return $language === 'en'
            ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            : ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
    }

    private static function editorPopupsHtml(): string
    {
        $t = 'padangkita-calendar-page';
        $close = '<button type="button" class="pkcal-icon-btn pkcal-close-btn" data-pkcal-popup-close'
            . ' aria-label="' . esc_attr__('Close', $t) . '">&times;</button>';
        $html = '<div class="pkcal-popup" data-pkcal-upload hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-popup-close></div>'
            . '<div class="pkcal-popup__card pkcal-popup__card--small" role="dialog" aria-modal="true"'
            . ' aria-labelledby="pkcal-upload-title">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-upload-title">'
            . esc_html__('Upload image', $t) . '</h2>' . $close . '</div>'
            . '<div class="pkcal-dropzone" data-pkcal-dropzone tabindex="0" role="button"'
            . ' aria-label="' . esc_attr__('Upload image', $t) . '">'
            . self::dropzoneIcon('image')
            . '<p class="pkcal-dropzone__title">'
            . esc_html__('Drag and drop an image here', $t) . '</p>'
            . '<p class="pkcal-dropzone__or">' . esc_html__('or', $t) . '</p>'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary" data-pkcal-upload-pick>'
            . esc_html__('Choose file', $t) . '</button>'
            . '<input type="file" accept="image/*" multiple data-pkcal-upload-input hidden>'
            . '<p class="pkcal-dropzone__hint">'
            . esc_html__('Large images are compressed in your browser before use. Nothing is uploaded to the server.', $t)
            . '</p></div>'
            . '<div class="pkcal-upload-preview" data-pkcal-upload-preview hidden>'
            . '<img alt="" data-pkcal-upload-img>'
            . '<p data-pkcal-upload-sizes></p></div>'
            . '<div class="pkcal-popup__actions">'
            . '<button type="button" class="pkcal-btn pkcal-btn--ghost" data-pkcal-popup-close>'
            . esc_html__('Cancel', $t) . '</button>'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary" data-pkcal-upload-use disabled>'
            . esc_html__('Use image', $t) . '</button>'
            . '</div></div></div>';
        $html .= '<div class="pkcal-popup" data-pkcal-confirm hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-popup-close></div>'
            . '<div class="pkcal-popup__card pkcal-popup__card--small" role="dialog" aria-modal="true"'
            . ' aria-labelledby="pkcal-confirm-title">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-confirm-title">'
            . esc_html__('Start a new design?', $t) . '</h2>' . $close . '</div>'
            . '<p class="pkcal-popup__hint">'
            . esc_html__('Your saved design in this browser will be deleted.', $t) . '</p>'
            . '<div class="pkcal-popup__actions">'
            . '<button type="button" class="pkcal-btn pkcal-btn--ghost" data-pkcal-popup-close>'
            . esc_html__('Cancel', $t) . '</button>'
            . '<button type="button" class="pkcal-btn pkcal-btn--danger" data-pkcal-confirm-reset>'
            . esc_html__('New design', $t) . '</button>'
            . '</div></div></div>';
        $html .= '<div class="pkcal-popup" data-pkcal-history hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-popup-close></div>'
            . '<div class="pkcal-popup__card" role="dialog" aria-modal="true"'
            . ' aria-labelledby="pkcal-history-title">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-history-title">'
            . esc_html__('History', $t) . '</h2>' . $close . '</div>'
            . '<p class="pkcal-popup__hint">'
            . esc_html__('Snapshots are stored only in your browser.', $t) . '</p>'
            . '<div class="pkcal-history" data-pkcal-history-list></div>'
            . '<div class="pkcal-popup__actions">'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary" data-pkcal-history-save>'
            . esc_html__('Save snapshot', $t) . '</button>'
            . '</div></div></div>';
        $html .= '<div class="pkcal-popup" data-pkcal-fonts hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-popup-close></div>'
            . '<div class="pkcal-popup__card" role="dialog" aria-modal="true"'
            . ' aria-labelledby="pkcal-fonts-title">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-fonts-title">'
            . esc_html__('Font', $t) . '</h2>' . $close . '</div>'
            . '<p class="pkcal-popup__hint">'
            . esc_html__('Pick a font, or type any Google Fonts family name and fetch it live.', $t)
            . '</p>'
            . '<div class="pkcal-font-search">'
            . '<span class="pkcal-font-search__icon" aria-hidden="true">'
            . '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"'
            . ' stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/>'
            . '<path d="m20 20-3.8-3.8"/></svg></span>'
            . '<input type="search" data-pkcal-font-search autocomplete="off"'
            . ' placeholder="' . esc_attr__('Search fonts, or type any Google Fonts family name', $t) . '"'
            . ' aria-label="' . esc_attr__('Search fonts, or type any Google Fonts family name', $t) . '">'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary" data-pkcal-font-fetch disabled>'
            . esc_html__('Fetch from Google Fonts', $t) . '</button></div>'
            . '<p class="pkcal-font-error" data-pkcal-font-error role="alert"></p>'
            . '<div class="pkcal-font-cats" data-pkcal-font-cats role="tablist"></div>'
            . '<div class="pkcal-font-list" data-pkcal-font-list></div>'
            . '<div class="pkcal-dropzone pkcal-font-dropzone" data-pkcal-font-dropzone tabindex="0"'
            . ' role="button" aria-label="' . esc_attr__('Upload custom font', $t) . '">'
            . self::dropzoneIcon('font')
            . '<p class="pkcal-dropzone__title">'
            . esc_html__('Drag and drop a font file here', $t) . '</p>'
            . '<p class="pkcal-dropzone__or">' . esc_html__('or', $t) . '</p>'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary" data-pkcal-font-upload>'
            . esc_html__('Upload custom font', $t) . '</button>'
            . '<input type="file" accept=".woff2,.woff,.ttf,.otf" data-pkcal-font-input hidden>'
            . '<p class="pkcal-dropzone__hint">'
            . esc_html__('WOFF2, WOFF, TTF, or OTF up to 5 MB. Stored only in your browser, never uploaded to the server.', $t)
            . '</p></div>'
            . '</div></div>';
        return $html;
    }

    private static function templatesPopupHtml(): string
    {
        $t = 'padangkita-calendar-page';
        $layouts = self::layouts();
        $html = '<div class="pkcal-popup" data-pkcal-templates hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-templates-close></div>'
            . '<div class="pkcal-popup__card pkcal-popup__card--templates" role="dialog"'
            . ' aria-modal="true" aria-labelledby="pkcal-templates-title">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-templates-title">'
            . esc_html__('Templates', $t) . '</h2>'
            . '<button type="button" class="pkcal-icon-btn pkcal-close-btn"'
            . ' data-pkcal-templates-close aria-label="'
            . esc_attr__('Close', $t) . '">&times;</button></div>'
            . '<p class="pkcal-popup__hint">'
            . esc_html__('Pick a template to preview it. Apply it, then keep customizing.', $t)
            . '</p><div class="pkcal-tpl"><div class="pkcal-tpl__list"'
            . ' role="listbox" aria-label="' . esc_attr__('Templates', $t) . '">';
        foreach (self::templates() as $template) {
            $settings = $template['settings'];
            $font = str_starts_with($settings['font'], 'g:')
                ? substr($settings['font'], 2) : $settings['font'];
            $meta = ($layouts[$settings['layout']] ?? $settings['layout'])
                . ' - ' . $font;
            $html .= '<button type="button" class="pkcal-tpl__row" role="option"'
                . ' aria-selected="false" data-pkcal-template="'
                . esc_attr($template['id']) . '">'
                . '<span class="pkcal-tpl__swatch" style="background:'
                . esc_attr($settings['colors']['headerBg']) . '">'
                . '<span style="background:'
                . esc_attr($settings['colors']['accent']) . '"></span></span>'
                . '<span class="pkcal-tpl__row-text">'
                . '<span class="pkcal-tpl__row-name">'
                . esc_html($template['name']) . '</span>'
                . '<span class="pkcal-tpl__row-meta">' . esc_html($meta)
                . '</span></span></button>';
        }
        $html .= '</div><div class="pkcal-tpl__preview">'
            . '<div class="pkcal-tpl__stage">'
            . '<canvas class="pkcal-tpl__canvas" data-pkcal-template-preview'
            . ' width="960" height="720" aria-hidden="true"></canvas></div>'
            . '<div class="pkcal-tpl__bar"><span class="pkcal-tpl__current">'
            . '<span class="pkcal-tpl__current-name" data-pkcal-template-name></span>'
            . '<span class="pkcal-tpl__current-meta" data-pkcal-template-meta></span>'
            . '</span><button type="button"'
            . ' class="pkcal-btn pkcal-btn--primary" data-pkcal-template-apply>'
            . esc_html__('Apply template', $t) . '</button></div>'
            . '</div></div></div></div>';
        return $html;
    }

    private static function topbarHtml(string $title): string
    {
        $t = 'padangkita-calendar-page';
        $icon = static function (string $path): string {
            return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"'
                . ' stroke="currentColor" stroke-width="2" stroke-linecap="round"'
                . ' stroke-linejoin="round" aria-hidden="true">' . $path . '</svg>';
        };
        $gear = $icon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9'
            . 'l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21'
            . 'a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1'
            . 'a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3'
            . 'a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1'
            . 'a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h0a1.7 1.7 0 0 0 1-1.5V3'
            . 'a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.9-.3l.1-.1'
            . 'a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v0a1.7 1.7 0 0 0 1.5 1h.1'
            . 'a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>');
        $btn = static function (string $attr, string $label, string $class = 'pkcal-btn'): string {
            return '<button type="button" class="' . $class . '" ' . $attr . '>'
                . esc_html($label) . '</button>';
        };
        $html = '<div class="pkcal-topbar">'
            . '<span class="pkcal-topbar__title">' . esc_html($title)
            . ' <span class="pkcal-stage__saved" data-pkcal-saved aria-live="polite"></span>'
            . ' <span class="pkcal-stage__note" data-pkcal-country-note></span></span>'
            . '<span class="pkcal-topbar__actions">'
            . $btn('data-pkcal-templates-open', __('Templates', $t))
            . $btn('data-pkcal-upload-open', __('Upload', $t))
            . $btn('data-pkcal-add-text', __('Add text', $t))
            . $btn('data-pkcal-add-image', __('Add image', $t))
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-undo'
            . ' aria-label="' . esc_attr__('Undo', $t) . '">'
            . $icon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>') . '</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-redo'
            . ' aria-label="' . esc_attr__('Redo', $t) . '">'
            . $icon('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>') . '</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-zoom-out'
            . ' aria-label="' . esc_attr__('Zoom out', $t) . '">'
            . $icon('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/>') . '</button>'
            . '<button type="button" class="pkcal-icon-btn pkcal-zoom-label" data-pkcal-zoom-fit'
            . ' aria-label="' . esc_attr__('Fit to screen', $t) . '">100%</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-zoom-in'
            . ' aria-label="' . esc_attr__('Zoom in', $t) . '">'
            . $icon('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>') . '</button>'
            . $btn('data-pkcal-preview', __('Preview', $t))
            . $btn('data-pkcal-history-open', __('History', $t))
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-gear'
            . ' aria-label="' . esc_attr__('Settings', $t) . '">' . $gear . '</button>'
            . $btn('data-pkcal-print', __('Print', $t))
            . $btn('data-pkcal-export-png', __('Export PNG', $t))
            . $btn('data-pkcal-export-pdf', __('Export PDF', $t), 'pkcal-btn pkcal-btn--primary')
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-topbar-collapse'
            . ' aria-label="' . esc_attr__('Hide toolbar', $t) . '">'
            . $icon('<path d="m18 15-6-6-6 6"/>') . '</button>'
            . '</span></div>';
        return $html;
    }

    /** @param array<string, mixed> $d */
    private static function panelHtml(array $d): string
    {
        $t = 'padangkita-calendar-page';
        $html = '<aside class="pkcal-panel" data-pkcal-panel hidden aria-label="'
            . esc_attr__('Calendar customization', 'padangkita-calendar-page') . '">';
        $html .= '<div class="pkcal-panel__head"><span class="pkcal-panel__heading">'
            . '<h2>' . esc_html__('Settings', $t) . '</h2>'
            . '<span class="pkcal-panel__sub">'
            . esc_html__('Changes apply instantly and are saved in your browser.', $t)
            . '</span></span>'
            . '<button type="button" class="pkcal-icon-btn pkcal-close-btn" data-pkcal-gear-close'
            . ' aria-label="' . esc_attr__('Close', $t) . '">'
            . '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"'
            . ' stroke-width="2.4" stroke-linecap="round" aria-hidden="true">'
            . '<path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
            . '<div class="pkcal-panel__body">';

        $html .= self::group(__('Layout', $t), true, 'layout',
            self::select('layout', __('Layout', $t), self::layouts(), $d['layout'])
            . self::select('year', __('Year', $t), self::yearOptions(), (string) $d['year'])
            . self::select('startMonth', __('Start month', $t),
                self::monthOptions(), (string) $d['startMonth'])
            . self::number('months', __('Months shown', $t), $d['months'], 1, 12)
            . self::select('size', __('Size', $t), [
                'compact' => __('Compact', $t), 'standard' => __('Standard', $t),
                'large' => __('Large', $t), 'full' => __('Full width', $t),
            ], $d['size'])
            . '<div class="pkcal-field"><span>' . esc_html__('Font', $t) . '</span>'
            . '<button type="button" class="pkcal-font-btn" data-pkcal-font-open>'
            . '<span class="pkcal-font-btn__aa" aria-hidden="true">Aa</span>'
            . '<span class="pkcal-font-btn__name" data-pkcal-font-current>'
            . esc_html__('Sans', $t) . '</span>'
            . '<span class="pkcal-dropdown__chev" aria-hidden="true"></span></button></div>'
            . self::select('weekStart', __('Week starts', $t), [
                'monday' => __('Monday', $t), 'sunday' => __('Sunday', $t),
            ], $d['weekStart']));

        $countryOptions = ['auto' => __('Automatic (my country)', $t), 'none' => __('No holidays', $t)];
        foreach (Admin::supportedCountries() as $code => $name) {
            $countryOptions[$code] = $name;
        }
        $html .= self::group(__('Holidays', $t), true, 'holiday',
            self::select('country', __('Country', $t), $countryOptions, 'auto')
            . self::select('language', __('Language', $t),
                array_intersect_key(Admin::LANGUAGES, array_flip(Admin::supported()['languages'])),
                $d['language'])
            . self::check('showHolidays', __('Show holidays', $t), true)
            . self::check('showList', __('Show holiday list', $t), true)
            . self::check('showToday', __('Mark today', $t), true));

        $html .= self::group(__('Header', $t), false, 'header',
            self::check('showHeader', __('Show header', $t), true)
            . self::text('headerTitle', __('Title', $t), $d['headerTitle'])
            . self::text('subtitle', __('Subtitle', $t), $d['subtitle'])
            . self::text('footerText', __('Footer text', $t), '')
            . self::file('headerImage', __('Header image', $t))
            . self::color('headerBg', __('Header background', $t), $d['colors']['headerBg']));

        $bgPresets = '<div class="pkcal-bg-presets" role="group" aria-label="'
            . esc_attr__('Layout background', $t) . '">';
        foreach ([
            'light' => __('Light', $t),
            'dark' => __('Dark', $t),
            'transparent' => __('Transparent', $t),
        ] as $preset => $label) {
            $bgPresets .= '<button type="button" class="pkcal-bg-preset"'
                . ' data-pkcal-bg-preset="' . $preset . '" aria-pressed="false">'
                . '<span class="pkcal-bg-preset__swatch pkcal-bg-preset__swatch--'
                . $preset . '" aria-hidden="true"></span>'
                . '<span>' . esc_html($label) . '</span></button>';
        }
        $bgPresets .= '</div>'
            . '<p class="pkcal-field__hint">'
            . esc_html__('Layout background only. Transparent stays transparent in PNG export and shows as a checkerboard here; PDF and print use white.', $t)
            . '</p>';
        $html .= self::group(__('Background', $t), false, 'background',
            $bgPresets
            . self::color('bg', __('Background color', $t), $d['colors']['bg'])
            . self::select('bgPattern', __('Background pattern', $t), [
                'plain' => __('Plain', $t),
                'dots' => __('Dots', $t),
                'grid' => __('Grid', $t),
                'checker' => __('Checkerboard', $t),
            ], $d['bgPattern'])
            . self::color('bgPattern', __('Pattern color', $t), $d['colors']['bgPattern'])
            . self::file('bgImage', __('Background image', $t)));

        $colorFields = [
            'text' => __('Text', $t), 'accent' => __('Accent', $t),
            'day' => __('Default day', $t), 'friday' => __('Friday', $t),
            'saturday' => __('Saturday', $t), 'sunday' => __('Sunday', $t),
            'holiday' => __('Holiday', $t), 'joint' => __('Joint leave', $t),
            'title' => __('Header title', $t), 'subtitle' => __('Header subtitle', $t),
        ];
        $colors = '';
        foreach ($colorFields as $key => $label) {
            $colors .= self::color($key, $label, $d['colors'][$key]);
        }
        $html .= self::group(__('Colors', $t), false, 'colors', $colors);

        $names = '<p class="pkcal-field__hint">'
            . esc_html__('Leave empty to use the language default.', $t) . '</p>';
        foreach (self::dayNames('en') as $i => $label) {
            $names .= self::text('dayName' . $i, $label, '', 'data-pkcal-day-name="' . $i . '"');
        }
        $html .= self::group(__('Day names', $t), false, 'names', $names);

        $html .= '</div><div class="pkcal-panel__foot">'
            . '<button type="button" class="pkcal-btn pkcal-btn--ghost" data-pkcal-reset>'
            . esc_html__('Reset to start', $t) . '</button></div>';
        $html .= '</aside>';
        return $html;
    }

    private static function group(string $title, bool $open, string $icon, string $fields): string
    {
        $paths = [
            'layout' => '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>',
            'holiday' => '<path d="M12 21s-7-4.6-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6C19 16.4 12 21 12 21z"/>',
            'header' => '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/>',
            'background' => '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.6"/><path d="m5 19 5-5 3 3 3-3 3 3"/>',
            'colors' => '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="16" cy="10" r="1.3"/>',
            'names' => '<path d="M5 6h14M5 12h14M5 18h8"/>',
        ];
        $svg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none"'
            . ' stroke="currentColor" stroke-width="2" stroke-linecap="round"'
            . ' stroke-linejoin="round" aria-hidden="true">'
            . ($paths[$icon] ?? $paths['layout']) . '</svg>';
        return '<details class="pkcal-group"' . ($open ? ' open' : '') . '>'
            . '<summary><span class="pkcal-group__icon">' . $svg . '</span>'
            . '<span class="pkcal-group__title">' . esc_html($title) . '</span>'
            . '<span class="pkcal-group__chev" aria-hidden="true"></span></summary>'
            . '<div class="pkcal-group__fields">' . $fields . '</div></details>';
    }

    /*
     * Custom dropdown, never a native select: glass trigger plus a
     * custom popup list wired in calendar-canvas.js (keyboard,
     * outside click, flip-up positioning).
     *
     * @param array<string, string> $options
     */
    private static function select(string $key, string $label, array $options, string $value): string
    {
        $html = '<div class="pkcal-field"><span>' . esc_html($label) . '</span>'
            . '<div class="pkcal-dropdown" data-pkcal-dropdown'
            . ' data-pkcal-setting="' . esc_attr($key) . '"'
            . ' data-value="' . esc_attr($value) . '">'
            . '<button type="button" class="pkcal-dropdown__trigger"'
            . ' aria-haspopup="listbox" aria-expanded="false"'
            . ' aria-label="' . esc_attr($label) . '">'
            . '<span class="pkcal-dropdown__value">'
            . esc_html($options[$value] ?? $value) . '</span>'
            . '<span class="pkcal-dropdown__chev" aria-hidden="true"></span></button>'
            . '<div class="pkcal-dropdown__menu" role="listbox" hidden>';
        foreach ($options as $optionValue => $optionLabel) {
            $selected = (string) $optionValue === $value;
            $html .= '<button type="button" class="pkcal-dropdown__option'
                . ($selected ? ' is-selected' : '') . '" role="option"'
                . ' aria-selected="' . ($selected ? 'true' : 'false') . '"'
                . ' data-value="' . esc_attr((string) $optionValue) . '">'
                . '<span>' . esc_html($optionLabel) . '</span>'
                . '<span class="pkcal-dropdown__check" aria-hidden="true"></span></button>';
        }
        return $html . '</div></div></div>';
    }

    private static function number(string $key, string $label, int $value, int $min, int $max): string
    {
        return '<label class="pkcal-field"><span>' . esc_html($label) . '</span>'
            . '<input type="number" data-pkcal-setting="' . esc_attr($key) . '"'
            . ' value="' . $value . '" min="' . $min . '" max="' . $max . '"></label>';
    }

    private static function text(string $key, string $label, string $value, string $extra = ''): string
    {
        return '<label class="pkcal-field"><span>' . esc_html($label) . '</span>'
            . '<input type="text" data-pkcal-setting="' . esc_attr($key) . '"'
            . ($extra !== '' ? ' ' . $extra : '')
            . ' value="' . esc_attr($value) . '"></label>';
    }

    /* Custom swatch button; palette/hex/HSL popover lives in JS. */
    private static function color(string $key, string $label, string $value): string
    {
        return '<div class="pkcal-field pkcal-field--color"><span>' . esc_html($label) . '</span>'
            . '<button type="button" class="pkcal-swatch" data-pkcal-color="'
            . esc_attr($key) . '" data-value="' . esc_attr($value) . '"'
            . ' aria-haspopup="dialog" aria-expanded="false"'
            . ' aria-label="' . esc_attr($label) . '">'
            . '<span class="pkcal-swatch__chip" style="background:'
            . esc_attr($value) . '"></span>'
            . '<span class="pkcal-swatch__hex">' . esc_html(strtoupper($value)) . '</span>'
            . '</button></div>';
    }

    /* Styled upload button; the file input itself stays hidden. */
    private static function file(string $key, string $label): string
    {
        $t = 'padangkita-calendar-page';
        return '<div class="pkcal-field"><span>' . esc_html($label) . '</span>'
            . '<span class="pkcal-file-pick">'
            . '<button type="button" class="pkcal-btn pkcal-file-pick__btn"'
            . ' data-pkcal-file-pick="' . esc_attr($key) . '">'
            . '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"'
            . ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            . '<path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>'
            . esc_html__('Choose file', $t) . '</button>'
            . '<span class="pkcal-file-pick__name" data-pkcal-file-name="'
            . esc_attr($key) . '"></span>'
            . '<button type="button" class="pkcal-icon-btn pkcal-file-pick__clear"'
            . ' data-pkcal-clear-file="' . esc_attr($key) . '" hidden>'
            . esc_html__('Remove', $t) . '</button>'
            . '<input type="file" accept="image/*" data-pkcal-file="'
            . esc_attr($key) . '" hidden>'
            . '</span></div>';
    }

    /* Medallion icon shared by the upload and font dropzones. */
    private static function dropzoneIcon(string $kind): string
    {
        $path = $kind === 'font'
            ? '<path d="M5 20 12 4l7 16M7.6 14h8.8"/>'
            : '<rect x="3" y="5" width="18" height="14" rx="3"/>'
                . '<circle cx="8.5" cy="10" r="1.6"/><path d="m5 19 5-5 3 3 3-3 3 3"/>';
        return '<span class="pkcal-dropzone__icon" aria-hidden="true">'
            . '<svg viewBox="0 0 24 24" width="26" height="26" fill="none"'
            . ' stroke="currentColor" stroke-width="1.8" stroke-linecap="round"'
            . ' stroke-linejoin="round">' . $path . '</svg></span>';
    }

    private static function check(string $key, string $label, bool $checked): string
    {
        return '<label class="pkcal-field pkcal-field--check">'
            . '<input type="checkbox" data-pkcal-setting="' . esc_attr($key) . '"'
            . ($checked ? ' checked' : '') . '><span>' . esc_html($label) . '</span></label>';
    }

    /** @return array<string, string> Admin-supported years only. */
    private static function yearOptions(): array
    {
        $options = [];
        foreach (Admin::allowedYears() as $year) {
            $options[(string) $year] = (string) $year;
        }
        return $options;
    }

    /** @return array<string, string> */
    private static function monthOptions(): array
    {
        $options = [];
        foreach (self::monthNames('id') as $i => $name) {
            $options[(string) ($i + 1)] = $name;
        }
        return $options;
    }

    /** @param array<string, array{name:string, type:string}> $holidays */
    private static function monthHtml(int $year, int $month, array $holidays): string
    {
        $today = Frontend::today();
        $first = new DateTimeImmutable(sprintf('%04d-%02d-01', $year, $month), $today->getTimezone());
        $lead = (int) $first->format('N') - 1;
        $cells = (int) (ceil(($lead + (int) $first->format('t')) / 7) * 7);
        $cursor = $first->modify("-{$lead} days");
        $html = '<section><h2>' . esc_html(self::monthNames('id')[$month - 1] . ' ' . $year)
            . '</h2><div class="pkcal-fallback__grid">';
        for ($cell = 0; $cell < $cells; $cell++) {
            $iso = $cursor->format('Y-m-d');
            $holiday = $holidays[$iso] ?? null;
            $html .= '<span' . ($holiday ? ' title="' . esc_attr($holiday['name']) . '"' : '')
                . '>' . esc_html($cursor->format('j')) . '</span>';
            $cursor = $cursor->modify('+1 day');
        }
        return $html . '</div></section>';
    }

    /**
     * @param array<string, mixed> $defaults
     * @param array<string, array{name:string, type:string}> $holidays
     */
    private static function holidayListHtml(array $defaults, array $holidays): string
    {
        $today = Frontend::today();
        $prefix = $today->format('Y-m-');
        $html = '<div class="pkcal-seo-list"><h2>'
            . esc_html__('Public holidays this month', 'padangkita-calendar-page') . '</h2><ul>';
        $found = false;
        foreach ($holidays as $iso => $holiday) {
            if (!str_starts_with($iso, $prefix)) {
                continue;
            }
            $found = true;
            $html .= '<li>' . esc_html(self::humanDate($iso)) . ' - '
                . esc_html($holiday['name']) . ' ('
                . esc_html($holiday['type'] === 'joint_leave'
                    ? __('Joint leave', 'padangkita-calendar-page')
                    : __('National holiday', 'padangkita-calendar-page'))
                . ')</li>';
        }
        if (!$found) {
            $html .= '<li>' . esc_html__('No public holidays in this period.', 'padangkita-calendar-page') . '</li>';
        }
        $html .= '</ul>';
        $decree = Holidays::decree($defaults['country'], (int) $today->format('Y'));
        if ($decree !== null && $decree['decree'] !== '') {
            $html .= '<p>' . esc_html($decree['decree']);
            if ($decree['source'] !== '') {
                $html .= ' - <a href="' . esc_url($decree['source'])
                    . '" target="_blank" rel="noopener">'
                    . esc_html__('Source', 'padangkita-calendar-page') . '</a>';
            }
            $html .= '</p>';
        }
        return $html . '</div>';
    }

    public static function humanDate(string $iso): string
    {
        $parts = explode('-', $iso);
        if (count($parts) !== 3) {
            return $iso;
        }
        return (int) $parts[2] . ' ' . self::monthNames('id')[(int) $parts[1] - 1] . ' ' . $parts[0];
    }
}
