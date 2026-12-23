<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

use DateTimeImmutable;

/*
 * Server shell for the client-side calendar tool: builder panel markup,
 * canvas element, JSON payload with built-in defaults and the initial
 * country's holidays, plus real HTML heading around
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
        $supported = Admin::supported();
        $country = self::initialCountry();
        $countryChoice = count($supported['countries']) === 1
            ? $supported['countries'][0] : $supported['defaultCountry'];
        $defaultTitle = $supported['defaultTitle'] !== ''
            ? $supported['defaultTitle'] : trim((string) get_bloginfo('name'));
        if ($defaultTitle === '') {
            $defaultTitle = $pageTitle;
        }
        return [
            'layout' => 'twelve-grid',
            'months' => 12,
            'year' => Admin::defaultYear($today),
            'startMonth' => 1,
            'countryMode' => $countryChoice,
            'countryChoice' => $countryChoice,
            'country' => $country,
            'autoCountry' => self::autoCountry(),
            'language' => Admin::initialLanguage(),
            'templateId' => $supported['defaultTemplate'],
            'font' => 'g:Inter',
            'size' => 'standard',
            'weekStart' => 'monday',
            'headerTitle' => $defaultTitle,
            'subtitle' => $supported['defaultSubtitle'],
            'footerText' => $supported['defaultFooter'],
            'showHolidays' => true,
            'showList' => false,
            'holidayNotesMode' => 'off',
            'showLegend' => true,
            'showHeader' => true,
            'showToday' => true,
            'showHijri' => false,
            'showJavanese' => false,
            'showArabic' => false,
            'showAdjacent' => true,
            'bgMode' => 'color',
            'bgPattern' => 'plain',
            'headerStyle' => 'flat',
            'designStyle' => 'yeargrid',
            'titleAlign' => 'left',
            'accentStyle' => 'bar',
            'gridStyle' => 'none',
            'holidayStyle' => 'dot',
            'colors' => [
                'headerBg' => '#ffffff',
                'bg' => '#ffffff',
                'bgPattern' => '#e5e5e5',
                'text' => '#111111',
                'accent' => '#d92323',
                'day' => '#111111',
                'friday' => '#111111',
                'saturday' => '#2563eb',
                'sunday' => '#d92323',
                'holiday' => '#d92323',
                'joint' => '#b45309',
                'title' => '#111111',
                'subtitle' => '#555555',
            ],
            'typography' => self::typographyDefaults(),
            'sizePreset' => 'auto',
            'designWidth' => 0,
            'designHeight' => 0,
            'lockAspect' => true,
            'editLocked' => false,
            'dayNames' => ['', '', '', '', '', '', ''],
            'monthNames' => array_fill(0, 12, ''),
        ];
    }

    /*
     * A fixed admin default country wins. In automatic mode the first
     * guess comes before the browser reads /cdn-cgi/trace: Cloudflare
     * sets CF-IPCountry on proxied requests. Unknown, XX, and T1 have
     * no pack, so they fall back to Indonesia.
     */
    public static function initialCountry(): string
    {
        $supported = Admin::supported()['countries'];
        if (count($supported) === 1) {
            return $supported[0];
        }
        $default = Admin::supported()['defaultCountry'];
        if ($default === 'none'
            || Admin::isSupportedCountry($default)) {
            return $default;
        }
        return self::autoCountry();
    }

    /*
     * Country automatic mode resolves to: the Cloudflare country when
     * supported, otherwise Indonesia, otherwise the first supported
     * country. The label always names this detected or fallback
     * country, never a vague "my country".
     */
    public static function autoCountry(): string
    {
        $supported = Admin::supported()['countries'];
        if (count($supported) === 1) {
            return $supported[0];
        }
        $header = isset($_SERVER['HTTP_CF_IPCOUNTRY'])
            ? strtolower(trim((string) $_SERVER['HTTP_CF_IPCOUNTRY'])) : '';
        if (Admin::isSupportedCountry($header)) {
            return $header;
        }
        return in_array('id', $supported, true) ? 'id' : $supported[0];
    }

    /** @return array<string, string> */
    private static function countryOptions(): array
    {
        $auto = self::autoCountry();
        $options = [
            'auto' => sprintf(
                /* translators: %s: detected or fallback country name. */
                __('Automatic (%s)', 'padangkita-calendar-page'),
                Admin::supportedCountries()[$auto] ?? strtoupper($auto)
            ),
            'none' => __('No holidays', 'padangkita-calendar-page'),
        ];
        foreach (Admin::supportedCountries() as $code => $name) {
            $options[$code] = $name;
        }
        return $options;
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

    /** @return array<string, array{size:int, lineHeight:int, letterSpacing:int, bold:bool}> */
    public static function typographyDefaults(): array
    {
        return [
            'title' => ['size' => 100, 'lineHeight' => 110, 'letterSpacing' => 0, 'bold' => true],
            'subtitle' => ['size' => 100, 'lineHeight' => 130, 'letterSpacing' => 0, 'bold' => false],
            'month' => ['size' => 100, 'lineHeight' => 115, 'letterSpacing' => 0, 'bold' => true],
            'weekday' => ['size' => 100, 'lineHeight' => 115, 'letterSpacing' => 1, 'bold' => true],
            'day' => ['size' => 100, 'lineHeight' => 115, 'letterSpacing' => 0, 'bold' => false],
            'holiday' => ['size' => 100, 'lineHeight' => 120, 'letterSpacing' => 0, 'bold' => false],
            'list' => ['size' => 100, 'lineHeight' => 130, 'letterSpacing' => 0, 'bold' => false],
            'footer' => ['size' => 100, 'lineHeight' => 130, 'letterSpacing' => 0, 'bold' => false],
            'text' => ['size' => 100, 'lineHeight' => 118, 'letterSpacing' => 0, 'bold' => false],
        ];
    }

    /*
     * Template presets for the front-page gallery: design combos in
     * the spirit of printed wall and desk calendars. Colors and
     * gradients only, never external images. Applying one merges its
     * settings into the visitor state; year, country, language, and
     * header text stay theirs to keep customizing.
     *
     * @return array<int, array{id:string, name:string, category:string, settings:array<string, mixed>}>
     */
    public static function templates(): array
    {
        $t = 'padangkita-calendar-page';
        $preset = static function (string $id, string $name, string $category, array $settings): array {
            /* Holiday names sit under the month, never on the
             * date, so presets only carry the per-month choice. */
            $settings += ['showLegend' => true, 'showJavanese' => false];
            $settings['typography'] = array_replace_recursive(
                self::typographyDefaults(), $settings['typography'] ?? []);
            return ['id' => $id, 'name' => $name, 'category' => $category,
                'settings' => $settings];
        };
        $colors = static function (array $c): array {
            $colors = $c + ['friday' => $c['day'], 'saturday' => $c['day'],
                'holiday' => $c['sunday'], 'joint' => '#a16207',
                'title' => '#ffffff', 'subtitle' => '#e8eef7',
                'bgPattern' => '#d7e0ec'];
            /* Joint leave marker and legend must never share the
             * national holiday color. */
            if (strcasecmp($colors['joint'], $colors['holiday']) === 0) {
                $colors['joint'] = in_array(strtolower($colors['bg']),
                    ['#0a0a0a', '#09090b', '#18181b', '#0b1026'], true)
                    ? '#f59e0b' : '#b45309';
            }
            return $colors;
        };
        $make = static function (string $id, string $name, string $category,
            string $style, string $layout, string $font, array $c,
            array $extra = []) use ($preset, $colors): array {
            return $preset($id, $name, $category, array_merge([
                'designStyle' => $style, 'layout' => $layout, 'font' => $font,
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true,
                'showList' => true,
                'typography' => ['title' => ['size' => 112],
                    'subtitle' => ['size' => 106],
                    'month' => ['size' => 112, 'letterSpacing' => 1],
                    'weekday' => ['size' => 104, 'letterSpacing' => 2],
                    'day' => ['size' => 112, 'bold' => true],
                    'holiday' => ['size' => 122, 'bold' => true],
                    'list' => ['size' => 108]],
                'colors' => $colors($c),
            ], $extra));
        };
        $templates = [
            $preset('year-grid', __('Year Grid', $t), 'year', [
                'designStyle' => 'yeargrid',
                'layout' => 'twelve-grid', 'font' => 'g:Inter',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => false,
                'typography' => ['title' => ['size' => 110, 'letterSpacing' => 1],
                    'subtitle' => ['size' => 105],
                    'month' => ['size' => 115, 'letterSpacing' => 1],
                    'weekday' => ['size' => 105, 'letterSpacing' => 2],
                    'day' => ['size' => 120, 'bold' => true],
                    'holiday' => ['size' => 130, 'bold' => true]],
                'colors' => $colors(['headerBg' => '#ffffff', 'bg' => '#ffffff',
                    'text' => '#111111', 'accent' => '#d92323', 'day' => '#111111',
                    'saturday' => '#111111', 'sunday' => '#d92323',
                    'joint' => '#d92323', 'title' => '#111111',
                    'subtitle' => '#111111', 'bgPattern' => '#e5e5e5']),
            ]),
            $preset('modular-grid', __('Modular Grid', $t), 'year', [
                'designStyle' => 'modular',
                'layout' => 'twelve-grid', 'font' => 'g:Inter',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => true,
                'typography' => ['title' => ['size' => 120],
                    'subtitle' => ['size' => 105], 'month' => ['size' => 115],
                    'weekday' => ['size' => 105, 'letterSpacing' => 2],
                    'day' => ['size' => 110], 'holiday' => ['size' => 120],
                    'list' => ['size' => 110]],
                'colors' => $colors(['headerBg' => '#ffffff', 'bg' => '#ffffff',
                    'text' => '#111111', 'accent' => '#d92323', 'day' => '#111111',
                    'saturday' => '#111111', 'sunday' => '#d92323',
                    'joint' => '#d92323', 'title' => '#111111',
                    'subtitle' => '#555555', 'bgPattern' => '#e5e5e5']),
            ]),
            $preset('black-poster', __('Black Poster', $t), 'dark', [
                'designStyle' => 'blackposter',
                'layout' => 'twelve-poster', 'font' => 'g:Inter',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => true,
                'typography' => ['title' => ['size' => 115],
                    'subtitle' => ['size' => 105], 'month' => ['size' => 112],
                    'weekday' => ['size' => 105, 'letterSpacing' => 2],
                    'day' => ['size' => 112, 'bold' => true],
                    'holiday' => ['size' => 125, 'bold' => true],
                    'list' => ['size' => 108]],
                'colors' => $colors(['headerBg' => '#0a0a0a', 'bg' => '#0a0a0a',
                    'text' => '#f4f1e8', 'accent' => '#e0231c', 'day' => '#f4f1e8',
                    'friday' => '#f4f1e8', 'saturday' => '#f4f1e8',
                    'sunday' => '#e0231c', 'joint' => '#e0231c',
                    'title' => '#f4f1e8', 'subtitle' => '#f4f1e8',
                    'bgPattern' => '#262a33']),
            ]),
            $preset('red-frame', __('Red Split', $t), 'minimal', [
                'designStyle' => 'redframe',
                'layout' => 'six-months', 'font' => 'g:Inter',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'none',
                'gridStyle' => 'none', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => false,
                'typography' => ['title' => ['size' => 110],
                    'subtitle' => ['size' => 105], 'month' => ['size' => 112],
                    'weekday' => ['size' => 105, 'letterSpacing' => 2],
                    'day' => ['size' => 110], 'holiday' => ['size' => 120],
                    'list' => ['size' => 110]],
                'colors' => $colors(['headerBg' => '#ffffff', 'bg' => '#ffffff',
                    'text' => '#111111', 'accent' => '#d92323', 'day' => '#111111',
                    'saturday' => '#111111', 'sunday' => '#d92323',
                    'joint' => '#d92323', 'title' => '#111111',
                    'subtitle' => '#555555', 'bgPattern' => '#e5e5e5']),
            ]),
            $preset('bold-numerals', __('Bold Numerals', $t), 'month', [
                'designStyle' => 'numerals',
                'layout' => 'month', 'font' => 'g:Plus Jakarta Sans',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'rule',
                'gridStyle' => 'none', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => true,
                'typography' => ['title' => ['size' => 112],
                    'subtitle' => ['size' => 108], 'month' => ['size' => 112],
                    'weekday' => ['size' => 105, 'letterSpacing' => 2],
                    'day' => ['size' => 110, 'bold' => true],
                    'holiday' => ['size' => 122, 'bold' => true],
                    'list' => ['size' => 110]],
                'colors' => $colors(['headerBg' => '#f4efe6', 'bg' => '#f4efe6',
                    'text' => '#16130e', 'accent' => '#e85d04', 'day' => '#16130e',
                    'friday' => '#16130e', 'saturday' => '#16130e',
                    'sunday' => '#e85d04', 'joint' => '#e85d04',
                    'title' => '#16130e', 'subtitle' => '#5c5546',
                    'bgPattern' => '#e6ddcb']),
            ]),
            $preset('hero-photo', __('Hero Photo', $t), 'photo', [
                'designStyle' => 'hero',
                'layout' => 'month-side', 'font' => 'g:Playfair Display',
                'size' => 'large', 'headerStyle' => 'flat',
                'titleAlign' => 'left', 'accentStyle' => 'bar',
                'gridStyle' => 'none', 'holidayStyle' => 'dot',
                'weekStart' => 'monday', 'showHeader' => true, 'showList' => true,
                'typography' => ['title' => ['size' => 112],
                    'subtitle' => ['size' => 108], 'month' => ['size' => 112],
                    'weekday' => ['size' => 105, 'letterSpacing' => 2],
                    'day' => ['size' => 110, 'bold' => true],
                    'holiday' => ['size' => 122, 'bold' => true],
                    'list' => ['size' => 110]],
                'colors' => $colors(['headerBg' => '#d8cfc4', 'bg' => '#ffffff',
                    'text' => '#222222', 'accent' => '#b5502a', 'day' => '#222222',
                    'saturday' => '#222222', 'sunday' => '#b5502a',
                    'joint' => '#b5502a', 'title' => '#222222',
                    'subtitle' => '#222222', 'bgPattern' => '#e8e2d9']),
            ]),

            $make('swiss-annual', __('Swiss Annual', $t), 'year', 'yeargrid',
                'twelve-grid', 'g:Archivo', ['headerBg' => '#ffffff', 'bg' => '#ffffff',
                'text' => '#101828', 'accent' => '#0057ff', 'day' => '#101828',
                'sunday' => '#0057ff', 'joint' => '#0057ff', 'title' => '#101828',
                'subtitle' => '#475467', 'bgPattern' => '#e4e7ec']),
            $make('editorial-year', __('Editorial Year', $t), 'year', 'editorial',
                'twelve-poster', 'g:Fraunces', ['headerBg' => '#f7f2e9', 'bg' => '#f7f2e9',
                'text' => '#241c15', 'accent' => '#9a3412', 'day' => '#241c15',
                'sunday' => '#9a3412', 'joint' => '#b45309', 'title' => '#241c15',
                'subtitle' => '#6b5d4f', 'bgPattern' => '#e7dccb'],
                ['titleAlign' => 'center']),
            $make('bauhaus-year', __('Bauhaus Year', $t), 'colorful', 'bauhaus',
                'twelve-grid', 'g:Space Grotesk', ['headerBg' => '#f4f1ea', 'bg' => '#fbfaf7',
                'text' => '#171717', 'accent' => '#d92d20', 'day' => '#171717',
                'sunday' => '#d92d20', 'joint' => '#175cd3', 'title' => '#171717',
                'subtitle' => '#475467', 'bgPattern' => '#eae6dc']),
            $make('corporate-navy', __('Corporate Navy', $t), 'year', 'modular',
                'twelve-grid', 'g:Manrope', ['headerBg' => '#052962', 'bg' => '#ffffff',
                'text' => '#102a43', 'accent' => '#f4b942', 'day' => '#102a43',
                'sunday' => '#b42318', 'joint' => '#b54708', 'title' => '#ffffff',
                'subtitle' => '#d7e0ec', 'bgPattern' => '#d7e0ec']),
            $make('mono-annual', __('Mono Annual', $t), 'minimal', 'yeargrid',
                'twelve-grid', 'g:IBM Plex Mono', ['headerBg' => '#ffffff', 'bg' => '#ffffff',
                'text' => '#111111', 'accent' => '#111111', 'day' => '#111111',
                'sunday' => '#d92d20', 'joint' => '#d92d20', 'title' => '#111111',
                'subtitle' => '#555555', 'bgPattern' => '#e5e5e5'],
                ['holidayStyle' => 'ring']),
            $make('botanical-year', __('Botanical Year', $t), 'year', 'botanical',
                'twelve-grid', 'g:Lora', ['headerBg' => '#eef3e6', 'bg' => '#fbfcf7',
                'text' => '#24351f', 'accent' => '#4d7c0f', 'day' => '#24351f',
                'sunday' => '#b45309', 'joint' => '#65a30d', 'title' => '#24351f',
                'subtitle' => '#5b6b52', 'bgPattern' => '#dfe8d2']),
            $make('sunset-month', __('Sunset Month', $t), 'colorful', 'numerals',
                'month', 'g:Poppins', ['headerBg' => '#7c2d12', 'bg' => '#fff7ed',
                'text' => '#431407', 'accent' => '#ea580c', 'day' => '#431407',
                'sunday' => '#dc2626', 'joint' => '#ea580c', 'title' => '#ffffff',
                'subtitle' => '#ffedd5', 'bgPattern' => '#fed7aa'],
                ['headerStyle' => 'gradient']),
            $make('ocean-month', __('Ocean Month', $t), 'photo', 'ocean',
                'month-side', 'g:DM Sans', ['headerBg' => '#0c4a6e', 'bg' => '#f0f9ff',
                'text' => '#082f49', 'accent' => '#0284c7', 'day' => '#082f49',
                'sunday' => '#e11d48', 'joint' => '#0891b2', 'title' => '#ffffff',
                'subtitle' => '#e0f2fe', 'bgPattern' => '#bae6fd']),
            $make('pastel-month', __('Pastel Month', $t), 'colorful', 'pastel',
                'month', 'g:Poppins', ['headerBg' => '#fce7f3', 'bg' => '#fffafc',
                'text' => '#500f35', 'accent' => '#db2777', 'day' => '#500f35',
                'sunday' => '#db2777', 'joint' => '#9333ea', 'title' => '#500f35',
                'subtitle' => '#9d4e73', 'bgPattern' => '#fbcfe8'],
                ['titleAlign' => 'center']),
            $make('neon-month', __('Neon Month', $t), 'dark', 'neon',
                'month', 'g:Space Grotesk', ['headerBg' => '#09090b', 'bg' => '#09090b',
                'text' => '#fafafa', 'accent' => '#22d3ee', 'day' => '#fafafa',
                'friday' => '#fafafa', 'saturday' => '#fafafa',
                'sunday' => '#f472b6', 'joint' => '#a3e635', 'title' => '#fafafa',
                'subtitle' => '#a1a1aa', 'bgPattern' => '#27272a']),
            $make('serif-month', __('Serif Month', $t), 'month', 'editorial',
                'month', 'g:Source Serif 4', ['headerBg' => '#faf7f0', 'bg' => '#ffffff',
                'text' => '#292524', 'accent' => '#78716c', 'day' => '#292524',
                'sunday' => '#b91c1c', 'joint' => '#b45309', 'title' => '#292524',
                'subtitle' => '#78716c', 'bgPattern' => '#e7e5e4'],
                ['titleAlign' => 'center', 'holidayStyle' => 'ring']),
            $make('photo-landscape', __('Photo Landscape', $t), 'photo', 'hero',
                'month', 'g:Playfair Display', ['headerBg' => '#d8cfc4', 'bg' => '#ffffff',
                'text' => '#1c1917', 'accent' => '#166534', 'day' => '#1c1917',
                'sunday' => '#b91c1c', 'joint' => '#b45309', 'title' => '#1c1917',
                'subtitle' => '#57534e', 'bgPattern' => '#e7e5e4']),
            $make('clean-white', __('Clean White', $t), 'minimal', 'yeargrid',
                'six-months', 'g:Inter', ['headerBg' => '#ffffff', 'bg' => '#ffffff',
                'text' => '#18181b', 'accent' => '#a1a1aa', 'day' => '#18181b',
                'sunday' => '#dc2626', 'joint' => '#d97706', 'title' => '#18181b',
                'subtitle' => '#71717a', 'bgPattern' => '#e4e4e7'],
                ['showList' => false]),
            $make('nordic-quarter', __('Nordic Quarter', $t), 'minimal', 'modular',
                'three-months', 'g:Manrope', ['headerBg' => '#eef2f3', 'bg' => '#fbfcfc',
                'text' => '#22333b', 'accent' => '#5e8b7e', 'day' => '#22333b',
                'sunday' => '#c05621', 'joint' => '#5e8b7e', 'title' => '#22333b',
                'subtitle' => '#61727b', 'bgPattern' => '#d9e2e6']),
            $make('zen-pair', __('Zen Pair', $t), 'minimal', 'editorial',
                'two-months', 'g:Lora', ['headerBg' => '#f5f0e8', 'bg' => '#fdfbf7',
                'text' => '#33302a', 'accent' => '#8a7967', 'day' => '#33302a',
                'sunday' => '#a33b2e', 'joint' => '#8a7967', 'title' => '#33302a',
                'subtitle' => '#7a7264', 'bgPattern' => '#e8e0d2'],
                ['titleAlign' => 'center']),
            $make('type-only', __('Type Only', $t), 'month', 'numerals',
                'six-months', 'g:Archivo', ['headerBg' => '#ffffff', 'bg' => '#ffffff',
                'text' => '#000000', 'accent' => '#000000', 'day' => '#000000',
                'sunday' => '#d92d20', 'joint' => '#d92d20', 'title' => '#000000',
                'subtitle' => '#525252', 'bgPattern' => '#e5e5e5'],
                ['showList' => false]),
            $make('midnight-grid', __('Midnight Grid', $t), 'dark', 'blackposter',
                'twelve-grid', 'g:Space Grotesk', ['headerBg' => '#0b1026', 'bg' => '#0b1026',
                'text' => '#e0e7ff', 'accent' => '#818cf8', 'day' => '#e0e7ff',
                'friday' => '#e0e7ff', 'saturday' => '#e0e7ff',
                'sunday' => '#fb7185', 'joint' => '#fbbf24', 'title' => '#ffffff',
                'subtitle' => '#a5b4fc', 'bgPattern' => '#1e2447']),
            $make('charcoal-poster', __('Charcoal Poster', $t), 'month', 'blackposter',
                'month', 'g:Archivo', ['headerBg' => '#18181b', 'bg' => '#18181b',
                'text' => '#fafafa', 'accent' => '#facc15', 'day' => '#fafafa',
                'friday' => '#fafafa', 'saturday' => '#fafafa',
                'sunday' => '#f87171', 'joint' => '#facc15', 'title' => '#fafafa',
                'subtitle' => '#d4d4d8', 'bgPattern' => '#27272a']),
            $make('watercolor-month', __('Watercolor Month', $t), 'month', 'pastel',
                'month-side', 'g:Fraunces', ['headerBg' => '#e0f2fe', 'bg' => '#fffdf5',
                'text' => '#334155', 'accent' => '#7c3aed', 'day' => '#334155',
                'sunday' => '#e11d48', 'joint' => '#0891b2', 'title' => '#334155',
                'subtitle' => '#64748b', 'bgPattern' => '#ddd6fe']),
            $make('gradient-grain', __('Gradient Grain', $t), 'colorful', 'neon',
                'month', 'g:Plus Jakarta Sans', ['headerBg' => '#4c1d95', 'bg' => '#faf5ff',
                'text' => '#2e1065', 'accent' => '#db2777', 'day' => '#2e1065',
                'sunday' => '#db2777', 'joint' => '#7c3aed', 'title' => '#ffffff',
                'subtitle' => '#ede9fe', 'bgPattern' => '#ddd6fe'],
                ['headerStyle' => 'gradient']),

            $make('contact-hero', __('Contact Hero', $t), 'photo', 'contact',
                'two-months', 'g:Plus Jakarta Sans', ['headerBg' => '#14532d', 'bg' => '#ffffff',
                'text' => '#1c1917', 'accent' => '#b45309', 'day' => '#1c1917',
                'sunday' => '#b91c1c', 'joint' => '#b45309', 'title' => '#ffffff',
                'subtitle' => '#dcfce7', 'bgPattern' => '#dcfce7'],
                ['showHijri' => true, 'showJavanese' => true]),
            $make('contact-emerald', __('Contact Emerald', $t), 'photo', 'contact',
                'two-months', 'g:Manrope', ['headerBg' => '#064e3b', 'bg' => '#f7fdf9',
                'text' => '#123528', 'accent' => '#059669', 'day' => '#123528',
                'sunday' => '#dc2626', 'joint' => '#d97706', 'title' => '#ffffff',
                'subtitle' => '#d1fae5', 'bgPattern' => '#d1fae5'],
                ['showHijri' => true, 'showJavanese' => true]),
            $make('contact-navy', __('Contact Navy', $t), 'photo', 'contact',
                'two-months', 'g:Archivo', ['headerBg' => '#052962', 'bg' => '#ffffff',
                'text' => '#102a43', 'accent' => '#f4b942', 'day' => '#102a43',
                'sunday' => '#b42318', 'joint' => '#b54708', 'title' => '#ffffff',
                'subtitle' => '#d7e0ec', 'bgPattern' => '#d7e0ec'],
                ['showHijri' => true, 'showJavanese' => false]),
            $make('classic-indonesian-wall', __('Classic Indonesian Wall', $t), 'year',
                'classicid', 'twelve-grid', 'g:Archivo', ['headerBg' => '#052962',
                'bg' => '#ffffff', 'text' => '#111827', 'accent' => '#052962',
                'day' => '#111827', 'saturday' => '#111827',
                'sunday' => '#d92323', 'joint' => '#b45309', 'title' => '#ffffff',
                'subtitle' => '#d7e0ec', 'bgPattern' => '#d7e0ec'],
                ['showHijri' => true, 'showJavanese' => true]),
        ];
        $variants = [
            // id, name, category, style, layout, font, header, bg, text, accent, sunday, extra
            ['wall-master-print', __('Wall Master Print', $t), 'year', 'classicid', 'twelve-grid', 'g:Archivo', '#052962', '#ffffff', '#111827', '#e85d04', '#d92323', ['showHijri' => true, 'showJavanese' => true]],
            ['wall-weton-jawa', __('Wall Weton Jawa', $t), 'month', 'editorial', 'month', 'g:Plus Jakarta Sans', '#ffffff', '#ffffff', '#17202a', '#d92323', '#d92323', ['showHijri' => true, 'showJavanese' => true]],
            ['wall-navy-holidays', __('Wall Navy Holidays', $t), 'dark', 'blackposter', 'twelve-grid', 'g:Archivo', '#063b8f', '#063b8f', '#ffffff', '#22c55e', '#facc15', []],
            ['wall-desk-spiral', __('Wall Desk Spiral', $t), 'year', 'classicid', 'twelve-grid', 'g:Manrope', '#123c7a', '#ffffff', '#17202a', '#123c7a', '#d92323', ['showHijri' => true, 'showJavanese' => true]],
            ['wall-sobek', __('Wall Sobek Daily', $t), 'month', 'numerals', 'month', 'g:Archivo', '#ffffff', '#ffffff', '#123c7a', '#d92323', '#d92323', ['showHijri' => true, 'showJavanese' => true]],
            ['wall-kids-space-cover', __('Kids Space Cover', $t), 'colorful', 'neon', 'two-months', 'g:Poppins', '#172554', '#eff6ff', '#172554', '#facc15', '#e11d48', ['cover' => true]],
            ['wall-kids-animal-cover', __('Kids Animal Cover', $t), 'colorful', 'pastel', 'two-months', 'g:Nunito', '#99f6e4', '#fffdf5', '#334155', '#e11d48', '#e11d48', ['cover' => true]],
            ['wall-kids-unicorn-cover', __('Kids Unicorn Cover', $t), 'colorful', 'pastel', 'two-months', 'g:Poppins', '#fbcfe8', '#fff7fb', '#500f35', '#db2777', '#db2777', ['cover' => true]],
            ['wall-photo-purple-cover', __('Photo Purple Cover', $t), 'photo', 'hero', 'two-months', 'g:Poppins', '#a855f7', '#fdf4ff', '#581c87', '#db2777', '#db2777', ['cover' => true]],
            ['wall-corporate-building', __('Corporate Building', $t), 'photo', 'contact', 'month', 'g:Manrope', '#0f2f56', '#ffffff', '#17202a', '#0ea5e9', '#d92323', ['showHijri' => true, 'showJavanese' => true]],
            ['wall-nature-island', __('Nature Island', $t), 'photo', 'contact', 'two-months', 'g:Lora', '#0e7490', '#ffffff', '#164e63', '#0891b2', '#d92323', ['showHijri' => true, 'showJavanese' => true]],
            ['wall-moose-minimal', __('Moose Minimal', $t), 'minimal', 'botanical', 'month', 'g:Manrope', '#d7ecec', '#fbfcfc', '#22333b', '#5e8b7e', '#b91c1c', []],
            ['wall-fuji-red', __('Fuji Red', $t), 'photo', 'hero', 'month', 'g:Archivo', '#b91c1c', '#ffffff', '#27272a', '#dc2626', '#dc2626', []],
            ['wall-diagonal-red', __('Diagonal Red', $t), 'photo', 'hero', 'month', 'g:Archivo', '#dc2626', '#ffffff', '#27272a', '#dc2626', '#dc2626', []],
            ['wall-city-red', __('City Red Annual', $t), 'photo', 'contact', 'twelve-grid', 'g:Archivo', '#7f1d1d', '#fff7ed', '#431407', '#dc2626', '#dc2626', []],
            ['wall-green-wave', __('Green Wave', $t), 'photo', 'ocean', 'month', 'g:Poppins', '#166534', '#f0fdf4', '#14532d', '#16a34a', '#dc2626', []],
            ['wall-emerald-ribbon', __('Emerald Ribbon', $t), 'colorful', 'bauhaus', 'two-months', 'g:Manrope', '#047857', '#ffffff', '#123528', '#059669', '#dc2626', []],
            ['wall-teal-geo', __('Teal Geometric', $t), 'colorful', 'bauhaus', 'month', 'g:Archivo', '#0f766e', '#ffffff', '#134e4a', '#14b8a6', '#dc2626', []],
            ['wall-green-geo', __('Green Geometric', $t), 'colorful', 'bauhaus', 'month', 'g:Archivo', '#15803d', '#ffffff', '#14532d', '#22c55e', '#dc2626', []],
            ['wall-quote-photo', __('Quote Photo', $t), 'photo', 'hero', 'month', 'g:Fraunces', '#7dd3fc', '#ffffff', '#1c1917', '#0284c7', '#b91c1c', []],
            ['desk-company', __('Desk Company', $t), 'photo', 'contact', 'month', 'g:Manrope', '#123c7a', '#ffffff', '#17202a', '#123c7a', '#d92323', []],
            ['desk-landscape-wave', __('Desk Landscape Wave', $t), 'minimal', 'ocean', 'month', 'g:Manrope', '#ecfdf5', '#ffffff', '#123528', '#10b981', '#dc2626', ['cover' => true]],
            ['desk-corporate-blue', __('Desk Corporate Blue', $t), 'photo', 'contact', 'month', 'g:Archivo', '#123c7a', '#ffffff', '#17202a', '#38bdf8', '#e11d48', []],
            ['desk-minimal-quote', __('Desk Minimal Quote', $t), 'minimal', 'editorial', 'month', 'g:Fraunces', '#f5f0e8', '#fdfbf7', '#33302a', '#8a7967', '#a33b2e', []],
            ['desk-kids-cover', __('Desk Kids Cover', $t), 'colorful', 'pastel', 'month', 'g:Nunito', '#fde68a', '#fffdf5', '#713f12', '#f59e0b', '#e11d48', ['cover' => true]],
            ['desk-botanical', __('Desk Botanical', $t), 'photo', 'botanical', 'month-side', 'g:Lora', '#dfe8d2', '#fbfcf7', '#24351f', '#4d7c0f', '#b45309', []],
            ['desk-ocean', __('Desk Ocean', $t), 'photo', 'ocean', 'month-side', 'g:DM Sans', '#0c4a6e', '#f0f9ff', '#082f49', '#0284c7', '#e11d48', []],
            ['desk-neon', __('Desk Neon', $t), 'dark', 'neon', 'month', 'g:Space Grotesk', '#09090b', '#09090b', '#fafafa', '#22d3ee', '#f472b6', []],
            ['desk-pastel', __('Desk Pastel', $t), 'colorful', 'pastel', 'month', 'g:Poppins', '#fce7f3', '#fffafc', '#500f35', '#db2777', '#db2777', []],
            ['desk-serif', __('Desk Serif', $t), 'minimal', 'editorial', 'month', 'g:Source Serif 4', '#faf7f0', '#ffffff', '#292524', '#78716c', '#b91c1c', []],
            ['wall-cover-editorial', __('Editorial Cover', $t), 'minimal', 'editorial', 'six-months', 'g:Fraunces', '#f7f2e9', '#f7f2e9', '#241c15', '#9a3412', '#9a3412', ['cover' => true]],
            ['wall-cover-black', __('Black Cover', $t), 'dark', 'blackposter', 'twelve-poster', 'g:Archivo', '#0a0a0a', '#0a0a0a', '#f4f1e8', '#e0231c', '#e0231c', ['cover' => true]],
            ['wall-cover-photo', __('Photo Cover', $t), 'photo', 'hero', 'two-months', 'g:Playfair Display', '#d8cfc4', '#ffffff', '#222222', '#b5502a', '#b5502a', ['cover' => true, 'showHijri' => true, 'showJavanese' => true]],
            ['desk-cover-corporate', __('Corporate Desk Cover', $t), 'photo', 'contact', 'month', 'g:Manrope', '#052962', '#ffffff', '#102a43', '#f4b942', '#b42318', ['cover' => true]],
            ['wall-rainbow-year', __('Rainbow Year', $t), 'colorful', 'bauhaus', 'twelve-grid', 'g:Poppins', '#ffffff', '#ffffff', '#27272a', '#7c3aed', '#e11d48', []],
            ['wall-sage-year', __('Sage Year', $t), 'minimal', 'botanical', 'twelve-grid', 'g:Manrope', '#e7efe3', '#fbfcf7', '#2f3e2a', '#6b8f5e', '#b45309', []],
            ['wall-terracotta', __('Terracotta Month', $t), 'colorful', 'numerals', 'month', 'g:Fraunces', '#9a3412', '#fff7ed', '#431407', '#ea580c', '#dc2626', []],
            ['desk-terracotta', __('Desk Terracotta', $t), 'colorful', 'numerals', 'month-side', 'g:Fraunces', '#9a3412', '#fff7ed', '#431407', '#ea580c', '#dc2626', []],
            ['wall-indigo-annual', __('Indigo Annual', $t), 'dark', 'modular', 'twelve-grid', 'g:Space Grotesk', '#312e81', '#eef2ff', '#312e81', '#6366f1', '#e11d48', []],
            ['desk-indigo', __('Desk Indigo', $t), 'dark', 'modular', 'month', 'g:Space Grotesk', '#312e81', '#eef2ff', '#312e81', '#6366f1', '#e11d48', []],
        ];
        foreach ($variants as $v) {
            /* Title follows the header surface, not the category:
             * navy corporate/contact headers are dark even when the
             * template category is photo or year. Hero headers draw
             * a light scene, so their title stays dark. */
            $header = sscanf($v[6], '#%02x%02x%02x');
            $lum = 0;
            foreach ([0.2126, 0.7152, 0.0722] as $i => $weight) {
                $channel = ($header[$i] ?? 255) / 255;
                $lum += $weight * ($channel <= 0.03928
                    ? $channel / 12.92
                    : pow(($channel + 0.055) / 1.055, 2.4));
            }
            $dark = $v[3] !== 'hero' && $lum < 0.2;
            $templates[] = $make($v[0], $v[1], $v[2], $v[3], $v[4], $v[5], [
                'headerBg' => $v[6], 'bg' => $v[7], 'text' => $v[8],
                'accent' => $v[9], 'day' => $v[8],
                'friday' => $v[8], 'saturday' => $v[8],
                'sunday' => $v[10], 'joint' => $v[9],
                'title' => $dark ? '#ffffff' : $v[8],
                'subtitle' => $dark ? '#e8eef7' : $v[8],
                'bgPattern' => $v[7],
            ], $v[11]);
        }
        $deskIds = ['bold-numerals', 'hero-photo', 'sunset-month', 'ocean-month',
            'pastel-month', 'neon-month', 'serif-month', 'photo-landscape',
            'charcoal-poster', 'watercolor-month', 'gradient-grain'];
        foreach ($templates as &$template) {
            $template['kind'] = str_starts_with($template['id'], 'desk-')
                || in_array($template['id'], $deskIds, true) ? 'desk' : 'wall';
            $template['cover'] = !empty($template['settings']['cover']);
        }
        unset($template);
        return $templates;
    }

    /** @param array<string, mixed> $template */
    private static function templateKindLabel(array $template): string
    {
        $t = 'padangkita-calendar-page';
        $label = ($template['kind'] ?? 'wall') === 'desk'
            ? __('Desk Calendar', $t) : __('Wall Calendar', $t);
        return !empty($template['cover'])
            ? $label . ' - ' . __('With cover', $t) : $label;
    }

    /** @return array<string, string> */
    public static function templateCategories(): array
    {
        $t = 'padangkita-calendar-page';
        return [
            'all' => __('All templates', $t),
            'wall' => __('Wall Calendar', $t),
            'desk' => __('Desk Calendar', $t),
            'cover' => __('With cover', $t),
            'year' => __('Year grid', $t),
            'month' => __('Month poster', $t),
            'minimal' => __('Minimal', $t),
            'dark' => __('Dark', $t),
            'photo' => __('Photo', $t),
            'colorful' => __('Colorful', $t),
        ];
    }

    /** @return array<string, string> */
    public static function labels(): array
    {
        return [
            'automatic_country' => __('Automatic (%s)', 'padangkita-calendar-page'),
            'national' => __('National holiday', 'padangkita-calendar-page'),
            'joint_leave' => __('Joint leave', 'padangkita-calendar-page'),
            'source' => __('Source', 'padangkita-calendar-page'),
            'no_holidays' => __('No public holidays in this period.', 'padangkita-calendar-page'),
            'not_decreed' => __('Holiday decree for %d has not been issued yet.', 'padangkita-calendar-page'),
            'showing' => __('Showing holidays:', 'padangkita-calendar-page'),
            'holiday_list_heading' => __('Public holidays', 'padangkita-calendar-page'),
            'show_fewer_templates' => __('Show fewer templates', 'padangkita-calendar-page'),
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
            'font_search' => __('Search Google Fonts', 'padangkita-calendar-page'),
            'font_fetch' => __('Use this font', 'padangkita-calendar-page'),
            'font_fetching' => __('Loading...', 'padangkita-calendar-page'),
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
            'text_color' => __('Text color', 'padangkita-calendar-page'),
            'accent_color' => __('Accent color', 'padangkita-calendar-page'),
            'holiday_color' => __('Holiday color', 'padangkita-calendar-page'),
            'bold' => __('Bold', 'padangkita-calendar-page'),
            'italic' => __('Italic', 'padangkita-calendar-page'),
            'underline' => __('Underline', 'padangkita-calendar-page'),
            'flip_horizontal' => __('Flip horizontal', 'padangkita-calendar-page'),
            'flip_vertical' => __('Flip vertical', 'padangkita-calendar-page'),
            'calendar_settings' => __('Calendar settings', 'padangkita-calendar-page'),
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
            'add_rectangle' => __('Add rectangle', 'padangkita-calendar-page'),
            'add_circle' => __('Add circle', 'padangkita-calendar-page'),
            'add_line' => __('Add line', 'padangkita-calendar-page'),
            'add_calendar' => __('Add calendar widget', 'padangkita-calendar-page'),
            'blank_canvas' => __('Blank canvas', 'padangkita-calendar-page'),
            'thickness' => __('Thickness', 'padangkita-calendar-page'),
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
            'transparent_white_note' => __('Transparent background is exported as white in PDF.', 'padangkita-calendar-page'),
            'restore' => __('Restore', 'padangkita-calendar-page'),
            'no_history' => __('No snapshots yet.', 'padangkita-calendar-page'),
            'typography' => __('Typography', 'padangkita-calendar-page'),
            'line_height' => __('Line height', 'padangkita-calendar-page'),
            'letter_spacing' => __('Letter spacing', 'padangkita-calendar-page'),
            'month_title' => __('Month title', 'padangkita-calendar-page'),
            'weekday_names' => __('Weekday names', 'padangkita-calendar-page'),
            'day_numbers' => __('Day numbers', 'padangkita-calendar-page'),
            'added_text' => __('Added text', 'padangkita-calendar-page'),
            'export' => __('Export', 'padangkita-calendar-page'),
            'download' => __('Download', 'padangkita-calendar-page'),
            'page' => __('Page', 'padangkita-calendar-page'),
            'of' => __('of', 'padangkita-calendar-page'),
            'add_page' => __('Add page', 'padangkita-calendar-page'),
            'duplicate_page' => __('Duplicate page', 'padangkita-calendar-page'),
            'delete_page' => __('Delete page', 'padangkita-calendar-page'),
            'move_page_left' => __('Move page left', 'padangkita-calendar-page'),
            'move_page_right' => __('Move page right', 'padangkita-calendar-page'),
            'global_edit' => __('Apply style to all pages', 'padangkita-calendar-page'),
            'format' => __('Format', 'padangkita-calendar-page'),
            'scale' => __('Scale', 'padangkita-calendar-page'),
            'quality' => __('Quality', 'padangkita-calendar-page'),
            'page_size' => __('Page size', 'padangkita-calendar-page'),
            'orientation' => __('Orientation', 'padangkita-calendar-page'),
            'portrait' => __('Portrait', 'padangkita-calendar-page'),
            'landscape' => __('Landscape', 'padangkita-calendar-page'),
            'transparent_bg' => __('Transparent background', 'padangkita-calendar-page'),
            'design_size' => __('Design size', 'padangkita-calendar-page'),
            'width_px' => __('Width (px)', 'padangkita-calendar-page'),
            'height_px' => __('Height (px)', 'padangkita-calendar-page'),
            'lock_aspect' => __('Lock aspect ratio', 'padangkita-calendar-page'),
            'size_auto' => __('Auto (layout size)', 'padangkita-calendar-page'),
            'size_custom' => __('Custom', 'padangkita-calendar-page'),
            'output_size' => __('Output size', 'padangkita-calendar-page'),
            'elements' => __('Elements', 'padangkita-calendar-page'),
            'uploads' => __('Uploads', 'padangkita-calendar-page'),
            'recent_uploads' => __('Recent uploads', 'padangkita-calendar-page'),
            'no_uploads' => __('No uploads yet. Upload an image and it will appear here.', 'padangkita-calendar-page'),
            'text_label' => __('Text', 'padangkita-calendar-page'),
            'copy' => __('Copy', 'padangkita-calendar-page'),
            'paste' => __('Paste', 'padangkita-calendar-page'),
            'group' => __('Group', 'padangkita-calendar-page'),
            'ungroup' => __('Ungroup', 'padangkita-calendar-page'),
            'background' => __('Background', 'padangkita-calendar-page'),
            'edit_section' => __('Edit section', 'padangkita-calendar-page'),
            'exit_section' => __('Exit section', 'padangkita-calendar-page'),
            'sections' => [
                'header' => __('Header', 'padangkita-calendar-page'),
                'cover' => __('Cover', 'padangkita-calendar-page'),
                'calendar' => __('Calendar', 'padangkita-calendar-page'),
                'holidays' => __('Holiday list', 'padangkita-calendar-page'),
                'footer' => __('Footer', 'padangkita-calendar-page'),
            ],
            'lock' => __('Lock', 'padangkita-calendar-page'),
            'unlock' => __('Unlock', 'padangkita-calendar-page'),
            'lock_editing' => __('Lock editing', 'padangkita-calendar-page'),
            'unlock_editing' => __('Unlock editing', 'padangkita-calendar-page'),
            'view_only' => __('View only', 'padangkita-calendar-page'),
            'editing_on' => __('Editing on', 'padangkita-calendar-page'),
            'new_design' => __('New design', 'padangkita-calendar-page'),
            'new_design_hint' => __('Pick a template for the new design. Your current design stays untouched until you create it.', 'padangkita-calendar-page'),
            'all_templates' => __('All templates', 'padangkita-calendar-page'),
            'templates_hint' => __('Pick a template to preview it. Apply it, then keep customizing.', 'padangkita-calendar-page'),
            'apply_template' => __('Apply template', 'padangkita-calendar-page'),
            'create_design' => __('Create design', 'padangkita-calendar-page'),
            'replace_current_design' => __('Replace the current design? Your edits in this design will be lost.', 'padangkita-calendar-page'),
            'replace_design' => __('Replace design', 'padangkita-calendar-page'),
            'cancel' => __('Cancel', 'padangkita-calendar-page'),
            'opacity' => __('Opacity', 'padangkita-calendar-page'),
            'rotation' => __('Rotation', 'padangkita-calendar-page'),
            'select_all' => __('Select all', 'padangkita-calendar-page'),
            'elements_selected' => __('%d elements selected', 'padangkita-calendar-page'),
            'align_left' => __('Align left', 'padangkita-calendar-page'),
            'align_center' => __('Align center', 'padangkita-calendar-page'),
            'align_right' => __('Align right', 'padangkita-calendar-page'),
            'align_top' => __('Align top', 'padangkita-calendar-page'),
            'align_middle' => __('Align middle', 'padangkita-calendar-page'),
            'align_bottom' => __('Align bottom', 'padangkita-calendar-page'),
            'align_page_left' => __('Align left to page', 'padangkita-calendar-page'),
            'align_page_center' => __('Align center to page', 'padangkita-calendar-page'),
            'align_page_right' => __('Align right to page', 'padangkita-calendar-page'),
            'align_page_top' => __('Align top to page', 'padangkita-calendar-page'),
            'align_page_middle' => __('Align middle to page', 'padangkita-calendar-page'),
            'align_page_bottom' => __('Align bottom to page', 'padangkita-calendar-page'),
            'distribute_horizontal' => __('Distribute horizontally', 'padangkita-calendar-page'),
            'distribute_vertical' => __('Distribute vertically', 'padangkita-calendar-page'),
            'overflow_outside_sheet' => __('Outside the sheet', 'padangkita-calendar-page'),
            'clamp_to_sheet' => __('Clamp to sheet', 'padangkita-calendar-page'),
            'elements' => [
                'headerImage' => __('Header image', 'padangkita-calendar-page'),
                'title' => __('Title', 'padangkita-calendar-page'),
                'subtitle' => __('Subtitle', 'padangkita-calendar-page'),
                'year' => __('Year', 'padangkita-calendar-page'),
                'calendar' => __('Calendar', 'padangkita-calendar-page'),
                'list' => __('Holiday list', 'padangkita-calendar-page'),
                'footer' => __('Footer text', 'padangkita-calendar-page'),
                'image' => __('Image', 'padangkita-calendar-page'),
                'text' => __('Text', 'padangkita-calendar-page'),
                'shape' => __('Shape', 'padangkita-calendar-page'),
                'line' => __('Line', 'padangkita-calendar-page'),
            ],
        ];
    }

    /*
     * In-canvas placeholder printed by the server, so the landing
     * preview (and the editor stage, when it opens before the first
     * paint) shows a calendar-shaped skeleton instead of a blank
     * sheet while the canvas script loads and draws. It covers only
     * the sheet area, never the whole screen; the editor preloader
     * stays the only full-screen loader. calendar-canvas.js removes
     * it after the first rendered frame.
     */
    private static function canvasSkeletonHtml(): string
    {
        $months = str_repeat(
            '<span class="pkcal-canvas-skeleton__month"></span>', 12);
        return '<div class="pkcal-canvas-skeleton"'
            . ' data-pkcal-canvas-skeleton role="status">'
            . '<div class="pkcal-canvas-skeleton__sheet">'
            . '<span class="pkcal-canvas-skeleton__title" aria-hidden="true"></span>'
            . '<span class="pkcal-canvas-skeleton__subtitle" aria-hidden="true"></span>'
            . '<div class="pkcal-canvas-skeleton__grid" aria-hidden="true">'
            . $months . '</div>'
            . '<span class="pkcal-canvas-skeleton__chip">'
            . '<span class="pkcal-btn__spinner" aria-hidden="true"></span>'
            . esc_html__('Preparing your calendar...', 'padangkita-calendar-page')
            . '</span></div></div>';
    }

    /*
     * Admin ad or custom code. Landing code prints in place; popup
     * code stays inert in a template until the templates popup first
     * opens from the landing page, so an ad unit is never requested
     * at zero size inside a hidden popup. The editor gets neither.
     */
    private static function adSlotHtml(
        string $placement,
        string $code,
        bool $lazy = false
    ): string {
        if (trim($code) === '') {
            return '';
        }
        $label = __('Advertisement', 'padangkita-calendar-page');
        $html = '<aside class="pkcal-ad-slot pkcal-ad-slot--'
            . esc_attr($placement) . '" data-pkcal-ad-slot="'
            . esc_attr($placement) . '" aria-label="'
            . esc_attr($label) . '">'
            . '<span class="pkcal-ad-slot__label">'
            . esc_html($label) . '</span>'
            . '<div class="pkcal-ad-slot__code" data-pkcal-ad-code>';
        if ($lazy) {
            $html .= '</div><template data-pkcal-ad-template>'
                . $code // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted admin ad/custom code, gated by unfiltered_html on save.
                . '</template>';
        } else {
            $html .= $code // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted admin ad/custom code, gated by unfiltered_html on save.
                . '</div>';
        }
        return $html . '</aside>';
    }

    public static function render(string $pageTitle = '', string $articleHtml = ''): string
    {
        $defaults = self::defaults($pageTitle);
        $today = Frontend::today();
        $holidays = Holidays::all($defaults['country']);
        $payload = self::payload($defaults, $holidays);
        $title = $pageTitle !== '' ? $pageTitle
            : __('Calendar Builder', 'padangkita-calendar-page');
        $supported = Admin::supported();
        $editorRequest = Frontend::isEditorRequest();

        $html = '<div class="pkcal-tool" data-pkcal-root>';
        /* Direct editor requests paint the editor shell first:
         * landing head and options stay in the document for the
         * SPA, but hidden, so they never flash before the script
         * runs. */
        $html .= '<div class="pkcal-tool__head"'
            . ($editorRequest ? ' hidden' : '') . '><h1 class="pkcal-tool__title">'
            . esc_html($title) . '</h1>'
            . '<p class="pkcal-tool__subtitle">' . esc_html($defaults['subtitle']) . '</p></div>';
        $html .= '<div class="pkcal-landing"><div class="pkcal-main pkcal-preview-card">';
        $html .= '<section class="pkcal-app is-canvas-loading'
            . ($editorRequest ? ' is-editor-open' : '') . '" data-pkcal-app'
            . ' aria-busy="true" aria-label="'
            . esc_attr__('Calendar preview and export', 'padangkita-calendar-page') . '">';
        $html .= self::topbarHtml($title);
        $html .= self::railHtml();
        $html .= '<div class="pkcal-stage__status" data-pkcal-status hidden>'
            . '<span data-pkcal-status-text aria-live="polite"></span>'
            . '<button type="button" class="pkcal-stage__status-close"'
            . ' data-pkcal-status-close aria-label="'
            . esc_attr__('Close', 'padangkita-calendar-page') . '">'
            . self::icon('<path d="M6 6l12 12M18 6L6 18"/>', 14)
            . '</button></div>';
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
            . self::canvasSkeletonHtml()
            . '<div class="pkcal-preview-actions">'
            . '<button type="button" class="pkcal-preview-actions__btn"'
            . ' data-pkcal-fullscreen-center aria-label="'
            . esc_attr__('Full Screen', 'padangkita-calendar-page')
            . '" title="' . esc_attr__('Full Screen', 'padangkita-calendar-page')
            . '">'
            . self::icon('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>', 22)
            . '</button>'
            . '<button type="button" class="pkcal-preview-actions__btn"'
            . ' data-pkcal-fullpage aria-label="'
            . esc_attr__('Full Page', 'padangkita-calendar-page')
            . '" title="' . esc_attr__('Full Page', 'padangkita-calendar-page')
            . '">'
            . self::icon('<rect x="5" y="3" width="14" height="18"/>'
                . '<path d="M9 8h6M9 12h6M9 16h4"/>', 22)
            . '</button></div>'
            . '<button type="button" class="pkcal-preview-exit" data-pkcal-preview-exit hidden'
            . ' aria-label="'
            . esc_attr__('Exit preview', 'padangkita-calendar-page')
            . '" title="'
            . esc_attr__('Exit preview', 'padangkita-calendar-page') . '">'
            . self::icon('<path d="M18 6 6 18M6 6l12 12"/>', 22)
            . '</button>'
            . '</div>'
            /* Editor chrome sits outside the scrollable viewport:
             * absolute panels inside a scroll container move and
             * repaint with the canvas stack under them. */
            . self::drawerHtml()
            . self::panelHtml($defaults)
            . self::exportPanelHtml()
            . '<button type="button" class="pkcal-topbar-expand" data-pkcal-topbar-expand hidden'
            . ' aria-label="' . esc_attr__('Show toolbar', 'padangkita-calendar-page') . '">'
            . '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"'
            . ' stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg></button>'
            . '<div class="pkcal-pages" data-pkcal-pages></div>'
            . '<button type="button" class="pkcal-pages-toggle"'
            . ' data-pkcal-pages-toggle aria-expanded="true"'
            . ' data-hide-label="'
            . esc_attr__('Hide pages', 'padangkita-calendar-page')
            . '" data-show-label="'
            . esc_attr__('Show pages', 'padangkita-calendar-page')
            . '" aria-label="'
            . esc_attr__('Hide pages', 'padangkita-calendar-page')
            . '" title="' . esc_attr__('Hide pages', 'padangkita-calendar-page')
            . '">'
            . self::icon('<path d="m6 9 6 6 6-6"/>', 18)
            . '</button>'
            . self::zoombarHtml()
            . '<div class="pkcal-preloader" data-pkcal-preloader role="status" hidden>'
            . '<span class="pkcal-preloader__spinner" aria-hidden="true"></span>'
            . '<span>' . esc_html__('Preparing your calendar...', 'padangkita-calendar-page')
            . '</span></div>';
        $html .= '</section>';
        $html .= '<nav class="pkcal-preview-pager" data-pkcal-preview-pager hidden'
            . ' aria-label="' . esc_attr__('Preview pages', 'padangkita-calendar-page') . '">'
            . '<div class="pkcal-preview-thumbs" data-pkcal-preview-thumbs></div>'
            . '<div class="pkcal-preview-pager__controls">'
            . '<button type="button" class="pkcal-btn" data-pkcal-preview-prev'
            . ' aria-label="' . esc_attr__('Previous', 'padangkita-calendar-page') . '">'
            . self::icon('<path d="m15 5-7 7 7 7"/>', 18)
            . '<span>' . esc_html__('Previous', 'padangkita-calendar-page')
            . '</span></button>'
            . '<span data-pkcal-preview-page aria-live="polite"></span>'
            . '<button type="button" class="pkcal-btn" data-pkcal-preview-next'
            . ' aria-label="' . esc_attr__('Next', 'padangkita-calendar-page') . '">'
            . '<span>' . esc_html__('Next', 'padangkita-calendar-page')
            . '</span>' . self::icon('<path d="m9 5 7 7-7 7"/>', 18)
            . '</button></div></nav>';
        $html .= '</div>';
        $countryOptions = self::countryOptions();
        $t = 'padangkita-calendar-page';
        $gearIcon = self::icon('<circle cx="12" cy="12" r="3.2"/>'
            . '<path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21'
            . 'M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8'
            . 'M7.4 16.6l-1.8 1.8"/>', 17);
        $html .= '<aside class="pkcal-action-panel"'
            . ($editorRequest ? ' hidden' : '') . ' aria-label="'
            . esc_attr__('Download and edit', $t) . '">'
            . '<section class="pkcal-side-section" data-pkcal-side-section="options">'
            . '<div class="pkcal-side-section__head">'
            . '<button type="button" class="pkcal-side-section__toggle"'
            . ' data-pkcal-side-toggle="options" aria-expanded="true">'
            . '<span>' . esc_html__('Options', $t) . '</span>'
            . '<span class="pkcal-side-section__chev" aria-hidden="true"></span>'
            . '</button></div>'
            . '<div class="pkcal-side-section__body" data-pkcal-side-body="options">'
            . '<div class="pkcal-landing-options">'
            . (count(Admin::supportedCountries()) > 1
                ? self::select('country', __('Country', 'padangkita-calendar-page'),
                    $countryOptions, $defaults['countryChoice']) : '')
            . (count(Admin::supported()['languages']) > 1
                ? self::select('language', __('Language', 'padangkita-calendar-page'),
                    array_intersect_key(Admin::LANGUAGES,
                        array_flip(Admin::supported()['languages'])),
                    $defaults['language']) : '')
            . '</div>'
            . (count(Admin::allowedYears()) > 1
                ? '<div class="pkcal-year-control" role="group" aria-label="'
            . esc_attr__('Year', 'padangkita-calendar-page') . '">'
            . '<span class="pkcal-year-control__label">'
            . esc_html__('Year', 'padangkita-calendar-page') . '</span>'
            . '<button type="button" class="pkcal-btn pkcal-year-control__btn"'
            . ' data-pkcal-year-prev aria-label="'
            . esc_attr__('Previous year', 'padangkita-calendar-page')
            . '">&lsaquo;</button>'
            . '<button type="button" class="pkcal-year-control__value"'
            . ' data-pkcal-year-value data-pkcal-year-picker-open'
            . ' aria-haspopup="dialog" aria-label="'
            . esc_attr__('Choose year', 'padangkita-calendar-page')
            . '" title="'
            . esc_attr__('Choose year', 'padangkita-calendar-page')
            . '">' . esc_html((string) $defaults['year'])
            . '</button>'
            . '<button type="button" class="pkcal-btn pkcal-year-control__btn"'
            . ' data-pkcal-year-next aria-label="'
            . esc_attr__('Next year', 'padangkita-calendar-page')
            . '">&rsaquo;</button></div>' : '')
            . '<button type="button" class="pkcal-settings-toggle"'
            . ' data-pkcal-settings-gear aria-expanded="false"'
            . ' aria-controls="pkcal-settings-panel">'
            . $gearIcon
            . '<span>' . esc_html__('Settings', $t) . '</span>'
            . '<span class="pkcal-side-section__chev" aria-hidden="true"></span>'
            . '</button>'
            . '<div class="pkcal-settings-panel" id="pkcal-settings-panel"'
            . ' data-pkcal-settings-panel hidden>'
            . '<div class="pkcal-side-toggles">'
            . self::holidayNotesRadio('landing', $defaults['holidayNotesMode'])
            . self::check('showLegend', __('Show legend', $t),
                $defaults['showLegend'])
            . self::check('showHijri', __('Show Hijri month', $t),
                $defaults['showHijri'])
            . self::check('showJavanese', __('Javanese calendar', $t),
                $defaults['showJavanese'])
            . self::check('showArabic', __('Arabic calendar', $t),
                $defaults['showArabic'])
            . self::check('showAdjacent', __('Adjacent month dates', $t),
                $defaults['showAdjacent'])
            . '</div>'
            . self::text('headerTitle', __('Title', $t), $defaults['headerTitle'])
            . self::text('subtitle', __('Subtitle', $t), $defaults['subtitle'])
            . self::text('footerText', __('Footer text', $t), $defaults['footerText'])
            . '</div></div></section>'
            . '<div class="pkcal-download" data-pkcal-download>'
            . '<button type="button"'
            . ' class="pkcal-btn pkcal-download__pill" data-pkcal-download-main'
            . ' data-pkcal-landing-export="pdf" data-pkcal-export-scope="all">'
            . self::icon('<path d="M12 4v11m0 0 4-4m-4 4-4-4"/>'
                . '<path d="M5 20h14"/>', 17)
            . '<span>' . esc_html__('Download PDF', $t) . '</span>'
            . '</button>'
            . '<button type="button"'
            . ' class="pkcal-btn pkcal-download__pill"'
            . ' data-pkcal-landing-export="png" data-pkcal-export-scope="current">'
            . self::icon('<path d="M12 4v11m0 0 4-4m-4 4-4-4"/>'
                . '<path d="M5 20h14"/>', 17)
            . '<span>' . esc_html__('Download PNG', $t) . '</span>'
            . '</button>'
            . '<button type="button" class="pkcal-btn pkcal-download__trigger" data-pkcal-download-trigger'
            . ' aria-haspopup="menu" aria-expanded="false" aria-label="'
            . esc_attr__('Download options', $t) . '" title="'
            . esc_attr__('Download options', $t) . '">'
            . '<span class="pkcal-download__chev" aria-hidden="true">'
            . self::icon('<path d="m6 9 6 6 6-6"/>', 18) . '</span>'
            . '</button>'
            . '<div class="pkcal-download__menu" data-pkcal-download-menu'
            . ' role="menu" hidden>'
            . self::downloadItem('pdf', 'all', __('PDF - All pages', $t))
            . self::downloadItem('pdf', 'current', __('PDF - Current page', $t))
            . self::downloadItem('png', 'all', __('PNG - All pages', $t))
            . self::downloadItem('png', 'current', __('PNG - Current page', $t))
            . '</div></div>'
            . '<button type="button" class="pkcal-btn pkcal-action pkcal-open-editor"'
            . ' data-pkcal-open-editor aria-expanded="false">'
            . esc_html__('Make your own version', 'padangkita-calendar-page')
            . '<span>' . esc_html__('Edit with Editor', 'padangkita-calendar-page')
            . '</span></button>'
            . '<section class="pkcal-side-section pkcal-gallery"'
            . ' data-pkcal-side-section="templates">'
            . '<div class="pkcal-side-section__head">'
            . '<button type="button" class="pkcal-side-section__toggle"'
            . ' data-pkcal-side-toggle="templates" aria-expanded="true">'
            . '<span>' . esc_html__('Templates', $t) . '</span>'
            . '<span class="pkcal-side-section__chev" aria-hidden="true"></span>'
            . '</button></div>'
            . '<div class="pkcal-side-section__body" data-pkcal-side-body="templates">'
            . self::templateFilterHtml('gallery')
            . '<div class="pkcal-gallery__grid">';
        foreach (self::templates() as $template) {
            $html .= '<button type="button" class="pkcal-gallery__card'
                . ($template['id'] === $defaults['templateId']
                    ? ' is-active' : '') . '"'
                . ' data-pkcal-template-category="'
                . esc_attr($template['category']) . '"'
                . ' data-pkcal-template-kind="' . esc_attr($template['kind']) . '"'
                . ' data-pkcal-template-cover="' . ($template['cover'] ? '1' : '0') . '"'
                . ' data-pkcal-gallery-template="' . esc_attr($template['id']) . '">'
                . '<canvas class="pkcal-gallery__canvas"'
                . ' data-pkcal-gallery-preview="' . esc_attr($template['id'])
                . '" width="480" height="360" aria-hidden="true"></canvas>'
                . '<span>' . esc_html($template['name']) . '</span>'
                . '<small>' . esc_html(self::templateKindLabel($template)
                    . ' - ' . self::templateCategories()[$template['category']])
                . '</small></button>';
        }
        $html .= '</div><button type="button" class="pkcal-btn pkcal-gallery__more"'
            . ' data-pkcal-gallery-more data-pkcal-templates-open'
            . ' aria-haspopup="dialog">'
            . esc_html__('All templates', 'padangkita-calendar-page')
            . '</button></div></section></aside>'
            . ($editorRequest ? '' : self::adSlotHtml(
                'landing', $supported['landingAdCode']))
            . $articleHtml . '</div>';
        $html .= '<script type="application/json" data-pkcal-config>'
            . wp_json_encode($payload) . '</script>';
        $html .= '<noscript><style>.pkcal-app{display:none}'
            . '.pkcal-fallback{display:block}</style></noscript>';
        $html .= '<div class="pkcal-fallback">'
            . self::monthHtml((int) $today->format('Y'), (int) $today->format('n'), $holidays,
                $defaults['language'], $defaults['country'])
            . '</div>';
        $html .= self::templatesPopupHtml(
            $editorRequest ? '' : $supported['popupAdCode']);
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
            'names' => self::calendarNames(),
            'legend' => self::legendLabels(),
            'holidays' => $holidays,
            'holidayNameMode' => Admin::supported()['holidayNameMode'],
            'holidayNames' => HolidayNames::translationsFor(
                array_map(static fn (array $holiday): string => $holiday['name'],
                    array_values($holidays)),
                Admin::supported()['languages'],
                $defaults['country']
            ),
            'decrees' => $decrees,
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'pdfUrl' => PKCAL_URL . 'assets/vendor/jspdf-2.5.2.umd.min.js',
            'labels' => self::labels(),
        ];
    }

    /*
     * Legend wording follows the calendar language and country the
     * visitor picked, not the site locale. Joint leave exists only
     * in Indonesia, so only that pack gets a joint entry. Countries
     * without a specific entry use the generic public holiday word.
     *
     * @return array<string, array<string, string>>
     */
    public static function legendLabels(): array
    {
        $generic = [
            'en' => ['Public holiday', 'Public holidays', 'Joint leave'],
            'id' => ['Hari libur umum', 'Hari Libur', 'Cuti bersama'],
            'es' => ['Día festivo', 'Días festivos', 'Día de permiso conjunto'],
            'fr' => ['Jour férié', 'Jours fériés', 'Congé commun'],
            'de' => ['Feiertag', 'Feiertage', 'Gemeinsamer Urlaubstag'],
            'pt' => ['Feriado', 'Feriados', 'Folga coletiva'],
            'nl' => ['Feestdag', 'Feestdagen', 'Collectieve vrije dag'],
            'ja' => ['祝日', '祝日', '共同休暇'],
            'ko' => ['공휴일', '공휴일', '공동 휴무일'],
            'zh' => ['法定假日', '法定假日', '共同假期'],
            'hi' => ['सार्वजनिक अवकाश', 'सार्वजनिक अवकाश', 'सामूहिक अवकाश'],
            'ms' => ['Cuti umum', 'Cuti umum', 'Cuti bersama'],
        ];
        $labels = [];
        foreach ($generic as $language => [$word, $heading, $joint]) {
            $labels[$language] = [
                'generic' => $word,
                'heading' => $heading,
                'joint' => $joint,
            ];
        }
        $labels['id'] += [
            'id' => 'Hari libur nasional',
            'us' => 'Hari libur federal',
            'gb' => 'Hari libur bank',
            'ca' => 'Hari libur resmi',
            'au' => 'Hari libur umum',
        ];
        $labels['en'] += [
            'id' => 'National holiday',
            'us' => 'Federal holiday',
            'gb' => 'Bank holiday',
            'ca' => 'Statutory holiday',
            'au' => 'Public holiday',
        ];
        return $labels;
    }

    /**
     * Month and weekday names per supported calendar language.
     *
     * @return array<string, array{months:string[], days:string[]}>
     */
    public static function calendarNames(): array
    {
        $names = [];
        foreach (array_keys(Admin::LANGUAGES) as $language) {
            $names[$language] = [
                'months' => self::monthNames($language),
                'days' => self::dayNames($language),
            ];
        }
        return $names;
    }

    /** @return string[] January first. */
    public static function monthNames(string $language): array
    {
        $months = [
            'en' => ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'],
            'id' => ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
                'Agustus', 'September', 'Oktober', 'November', 'Desember'],
            'es' => ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
                'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
            'fr' => ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet',
                'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
            'de' => ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
                'August', 'September', 'Oktober', 'November', 'Dezember'],
            'pt' => ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
                'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],
            'nl' => ['Januari', 'Februari', 'Maart', 'April', 'Mei', 'Juni', 'Juli',
                'Augustus', 'September', 'Oktober', 'November', 'December'],
            'ja' => ['1月', '2月', '3月', '4月', '5月', '6月', '7月',
                '8月', '9月', '10月', '11月', '12月'],
            'ko' => ['1월', '2월', '3월', '4월', '5월', '6월', '7월',
                '8월', '9월', '10월', '11월', '12월'],
            'zh' => ['一月', '二月', '三月', '四月', '五月', '六月', '七月',
                '八月', '九月', '十月', '十一月', '十二月'],
            'hi' => ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई',
                'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
            'ms' => ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai',
                'Ogos', 'September', 'Oktober', 'November', 'Disember'],
        ];
        return $months[$language] ?? $months['en'];
    }

    /** @return string[] Monday first abbreviations. */
    public static function dayNames(string $language): array
    {
        $days = [
            'en' => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            'id' => ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
            'es' => ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
            'fr' => ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'],
            'de' => ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
            'pt' => ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
            'nl' => ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'],
            'ja' => ['月', '火', '水', '木', '金', '土', '日'],
            'ko' => ['월', '화', '수', '목', '금', '토', '일'],
            'zh' => ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
            'hi' => ['सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि', 'रवि'],
            'ms' => ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Aha'],
        ];
        return $days[$language] ?? $days['en'];
    }

    private static function editorPopupsHtml(): string
    {
        $t = 'padangkita-calendar-page';
        $close = '<button type="button" class="pkcal-icon-btn pkcal-close-btn" data-pkcal-popup-close'
            . ' aria-label="' . esc_attr__('Close', $t) . '" title="'
            . esc_attr__('Close', $t) . '">&times;</button>';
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
        $html .= '<div class="pkcal-popup pkcal-popup--editor" data-pkcal-leave hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-popup-close></div>'
            . '<div class="pkcal-popup__card pkcal-popup__card--small" role="alertdialog" aria-modal="true"'
            . ' aria-labelledby="pkcal-leave-title" aria-describedby="pkcal-leave-hint">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-leave-title">'
            . esc_html__('Leave editor?', $t) . '</h2>' . $close . '</div>'
            . '<p class="pkcal-popup__hint" id="pkcal-leave-hint">'
            . esc_html__('You changed this design in the editor. Your changes are saved in this browser.', $t) . '</p>'
            . '<div class="pkcal-popup__actions">'
            . '<button type="button" class="pkcal-btn pkcal-btn--ghost" data-pkcal-popup-close data-pkcal-leave-stay>'
            . esc_html__('Stay', $t) . '</button>'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary" data-pkcal-leave-confirm>'
            . esc_html__('Leave editor', $t) . '</button>'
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
            . esc_html__('Pick a font, or type a Google Fonts name and press Enter.', $t)
            . '</p>'
            . '<div class="pkcal-font-search">'
            . '<span class="pkcal-font-search__icon" aria-hidden="true">'
            . '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"'
            . ' stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/>'
            . '<path d="m20 20-3.8-3.8"/></svg></span>'
            . '<input type="search" data-pkcal-font-search autocomplete="off"'
            . ' placeholder="' . esc_attr__('Search Google Fonts', $t) . '"'
            . ' aria-label="' . esc_attr__('Search Google Fonts', $t) . '">'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary" data-pkcal-font-fetch disabled>'
            . esc_html__('Use this font', $t) . '</button></div>'
            . '<p class="pkcal-font-error" data-pkcal-font-error role="alert"></p>'
            . '<div class="pkcal-font-cats" data-pkcal-font-cats role="tablist"></div>'
            . '<div class="pkcal-font-list" data-pkcal-font-list></div>'
            . '<div class="pkcal-font-upload">'
            . '<button type="button" class="pkcal-font-upload__toggle"'
            . ' data-pkcal-font-upload-toggle aria-expanded="false"'
            . ' aria-controls="pkcal-font-upload-body"><span>'
            . esc_html__('Upload custom font', $t) . '</span>'
            . '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"'
            . ' stroke="currentColor" stroke-width="2.2" stroke-linecap="round"'
            . ' stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
            . '</button>'
            . '<div class="pkcal-font-upload__body" id="pkcal-font-upload-body"'
            . ' data-pkcal-font-upload-body hidden>'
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
            . '</p></div></div></div>'
            . '</div></div>';
        $html .= '<div class="pkcal-popup" data-pkcal-year-picker hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-popup-close></div>'
            . '<div class="pkcal-popup__card pkcal-popup__card--small'
            . ' pkcal-year-picker__card" role="dialog" aria-modal="true"'
            . ' aria-labelledby="pkcal-year-picker-title">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-year-picker-title">'
            . esc_html__('Choose year', $t) . '</h2>' . $close . '</div>'
            . '<div class="pkcal-year-picker__grid" data-pkcal-year-grid'
            . ' role="listbox" aria-label="'
            . esc_attr__('Choose year', $t) . '"></div>'
            . '</div></div>';
        return $html;
    }

    private static function templateFilterHtml(string $scope): string
    {
        $html = '<div class="pkcal-template-filter" role="group" aria-label="'
            . esc_attr__('Templates', 'padangkita-calendar-page') . '">';
        foreach (self::templateCategories() as $key => $label) {
            $html .= '<button type="button" class="pkcal-template-filter__btn'
                . ($key === 'all' ? ' is-active' : '')
                . '" data-pkcal-template-filter="' . esc_attr($key)
                . '" data-pkcal-template-scope="' . esc_attr($scope)
                . '" aria-pressed="' . ($key === 'all' ? 'true' : 'false')
                . '">' . esc_html($label) . '</button>';
        }
        return $html . '</div>';
    }

    private static function templatesPopupHtml(string $popupAdCode = ''): string
    {
        $t = 'padangkita-calendar-page';
        $layouts = self::layouts();
        $html = '<div class="pkcal-popup" data-pkcal-templates hidden>'
            . '<div class="pkcal-popup__backdrop" data-pkcal-templates-close></div>'
            . '<div class="pkcal-popup__card pkcal-popup__card--templates" role="dialog"'
            . ' aria-modal="true" aria-labelledby="pkcal-templates-title">'
            . '<div class="pkcal-popup__head"><h2 id="pkcal-templates-title">'
            . esc_html__('All templates', $t) . '</h2>'
            . '<button type="button" class="pkcal-icon-btn pkcal-close-btn"'
            . ' data-pkcal-templates-close aria-label="'
            . esc_attr__('Close', $t) . '" title="' . esc_attr__('Close', $t)
            . '">&times;</button></div>'
            . '<p class="pkcal-popup__hint" data-pkcal-templates-hint>'
            . esc_html__('Pick a template to preview it. Apply it, then keep customizing.', $t)
            . '</p>'
            . self::adSlotHtml('popup', $popupAdCode, true)
            . '<label class="pkcal-tpl__search">'
            . self::icon('<circle cx="11" cy="11" r="7"/>'
                . '<path d="m20 20-3.8-3.8"/>', 18)
            . '<input type="text" data-pkcal-template-search'
            . ' placeholder="' . esc_attr__('Search templates', $t) . '"'
            . ' aria-label="' . esc_attr__('Search templates', $t) . '">'
            . '</label>'
            . self::templateFilterHtml('popup')
            . '<div class="pkcal-tpl"><div class="pkcal-tpl__list"'
            . ' role="listbox" aria-label="' . esc_attr__('Templates', $t) . '">';
        foreach (self::templates() as $template) {
            $settings = $template['settings'];
            $font = str_starts_with($settings['font'], 'g:')
                ? substr($settings['font'], 2) : $settings['font'];
            /* Print sheet follows the layout, same map as the
             * canvas renderer: desk and tear-off sheets are A4,
             * wall sheets are A3. */
            $printSize = in_array($settings['layout'],
                ['month-side', 'descending'], true)
                || ($settings['layout'] === 'month'
                    && ($template['kind'] ?? '') === 'desk')
                ? 'A4' : 'A3';
            $meta = self::templateKindLabel($template) . ' - '
                . self::templateCategories()[$template['category']]
                . ' - ' . ($layouts[$settings['layout']] ?? $settings['layout'])
                . ' - ' . $printSize
                . ' - ' . $font;
            $html .= '<button type="button" class="pkcal-tpl__row" role="option"'
                . ' aria-selected="false" data-pkcal-template-category="'
                . esc_attr($template['category']) . '"'
                . ' data-pkcal-template-kind="' . esc_attr($template['kind']) . '"'
                . ' data-pkcal-template-cover="' . ($template['cover'] ? '1' : '0') . '"'
                . ' data-pkcal-template="'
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
        $html .= '<p class="pkcal-tpl__empty" data-pkcal-template-empty hidden>'
            . esc_html__('No templates found.', $t) . '</p>'
            . '</div><div class="pkcal-tpl__preview">'
            . '<div class="pkcal-tpl__stage">'
            . '<canvas class="pkcal-tpl__canvas" data-pkcal-template-preview'
            . ' width="960" height="720" aria-hidden="true"></canvas></div>'
            . '</div></div>'
            . '<div class="pkcal-tpl__bar"><span class="pkcal-tpl__current">'
            . '<span class="pkcal-tpl__current-name" data-pkcal-template-name></span>'
            . '<span class="pkcal-tpl__current-meta" data-pkcal-template-meta></span>'
            . '</span><button type="button"'
            . ' class="pkcal-btn pkcal-btn--ghost" data-pkcal-template-blank hidden>'
            . esc_html__('Blank canvas', $t) . '</button>'
            . '<button type="button"'
            . ' class="pkcal-btn pkcal-btn--primary" data-pkcal-template-apply>'
            . esc_html__('Apply template', $t) . '</button></div>'
            . '<div class="pkcal-tpl__confirm" data-pkcal-new-confirm hidden>'
            . '<span data-pkcal-new-confirm-text>'
            . esc_html__('Replace the current design? Your edits in this design will be lost.', $t)
            . '</span><button type="button" class="pkcal-btn pkcal-btn--ghost"'
            . ' data-pkcal-new-confirm-cancel>'
            . esc_html__('Cancel', $t) . '</button>'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary"'
            . ' data-pkcal-new-confirm-replace>'
            . esc_html__('Replace design', $t) . '</button></div>'
            . '</div></div>';
        return $html;
    }

    private static function downloadItem(string $format, string $scope,
        string $label): string
    {
        /* The menu only picks the scope for each format; the pills
         * do the downloading. Defaults: PDF every page, PNG the
         * page on screen. */
        $selected = ($format === 'pdf' && $scope === 'all')
            || ($format === 'png' && $scope === 'current');
        return '<button type="button" class="pkcal-download__item'
            . ($selected ? ' is-selected' : '') . '"'
            . ' role="menuitemradio" aria-checked="'
            . ($selected ? 'true' : 'false') . '"'
            . ' data-pkcal-download-format="' . esc_attr($format) . '"'
            . ' data-pkcal-export-scope="' . esc_attr($scope) . '">'
            . '<span class="pkcal-download__check" aria-hidden="true">'
            . self::icon('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 16)
            . '</span><span>' . esc_html($label) . '</span></button>';
    }

    private static function icon(string $path, int $size = 18): string
    {
        return '<svg viewBox="0 0 24 24" width="' . $size . '" height="' . $size
            . '" fill="none" stroke="currentColor" stroke-width="2"'
            . ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            . $path . '</svg>';
    }

    /* Slim top bar: title and size left, history, preview, export right. */
    private static function topbarHtml(string $title): string
    {
        $t = 'padangkita-calendar-page';
        $html = '<div class="pkcal-topbar">'
            . '<span class="pkcal-topbar__title">' . esc_html($title)
            . ' <span class="pkcal-topbar__size" data-pkcal-design-size></span>'
            . ' <span class="pkcal-stage__saved" data-pkcal-saved aria-live="polite"></span>'
            . ' <span class="pkcal-stage__note" data-pkcal-country-note></span></span>'
            . '<span class="pkcal-topbar__actions">'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-new-design'
            . ' aria-label="' . esc_attr__('New design', $t) . '"'
            . ' title="' . esc_attr__('New design', $t) . '">'
            . self::icon('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/>'
                . '<path d="M14 3v6h6M12 12v6M9 15h6"/>') . '</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-undo disabled'
            . ' aria-label="' . esc_attr__('Undo', $t) . '">'
            . self::icon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>') . '</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-redo disabled'
            . ' aria-label="' . esc_attr__('Redo', $t) . '">'
            . self::icon('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>') . '</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-history-open'
            . ' aria-label="' . esc_attr__('History', $t) . '">'
            . self::icon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>') . '</button>'
            . '<button type="button" class="pkcal-btn" data-pkcal-preview>'
            . esc_html__('Preview', $t) . '</button>'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary"'
            . ' data-pkcal-export-open>' . esc_html__('Export', $t) . '</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-topbar-collapse'
            . ' aria-label="' . esc_attr__('Hide toolbar', $t) . '">'
            . self::icon('<path d="m18 15-6-6-6 6"/>') . '</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-close-editor'
            . ' aria-label="' . esc_attr__('Close editor', $t) . '">'
            . self::icon('<path d="M6 6l12 12M18 6L6 18"/>') . '</button>'
            . '</span>'
            . '<div class="pkcal-toolbar" data-pkcal-toolbar hidden'
            . ' role="toolbar" aria-label="'
            . esc_attr__('Element tools', $t) . '"></div></div>';
        return $html;
    }

    /* Left icon rail: each entry opens its side panel. */
    private static function railHtml(): string
    {
        $t = 'padangkita-calendar-page';
        $items = [
            ['templates', __('Templates', $t),
                '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/>'
                . '<rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>',
                ' data-pkcal-templates-open'],
            ['elements', __('Elements', $t),
                '<path d="M12 5v14M5 12h14"/>', ''],
            ['text', __('Text', $t),
                '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', ''],
            ['uploads', __('Uploads', $t),
                '<path d="M12 16V4m0 0 4 4m-4-4L8 8"/>'
                . '<path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>', ''],
            ['background', __('Background', $t),
                '<rect x="3" y="5" width="18" height="14"/><circle cx="8.5" cy="10" r="1.6"/>'
                . '<path d="m5 19 5-5 3 3 3-3 3 3"/>', ''],
            ['settings', __('Settings', $t),
                '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3'
                . 'M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
                ' data-pkcal-gear'],
        ];
        $html = '<nav class="pkcal-rail" aria-label="'
            . esc_attr__('Calendar customization', $t) . '">';
        foreach ($items as [$key, $label, $path, $extra]) {
            $html .= '<button type="button" class="pkcal-rail__btn"'
                . ' data-pkcal-rail="' . $key . '"' . $extra
                . ' aria-label="' . esc_attr($label) . '">'
                . self::icon($path, 21)
                . '<span>' . esc_html($label) . '</span></button>';
        }
        $html .= '<button type="button"'
            . ' class="pkcal-rail__btn pkcal-rail__btn--lock"'
            . ' data-pkcal-lock-edit aria-pressed="false"'
            . ' aria-label="' . esc_attr__('Lock editing', $t) . '"'
            . ' title="' . esc_attr__('Lock editing', $t) . '">'
            . '<span data-pkcal-lock-icon aria-hidden="true">'
            . self::icon('<rect x="5" y="11" width="14" height="9"/>'
                . '<path d="M8 11V7a4 4 0 0 1 7.8-1.2"/>', 21)
            . '</span><span data-pkcal-lock-label>'
            . esc_html__('Lock', $t) . '</span></button>';
        return $html . '</nav>';
    }

    /* Side drawer next to the rail: add, text, and uploads views. */
    private static function drawerHtml(): string
    {
        $t = 'padangkita-calendar-page';
        $action = static function (string $attr, string $label, string $path): string {
            return '<button type="button" class="pkcal-drawer__action" ' . $attr . '>'
                . Renderer::icon($path, 20) . '<span>' . esc_html($label)
                . '</span></button>';
        };
        $textPath = '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>';
        $imagePath = '<rect x="3" y="5" width="18" height="14"/>'
            . '<circle cx="8.5" cy="10" r="1.6"/><path d="m5 19 5-5 3 3 3-3 3 3"/>';
        $uploadPath = '<path d="M12 16V4m0 0 4 4m-4-4L8 8"/>'
            . '<path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>';
        $html = '<aside class="pkcal-drawer" data-pkcal-drawer hidden aria-label="'
            . esc_attr__('Elements', $t) . '">'
            . '<div class="pkcal-drawer__head"><h2 data-pkcal-drawer-title>'
            . esc_html__('Elements', $t) . '</h2>'
            . '<button type="button" class="pkcal-icon-btn pkcal-close-btn"'
            . ' data-pkcal-drawer-close aria-label="' . esc_attr__('Close', $t)
            . '" title="' . esc_attr__('Close', $t) . '">'
            . self::icon('<path d="M6 6l12 12M18 6L6 18"/>', 16) . '</button></div>'
            . '<div class="pkcal-drawer__body">'
            . '<div data-pkcal-drawer-view="elements">'
            . $action('data-pkcal-add-text', __('Add text', $t), $textPath)
            . $action('data-pkcal-add-image', __('Add image', $t), $imagePath)
            . $action('data-pkcal-upload-open', __('Upload image', $t), $uploadPath)
            . $action('data-pkcal-add-shape="rectangle"', __('Add rectangle', $t),
                '<rect x="4" y="6" width="16" height="12"/>')
            . $action('data-pkcal-add-shape="circle"', __('Add circle', $t),
                '<circle cx="12" cy="12" r="8"/>')
            . $action('data-pkcal-add-shape="line"', __('Add line', $t),
                '<path d="M4 18 20 6"/>')
            . $action('data-pkcal-add-calendar', __('Add calendar widget', $t),
                '<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4"/>')
            . $action('data-pkcal-blank-canvas', __('Blank canvas', $t),
                '<rect x="4" y="4" width="16" height="16"/>')
            . '<p class="pkcal-field__hint">'
            . esc_html__('Images are independent elements. Drag and drop or paste them onto the canvas, then layer them freely.', $t)
            . '</p></div>'
            . '<div data-pkcal-drawer-view="text" hidden>'
            . $action('data-pkcal-add-text', __('Add text', $t), $textPath)
            . $action('data-pkcal-rail-font', __('Font', $t),
                '<path d="M5 20 12 4l7 16M7.6 14h8.8"/>')
            . $action('data-pkcal-rail-typography', __('Typography', $t),
                '<path d="M5 6h14M5 12h14M5 18h8"/>')
            . '<p class="pkcal-field__hint">'
            . esc_html__('Double-click any text on the canvas to edit it inline.', $t)
            . '</p></div>'
            . '<div data-pkcal-drawer-view="uploads" hidden>'
            . '<button type="button" class="pkcal-uploads__button"'
            . ' data-pkcal-uploads-pick>'
            . self::icon($uploadPath, 18) . '<span>'
            . esc_html__('Upload image', $t) . '</span></button>'
            . '<input type="file" accept="image/*" multiple hidden'
            . ' data-pkcal-uploads-input>'
            . '<div class="pkcal-uploads__drop" data-pkcal-uploads-drop'
            . ' tabindex="0" role="button" aria-label="'
            . esc_attr__('Upload image', $t) . '">'
            . self::icon($imagePath, 28)
            . '<strong>' . esc_html__('Drag and drop an image here', $t)
            . '</strong><span>'
            . esc_html__('or click to choose from your device', $t)
            . '</span></div>'
            . '<h3 class="pkcal-uploads__title">'
            . esc_html__('Recent uploads', $t) . '</h3>'
            . '<div class="pkcal-uploads__grid" data-pkcal-uploads-grid></div>'
            . '<p class="pkcal-field__hint" data-pkcal-uploads-empty>'
            . esc_html__('No uploads yet. Upload an image and it will appear here.', $t)
            . '</p>'
            . '<p class="pkcal-field__hint">'
            . esc_html__('Large images are compressed in your browser before use. Nothing is uploaded to the server.', $t)
            . '</p></div>'
            . '</div></aside>';
        return $html;
    }

    /* Bottom-right zoom cluster: slider, percent, fit. */
    private static function zoombarHtml(): string
    {
        $t = 'padangkita-calendar-page';
        return '<div class="pkcal-zoombar">'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-zoom-out'
            . ' aria-label="' . esc_attr__('Zoom out', $t) . '">'
            . self::icon('<path d="M5 12h14"/>', 16) . '</button>'
            . '<input type="range" class="pkcal-zoombar__slider"'
            . ' data-pkcal-zoom-slider min="10" max="300" step="1" value="100"'
            . ' aria-label="' . esc_attr__('Zoom', $t) . '">'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-zoom-in'
            . ' aria-label="' . esc_attr__('Zoom in', $t) . '">'
            . self::icon('<path d="M12 5v14M5 12h14"/>', 16) . '</button>'
            . '<button type="button" class="pkcal-zoombar__pct" data-pkcal-zoom-fit'
            . ' aria-label="' . esc_attr__('Fit to screen', $t) . '">100%</button>'
            . '<button type="button" class="pkcal-icon-btn" data-pkcal-zoom-fit-btn'
            . ' aria-label="' . esc_attr__('Fit to screen', $t) . '">'
            . self::icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 16)
            . '</button></div>';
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
            . ' aria-label="' . esc_attr__('Close', $t) . '" title="'
            . esc_attr__('Close', $t) . '">'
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
            ], $d['weekStart'])
            . self::check('showHeader', __('Show header', $t),
                $d['showHeader'])
            . self::check('showCalendar', __('Show calendar', $t), true));

        $countryOptions = self::countryOptions();
        $html .= self::group(__('Holidays', $t), true, 'holiday',
            (count(Admin::supportedCountries()) > 1
                ? self::select('country', __('Country', $t), $countryOptions,
                    $d['countryChoice']) : '')
            . (count(Admin::supported()['languages']) > 1
                ? self::select('language', __('Language', $t),
                    array_intersect_key(Admin::LANGUAGES,
                        array_flip(Admin::supported()['languages'])),
                    $d['language']) : '')
            . self::check('showHolidays', __('Show holidays', $t), true)
            . self::holidayNotesRadio('editor', $d['holidayNotesMode'])
            . self::check('showLegend', __('Show legend', $t), $d['showLegend'])
            . self::check('showHijri', __('Show Hijri month', $t), $d['showHijri'])
            . self::check('showJavanese', __('Javanese calendar', $t), $d['showJavanese'])
            . self::check('showArabic', __('Arabic calendar', $t), $d['showArabic'])
            . self::check('showAdjacent', __('Adjacent month dates', $t), $d['showAdjacent'])
            . self::check('showToday', __('Mark today', $t), true));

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
            . esc_html__('Layout background only. Transparent stays transparent in PNG export and shows as a checkerboard here; PDF uses white.', $t)
            . '</p>';
        $html .= self::group(__('Background', $t), false, 'background',
            $bgPresets
            . self::color('bg', __('Background color', $t), $d['colors']['bg'])
            . self::select('bgPattern', __('Background pattern', $t), [
                'plain' => __('Plain', $t),
                'dots' => __('Dots', $t),
                'grid' => __('Grid', $t),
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

        $html .= self::group(__('Design size', $t), false, 'layout',
            self::sizeFields($d));
        $html .= self::group(__('Typography', $t), false, 'names',
            self::typographyFields($d));

        $names = '<p class="pkcal-field__hint">'
            . esc_html__('Leave empty to use the language default.', $t) . '</p>';
        foreach (self::dayNames('en') as $i => $label) {
            $names .= self::text('dayName' . $i, $label, '', 'data-pkcal-day-name="' . $i . '"');
        }
        $html .= self::group(__('Day names', $t), false, 'names', $names);

        $months = '<p class="pkcal-field__hint">'
            . esc_html__('Leave empty to use the language default.', $t) . '</p>';
        foreach (self::monthNames('en') as $i => $label) {
            $months .= self::text('monthName' . $i, $label, '', 'data-pkcal-month-name="' . $i . '"');
        }
        $html .= self::group(__('Month names', $t), false, 'names', $months);

        $html .= '</div><div class="pkcal-panel__foot">'
            . '<button type="button" class="pkcal-btn pkcal-btn--ghost" data-pkcal-reset>'
            . esc_html__('Reset to start', $t) . '</button></div>';
        $html .= '</aside>';
        return $html;
    }

    /** @param array<string, mixed> $d */
    private static function sizeFields(array $d): string
    {
        $t = 'padangkita-calendar-page';
        return self::select('sizePreset', __('Design size', $t), [
                'auto' => __('Auto (layout size)', $t),
                'a4-portrait' => 'A4 ' . __('Portrait', $t) . ' (1240 x 1754)',
                'a4-landscape' => 'A4 ' . __('Landscape', $t) . ' (1754 x 1240)',
                'a3-portrait' => 'A3 ' . __('Portrait', $t) . ' (1754 x 2480)',
                'a3-landscape' => 'A3 ' . __('Landscape', $t) . ' (2480 x 1754)',
                'square' => __('Square', $t) . ' (1080 x 1080)',
                'story' => __('Story', $t) . ' (1080 x 1920)',
                'custom' => __('Custom', $t),
            ], $d['sizePreset'])
            . '<label class="pkcal-field"><span>' . esc_html__('Width (px)', $t)
            . '</span><input type="number" min="320" max="6000" step="10"'
            . ' data-pkcal-size="designWidth" value=""></label>'
            . '<label class="pkcal-field"><span>' . esc_html__('Height (px)', $t)
            . '</span><input type="number" min="320" max="6000" step="10"'
            . ' data-pkcal-size="designHeight" value=""></label>'
            . self::check('lockAspect', __('Lock aspect ratio', $t), true)
            . '<p class="pkcal-field__hint" data-pkcal-size-current></p>';
    }

    /** @param array<string, mixed> $d */
    private static function typographyFields(array $d): string
    {
        $t = 'padangkita-calendar-page';
        $roles = [
            'title' => __('Title', $t),
            'subtitle' => __('Subtitle', $t),
            'month' => __('Month title', $t),
            'weekday' => __('Weekday names', $t),
            'day' => __('Day numbers', $t),
            'list' => __('Holiday list', $t),
            'footer' => __('Footer text', $t),
            'text' => __('Added text', $t),
        ];
        $html = '<p class="pkcal-field__hint">'
            . esc_html__('Size is a percentage of the layout base size. Everything can be adjusted.', $t)
            . '</p>';
        foreach ($roles as $role => $label) {
            $value = $d['typography'][$role];
            $html .= '<div class="pkcal-typo" data-pkcal-typo-role="' . $role . '">'
                . '<div class="pkcal-typo__head"><span>' . esc_html($label) . '</span>'
                . '<label class="pkcal-typo__bold"><input type="checkbox"'
                . ' data-pkcal-typo="' . $role . '.bold"'
                . ($value['bold'] ? ' checked' : '') . '> '
                . esc_html__('Bold', $t) . '</label></div>'
                . self::typoSlider($role, 'size', __('Size', $t), $value['size'], 50, 220, '%')
                . self::typoSlider($role, 'lineHeight', __('Line height', $t), $value['lineHeight'], 80, 220, '%')
                . self::typoSlider($role, 'letterSpacing', __('Letter spacing', $t), $value['letterSpacing'], -3, 14, 'px')
                . '</div>';
        }
        return $html;
    }

    private static function typoSlider(
        string $role, string $prop, string $label, int $value,
        int $min, int $max, string $unit
    ): string {
        return '<label class="pkcal-typo__row"><span>' . esc_html($label) . '</span>'
            . '<input type="range" min="' . $min . '" max="' . $max . '" step="1"'
            . ' data-pkcal-typo="' . $role . '.' . $prop . '" value="' . $value . '">'
            . '<output data-pkcal-typo-out="' . $role . '.' . $prop . '">'
            . $value . $unit . '</output></label>';
    }

    private static function exportPanelHtml(): string
    {
        $t = 'padangkita-calendar-page';
        $format = '';
        foreach (['png' => 'PNG', 'pdf' => 'PDF'] as $value => $label) {
            $format .= '<button type="button" class="pkcal-export__format"'
                . ' data-pkcal-export-format="' . $value . '" aria-pressed="'
                . ($value === 'png' ? 'true' : 'false') . '">'
                . esc_html($label) . '</button>';
        }
        return '<aside class="pkcal-panel pkcal-export" data-pkcal-export-panel hidden'
            . ' aria-label="' . esc_attr__('Export', $t) . '">'
            . '<div class="pkcal-panel__head"><span class="pkcal-panel__heading">'
            . '<h2>' . esc_html__('Export', $t) . '</h2>'
            . '<span class="pkcal-panel__sub" data-pkcal-export-summary></span></span>'
            . '<button type="button" class="pkcal-icon-btn pkcal-close-btn"'
            . ' data-pkcal-export-close aria-label="' . esc_attr__('Close', $t)
            . '" title="' . esc_attr__('Close', $t) . '">'
            . '<svg viewBox="0 0 24 24" width="16" height="16" fill="none"'
            . ' stroke="currentColor" stroke-width="2.4" stroke-linecap="round"'
            . ' aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
            . '<div class="pkcal-panel__body pkcal-export__body">'
            . '<div class="pkcal-export__preview">'
            . '<canvas data-pkcal-export-preview width="720" height="520"'
            . ' aria-hidden="true"></canvas></div>'
            . '<div class="pkcal-field"><span>' . esc_html__('Format', $t) . '</span>'
            . '<div class="pkcal-export__formats" role="group" aria-label="'
            . esc_attr__('Format', $t) . '">' . $format . '</div></div>'
            . self::exportSelect('scale', __('Scale', $t), [
                '1' => '1x', '2' => '2x', '3' => '3x'], '2')
            . '<label class="pkcal-field pkcal-field--check" data-pkcal-export-transparent-row>'
            . '<input type="checkbox" data-pkcal-export-transparent><span>'
            . esc_html__('Transparent background', $t) . '</span></label>'
            . '<div data-pkcal-export-page-fields hidden>'
            . self::exportSelect('pageSize', __('Page size', $t), [
                'auto' => __('Auto (follow design)', $t),
                'a2' => 'A2', 'a3' => 'A3', 'a4' => 'A4', 'a5' => 'A5',
                'letter' => 'Letter', 'legal' => 'Legal',
                'tabloid' => 'Tabloid'], 'auto')
            . self::exportSelect('orientation', __('Orientation', $t), [
                'auto' => __('Auto', $t), 'portrait' => __('Portrait', $t),
                'landscape' => __('Landscape', $t)], 'auto')
            . '</div>'
            . '<label class="pkcal-field"><span>' . esc_html__('Quality', $t)
            . '</span><input type="range" min="50" max="100" step="5" value="95"'
            . ' data-pkcal-export-quality></label>'
            . '<p class="pkcal-field__hint" data-pkcal-export-output></p>'
            . '<div class="pkcal-export__size">'
            . '<div class="pkcal-field"><span>' . esc_html__('Design size', $t)
            . '</span></div>'
            . '<label class="pkcal-field"><span>' . esc_html__('Width (px)', $t)
            . '</span><input type="number" min="320" max="6000" step="10"'
            . ' data-pkcal-size="designWidth" value=""></label>'
            . '<label class="pkcal-field"><span>' . esc_html__('Height (px)', $t)
            . '</span><input type="number" min="320" max="6000" step="10"'
            . ' data-pkcal-size="designHeight" value=""></label>'
            . '</div>'
            . '</div>'
            . '<div class="pkcal-panel__foot">'
            . '<button type="button" class="pkcal-btn pkcal-btn--primary"'
            . ' data-pkcal-export-download>' . esc_html__('Download', $t)
            . '</button></div></aside>';
    }

    /** @param array<string, string> $options */
    private static function exportSelect(
        string $key, string $label, array $options, string $value
    ): string {
        $html = '<div class="pkcal-field"><span>' . esc_html($label) . '</span>'
            . '<div class="pkcal-dropdown" data-pkcal-export-dropdown="' . $key
            . '" data-value="' . esc_attr($value) . '">'
            . '<button type="button" class="pkcal-dropdown__trigger"'
            . ' aria-haspopup="listbox" aria-expanded="false" aria-label="'
            . esc_attr($label) . '"><span class="pkcal-dropdown__value">'
            . esc_html($options[$value]) . '</span>'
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
        return '<details class="pkcal-group" data-pkcal-group="' . esc_attr($icon) . '"' . ($open ? ' open' : '') . '>'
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

    private static function holidayNotesRadio(string $where, string $mode): string
    {
        $t = 'padangkita-calendar-page';
        $options = [
            'off' => __('Off', $t),
            'month' => __('Per month', $t),
            'year' => __('Per year', $t),
        ];
        $html = '<div class="pkcal-field pkcal-radio-group" role="radiogroup"'
            . ' aria-label="' . esc_attr__('Holiday notes', $t) . '">'
            . '<span>' . esc_html__('Holiday notes', $t) . '</span>'
            . '<div class="pkcal-radio-group__options">';
        foreach ($options as $value => $label) {
            $html .= '<label class="pkcal-radio-option">'
                . '<input type="radio" name="pkcal-holiday-notes-'
                . esc_attr($where) . '" value="' . esc_attr($value) . '"'
                . ' data-pkcal-setting="holidayNotesMode"'
                . ($mode === $value ? ' checked' : '')
                . '><span>' . esc_html($label) . '</span></label>';
        }
        return $html . '</div></div>';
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
    private static function monthHtml(
        int $year, int $month, array $holidays, string $language = 'en',
        string $country = 'id'
    ): string
    {
        $today = Frontend::today();
        $first = new DateTimeImmutable(sprintf('%04d-%02d-01', $year, $month), $today->getTimezone());
        $lead = (int) $first->format('N') - 1;
        $cells = (int) (ceil(($lead + (int) $first->format('t')) / 7) * 7);
        $cursor = $first->modify("-{$lead} days");
        $html = '<section><h2>' . esc_html(self::monthNames($language)[$month - 1] . ' ' . $year)
            . '</h2><div class="pkcal-fallback__grid">';
        for ($cell = 0; $cell < $cells; $cell++) {
            $iso = $cursor->format('Y-m-d');
            $holiday = $holidays[$iso] ?? null;
            $mode = Admin::supported()['holidayNameMode'];
            $holidayName = $holiday === null ? '' : ($mode === 'official'
                ? $holiday['name']
                : HolidayNames::translate($holiday['name'],
                    $mode === 'english' ? 'en' : $language, $country));
            $html .= '<span' . ($holiday ? ' title="' . esc_attr($holidayName) . '"' : '')
                . '>' . esc_html($cursor->format('j')) . '</span>';
            $cursor = $cursor->modify('+1 day');
        }
        return $html . '</div></section>';
    }

}
