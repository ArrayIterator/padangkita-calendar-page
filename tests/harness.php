<?php

declare(strict_types=1);

/*
 * Local harness with WordPress stubs. Run: php tests/harness.php
 * Proves holiday data, supported country/language settings, theme-only
 * header/footer shell, SEO shell, panel markup, and AJAX without a WP install.
 */

define('ABSPATH', '/tmp/');
define('PKCAL_VERSION', '0.7.0');
define('PKCAL_FILE', dirname(__DIR__) . '/padangkita-calendar-page.php');
define('PKCAL_DIR', dirname(__DIR__) . '/');
define('PKCAL_URL', 'https://example.test/wp-content/plugins/padangkita-calendar-page/');

$GLOBALS['hooks'] = [];
$GLOBALS['is_calendar'] = true;
$GLOBALS['today'] = new DateTimeImmutable('2026-12-22', new DateTimeZone('Asia/Jakarta'));
$GLOBALS['option'] = [];
$GLOBALS['options'] = [];
$GLOBALS['options_pages'] = [];
$GLOBALS['locale'] = 'id_ID';
$GLOBALS['content'] = '<p>SEO copy about the calendar.</p>';
$GLOBALS['loop'] = 0;

function add_action(string $hook, $callback, int $priority = 10, int $args = 1): void
{
    $GLOBALS['hooks'][$hook][] = $callback;
}
function add_filter(string $hook, $callback, int $priority = 10, int $args = 1): void
{
    $GLOBALS['hooks'][$hook][] = $callback;
}
function load_plugin_textdomain(...$args): bool
{
    return true;
}
function plugin_basename(string $file): string
{
    return basename(dirname($file)) . '/' . basename($file);
}
function __($text, $domain = null)
{
    return $text;
}
function esc_html($text): string
{
    return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8');
}
function esc_attr($text): string
{
    return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8');
}
function esc_textarea($text): string
{
    return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8');
}
function esc_url($url): string
{
    return htmlspecialchars((string) $url, ENT_QUOTES, 'UTF-8');
}
function esc_html__($text, $domain = null): string
{
    return esc_html($text);
}
function esc_attr__($text, $domain = null): string
{
    return esc_attr($text);
}
function is_page(): bool
{
    return true;
}
function get_queried_object_id(): int
{
    return 42;
}
function get_page_template_slug(int $id): string
{
    return $GLOBALS['is_calendar'] ? 'padangkita-calendar-page' : '';
}
function current_datetime(): DateTimeImmutable
{
    return $GLOBALS['today'];
}
function home_url(string $path = '/'): string
{
    return 'https://example.test' . $path;
}
function get_the_title(): string
{
    return 'Kalender';
}
function get_bloginfo(string $show = ''): string
{
    return $show === 'charset' ? 'UTF-8' : 'Padangkita';
}
function bloginfo(string $show = ''): void
{
    echo get_bloginfo($show);
}
function language_attributes(): void
{
    echo 'lang="id"';
}
function body_class(string $class = ''): void
{
    echo 'class="' . esc_attr($class) . '"';
}
function wp_json_encode($data): string
{
    return json_encode($data, JSON_UNESCAPED_SLASHES);
}
function wp_head(): void
{
    echo '<!--wp-head-marker-->' . "\n";
}
function wp_footer(): void
{
    echo '<!--wp-footer-marker-->' . "\n";
}
function get_header(): void
{
    echo '<!--theme-header-marker-->';
    wp_head();
}
function get_footer(): void
{
    echo '<!--theme-footer-marker-->';
    wp_footer();
}
function have_posts(): bool
{
    return $GLOBALS['loop'] < 1;
}
function the_post(): void
{
    $GLOBALS['loop']++;
}
function get_the_content(): string
{
    return $GLOBALS['content'];
}
function the_content(): void
{
    echo $GLOBALS['content'];
}
function get_option(string $key, $default = false)
{
    if ($key === 'pkcal_supported') {
        return $GLOBALS['option'] === [] ? $default : $GLOBALS['option'];
    }
    return $GLOBALS['options'][$key] ?? $default;
}
function update_option(string $key, $value, $autoload = null): bool
{
    $GLOBALS['options'][$key] = $value;
    return true;
}
function wp_create_nonce(string $action): string
{
    return 'nonce-' . $action;
}
function check_ajax_referer(string $action): bool
{
    return true;
}
function wp_send_json_success($payload = null, int $status = 200): void
{
    wp_send_json(['success' => true, 'data' => $payload], $status);
}
function wp_send_json_error($payload = null, int $status = 400): void
{
    wp_send_json(['success' => false, 'data' => $payload], $status);
}
function get_locale(): string
{
    return $GLOBALS['locale'];
}
function sanitize_text_field($text): string
{
    return trim(strip_tags((string) $text));
}
function admin_url(string $path = ''): string
{
    return 'https://example.test/wp-admin/' . $path;
}
function wp_unslash($value)
{
    return $value;
}
function register_setting(string $group, string $name, array $args = []): void
{
    $GLOBALS['registered_settings'][$name] = $args;
}
function add_options_page($title, $menu, $cap, $slug, $callback): void
{
    $GLOBALS['options_pages'][$slug] = [$title, $menu, $cap];
}
function settings_fields(string $group): void
{
    echo '<input type="hidden" name="option_page" value="' . esc_attr($group) . '">';
}
function submit_button(): void
{
    echo '<input type="submit" value="Save">';
}
function current_user_can(string $cap, ...$args): bool
{
    if ($cap === 'unfiltered_html') {
        return $GLOBALS['can_unfiltered_html'] ?? true;
    }
    return true;
}
function get_stylesheet_directory_uri(): string
{
    return 'https://example.test/wp-content/themes/koperasikita-child';
}
function get_template_directory_uri(): string
{
    return 'https://example.test/wp-content/themes/koperasikita';
}

final class JsonSent extends Exception
{
    public $payload;
    public int $status;

    public function __construct($payload, int $status)
    {
        parent::__construct('json');
        $this->payload = $payload;
        $this->status = $status;
    }
}
function wp_send_json($payload, int $status = 200): void
{
    throw new JsonSent($payload, $status);
}

final class StubAsset
{
    public string $src;
    public mixed $ver;

    public function __construct(string $src, mixed $ver = false)
    {
        $this->src = $src;
        $this->ver = $ver;
    }
}
final class StubRegistry
{
    /** @var array<string, StubAsset> */
    public array $registered = [];
    /** @var string[] */
    public array $queue = [];

    public function add(string $handle, string $src): void
    {
        $this->registered[$handle] = new StubAsset($src);
        $this->queue[] = $handle;
    }
}
$GLOBALS['wp_styles'] = new StubRegistry();
$GLOBALS['wp_scripts'] = new StubRegistry();
function wp_enqueue_style(string $handle, string $src = '', array $deps = [], $ver = false): void
{
    $GLOBALS['wp_styles']->registered[$handle] = new StubAsset($src, $ver);
    if (!in_array($handle, $GLOBALS['wp_styles']->queue, true)) {
        $GLOBALS['wp_styles']->queue[] = $handle;
    }
}
function wp_enqueue_script(string $handle, string $src = '', array $deps = [], $ver = false, bool $footer = false): void
{
    $GLOBALS['wp_scripts']->registered[$handle] = new StubAsset($src, $ver);
    if (!in_array($handle, $GLOBALS['wp_scripts']->queue, true)) {
        $GLOBALS['wp_scripts']->queue[] = $handle;
    }
}
function wp_dequeue_style(string $handle): void
{
    $GLOBALS['wp_styles']->queue = array_values(array_diff($GLOBALS['wp_styles']->queue, [$handle]));
}
function wp_deregister_style(string $handle): void
{
    unset($GLOBALS['wp_styles']->registered[$handle]);
}
function wp_dequeue_script(string $handle): void
{
    $GLOBALS['wp_scripts']->queue = array_values(array_diff($GLOBALS['wp_scripts']->queue, [$handle]));
}
function wp_deregister_script(string $handle): void
{
    unset($GLOBALS['wp_scripts']->registered[$handle]);
}

$GLOBALS['site_transients'] = [];
function get_site_transient(string $key)
{
    return $GLOBALS['site_transients'][$key] ?? false;
}
function set_site_transient(string $key, $value, int $ttl = 0): bool
{
    $GLOBALS['site_transients'][$key] = $value;
    return true;
}
function delete_site_transient(string $key): bool
{
    unset($GLOBALS['site_transients'][$key]);
    return true;
}
function is_wp_error($value): bool
{
    return $value instanceof WP_Error;
}
final class WP_Error
{
}
function wp_remote_get(string $url, array $args = [])
{
    $GLOBALS['remote_urls'][] = $url;
    return $GLOBALS['remote_response'] ?? new WP_Error();
}
function wp_remote_retrieve_response_code($response): int
{
    return is_array($response) ? (int) ($response['code'] ?? 0) : 0;
}
function wp_remote_retrieve_body($response): string
{
    return is_array($response) ? (string) ($response['body'] ?? '') : '';
}

require PKCAL_DIR . 'inc/Holidays.php';
require PKCAL_DIR . 'inc/HolidayNames.php';
require PKCAL_DIR . 'inc/HolidayOverrides.php';
require PKCAL_DIR . 'inc/Admin.php';
require PKCAL_DIR . 'inc/Renderer.php';
require PKCAL_DIR . 'inc/Ajax.php';
require PKCAL_DIR . 'inc/Frontend.php';
require PKCAL_DIR . 'inc/Updater.php';
require PKCAL_DIR . 'inc/Plugin.php';

use Padangkita\CalendarPage\Admin;
use Padangkita\CalendarPage\Ajax;
use Padangkita\CalendarPage\Frontend;
use Padangkita\CalendarPage\Holidays;
use Padangkita\CalendarPage\HolidayNames;
use Padangkita\CalendarPage\HolidayOverrides;
use Padangkita\CalendarPage\Plugin;
use Padangkita\CalendarPage\Updater;
use Padangkita\CalendarPage\Renderer;

$failures = 0;
function check(string $label, bool $ok): void
{
    global $failures;
    echo ($ok ? 'PASS' : 'FAIL') . ' ' . $label . "\n";
    if (!$ok) {
        $failures++;
    }
}

// Client tool: no block, no metabox, only supported country/language admin.
Plugin::boot();
Admin::menu();
check('no block or metabox code', !file_exists(PKCAL_DIR . 'inc/Block.php')
    && !file_exists(PKCAL_DIR . 'inc/PageMeta.php')
    && !file_exists(PKCAL_DIR . 'inc/Settings.php')
    && !isset($GLOBALS['hooks']['add_meta_boxes']));
check('admin menu is Calendar Builder manage_options',
    ($GLOBALS['options_pages'][Admin::PAGE] ?? null) === ['Calendar Builder', 'Calendar Builder', 'manage_options']);

// Supported settings sanitize.
$clean = Admin::sanitize(['countries' => ['US', 'zz', 'id'], 'languages' => ['en', 'ar', 'fr']]);
check('sanitize drops unknown country/language', $clean['countries'] === ['id', 'us']
    && $clean['languages'] === ['en', 'fr']);
check('sanitize empty falls back to all', Admin::sanitize(['countries' => [], 'languages' => []])
    === Admin::defaults());
check('sanitize non-array falls back', Admin::sanitize('x') === Admin::defaults());

// Supported years modes.
check('default years this year +1', Admin::allowedYears() === [2026, 2027]);
check('this year only', Admin::allowedYearsFor(['yearMode' => 'this_year'], 2026) === [2026]);
check('only year 2027', Admin::allowedYearsFor(['yearMode' => 'only_year', 'onlyYear' => 2027], 2026) === [2027]);
check('only year sanitize clamp', Admin::sanitize(['yearMode' => 'only_year', 'onlyYear' => 9999])['onlyYear'] === 2200);
check('years ahead 3', Admin::allowedYearsFor(['yearMode' => 'ahead', 'yearsAhead' => 3], 2026)
    === [2026, 2027, 2028, 2029]);
check('custom range past and future',
    Admin::allowedYearsFor(['yearMode' => 'custom', 'yearFrom' => 2024, 'yearTo' => 2028], 2026)
    === [2024, 2025, 2026, 2027, 2028]);
$reversed = Admin::sanitize(['yearMode' => 'custom', 'yearFrom' => 2030, 'yearTo' => 2025]);
check('reversed custom range sanitized', $reversed['yearFrom'] === 2025 && $reversed['yearTo'] === 2030);
$wide = Admin::sanitize(['yearMode' => 'custom', 'yearFrom' => 1900, 'yearTo' => 2200]);
check('custom range max span 50', $wide['yearTo'] - $wide['yearFrom'] === 50);
check('years ahead clamped 1-10', Admin::sanitize(['yearsAhead' => 99])['yearsAhead'] === 10
    && Admin::sanitize(['yearsAhead' => 0])['yearsAhead'] === 1);
check('bad year mode falls back', Admin::sanitize(['yearMode' => 'nope'])['yearMode'] === 'ahead');
$GLOBALS['option'] = [];
$tz = new DateTimeZone('Asia/Jakarta');
check('default year auto next year in December under 31 days left',
    Admin::defaults()['defaultYearMode'] === 'auto'
    && Admin::defaultYear(new DateTimeImmutable('2026-11-30', $tz)) === 2026
    && Admin::defaultYear(new DateTimeImmutable('2026-12-01', $tz)) === 2027
    && Admin::defaultYear(new DateTimeImmutable('2026-12-22', $tz)) === 2027
    && Admin::sanitize(['defaultYearMode' => 'nope'])['defaultYearMode'] === 'auto');
$GLOBALS['option'] = ['defaultYearMode' => 'current'];
check('default year current mode stays current in December',
    Admin::defaultYear(new DateTimeImmutable('2026-12-22', $tz)) === 2026);
$GLOBALS['option'] = ['defaultYearMode' => 'next'];
check('default year next mode always next year',
    Admin::defaultYear(new DateTimeImmutable('2026-06-15', $tz)) === 2027);
$GLOBALS['option'] = ['yearMode' => 'this_year', 'defaultYearMode' => 'auto'];
check('default year clamped to supported years',
    Admin::defaultYear(new DateTimeImmutable('2026-12-22', $tz)) === 2026);
$GLOBALS['option'] = [];

// English is the default initial language when supported.
$GLOBALS['option'] = ['countries' => ['id', 'us'], 'languages' => ['en', 'id']];
$GLOBALS['locale'] = 'id_ID';
check('initial language en by default on id site', Admin::initialLanguage() === 'en');
$GLOBALS['locale'] = 'en_US';
check('initial language en from site locale', Admin::initialLanguage() === 'en');
$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id']];
check('initial language falls back to first supported', Admin::initialLanguage() === 'id');
$GLOBALS['option'] = ['countries' => ['us'], 'languages' => ['en']];
$GLOBALS['locale'] = 'id_ID';
check('initial language en when id unsupported', Admin::initialLanguage() === 'en');
check('english listed first', array_key_first(Admin::LANGUAGES) === 'en');
check('languages es fr de pt nl ja ko zh hi ms, no arabic',
    array_keys(Admin::LANGUAGES) === ['en', 'id', 'es', 'fr', 'de', 'pt',
        'nl', 'ja', 'ko', 'zh', 'hi', 'ms']);
$namesOk = true;
foreach (array_keys(Admin::LANGUAGES) as $code) {
    $namesOk = $namesOk && count(Renderer::monthNames($code)) === 12
        && count(Renderer::dayNames($code)) === 7
        && Renderer::monthNames($code)[0] !== ''
        && isset(Renderer::legendLabels()[$code]['generic'],
            Renderer::legendLabels()[$code]['heading'],
            Renderer::legendLabels()[$code]['joint']);
}
check('every language months days legend heading', $namesOk
    && Renderer::monthNames('es')[0] === 'Enero'
    && Renderer::monthNames('ja')[11] === '12月'
    && Renderer::dayNames('de')[0] === 'Mo'
    && array_keys(Renderer::calendarNames()) === array_keys(Admin::LANGUAGES));

// Holiday data.
$years = Holidays::years();
check('id 2026 17+8, 2027 18+8', count($years[2026]['national']) === 17
    && count($years[2026]['joint_leave']) === 8
    && count($years[2027]['national']) === 18
    && count($years[2027]['joint_leave']) === 8);
check('packs id plus language countries', array_keys(Holidays::countries()) === [
    'id', 'au', 'ca', 'cn', 'de', 'es', 'fr', 'gb', 'in', 'jp', 'kr',
    'my', 'nl', 'pt', 'us']);
$packsOk = true;
foreach (['es', 'fr', 'de', 'pt', 'nl', 'jp', 'kr', 'cn', 'in', 'my'] as $code) {
    foreach ([2026, 2027] as $year) {
        $pack = Holidays::years($code)[$year] ?? null;
        $packsOk = $packsOk && $pack !== null
            && count($pack['national']) >= 8
            && str_starts_with((string) $pack['source'], 'https://')
            && (string) $pack['decree'] !== '';
        foreach (array_keys($pack['national'] ?? []) as $date) {
            $packsOk = $packsOk && str_starts_with($date, $year . '-');
        }
    }
}
check('new country packs official source decree dates', $packsOk
    && count(Holidays::years('jp')[2026]['national']) === 18
    && count(Holidays::years('kr')[2027]['national']) === 24
    && count(Holidays::years('cn')[2026]['national']) === 13
    && count(Holidays::years('my')[2027]['national']) === 15);

// Payload reflects supported lists + site locale.
$GLOBALS['option'] = ['countries' => ['id', 'us'], 'languages' => ['id']];
$defaults = Renderer::defaults('Kalender');
$payload = Renderer::payload($defaults, Holidays::all('id'));
check('payload supported countries only', array_keys($payload['countries']) === ['id', 'us']);
check('payload supported languages only', array_keys($payload['languages']) === ['id']);
check('payload site locale', $payload['siteLocale'] === 'id_ID');
check('payload allowed years', $payload['years'] === [2026, 2027]);
$templates = Renderer::templates();
check('templates 60 plus presets', count($templates) >= 60);
check('template categories covered', count(array_unique(array_column($templates, 'category'))) === 6);
check('template ids unique', count(array_unique(array_column($templates, 'id'))) === count($templates));
check('templates cover layouts', count(array_unique(array_column(
    array_column($templates, 'settings'), 'layout'))) >= 4);
check('payload templates shape', ($payload['templates'][0]['id'] ?? '') === 'year-grid'
    && isset($payload['templates'][0]['settings']['colors']['headerBg']));
check('defaults language falls back when en unsupported', $defaults['language'] === 'id');
check('defaults saturday not red, sunday red',
    $defaults['colors']['saturday'] === '#2563eb' && $defaults['colors']['sunday'] === '#d92323'
    && $defaults['colors']['headerBg'] === '#ffffff'
    && $defaults['designStyle'] === 'yeargrid');

// AJAX: supported ok, unsupported and unknown rejected.
$ok = Ajax::payload('us', 2026);
check('ajax supported us 2026', !isset($ok['error']) && count($ok['holidays']) === 11);
$unsupported = Ajax::payload('gb', 2026);
check('ajax unsupported country rejected', ($unsupported['error'] ?? '') === 'unknown_country');
$unknown = Ajax::payload('zz', 2026);
check('ajax unknown country rejected', ($unknown['error'] ?? '') === 'unknown_country');
$GLOBALS['option'] = [];
$noPack = Ajax::payload('ca', 2027);
check('ajax allowed year without pack empty, no decree', $noPack['year'] === 2027
    && $noPack['holidays'] === [] && $noPack['decree'] === '');
$outside = Ajax::payload('id', 2030);
check('ajax outside supported years rejected', ($outside['error'] ?? '') === 'year_not_supported'
    && $outside['years'] === [2026, 2027]);
$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id'],
    'yearMode' => 'custom', 'yearFrom' => 2024, 'yearTo' => 2025];
$past = Ajax::payload('id', 2024);
check('ajax custom past year allowed, no pack marks', !isset($past['error'])
    && $past['holidays'] === []);
check('ajax current year rejected under custom past range',
    (Ajax::payload('id', 2026)['error'] ?? '') === 'year_not_supported');
$GLOBALS['option'] = [];

// Theme header/footer wrap the landing: theme assets stay.
$GLOBALS['wp_styles']->add('theme-style', 'https://example.test/wp-content/themes/koperasikita/app.css');
$GLOBALS['wp_styles']->add('theme-combined', 'https://example.test/wp-content/uploads/koperasikita/combined-abc.css');
$GLOBALS['wp_styles']->add('wp-block-library', 'https://example.test/wp-includes/css/block.css');
$GLOBALS['wp_styles']->add('seo-css', 'https://example.test/wp-content/plugins/seo/seo.css');
$GLOBALS['wp_scripts']->add('theme-app', 'https://example.test/wp-content/themes/koperasikita/app.js');
$GLOBALS['wp_scripts']->add('site-kit', 'https://example.test/wp-content/plugins/google-site-kit/js.js');
Frontend::enqueue();
check('theme + combined kept for header/footer', isset($GLOBALS['wp_styles']->registered['theme-style'])
    && isset($GLOBALS['wp_styles']->registered['theme-combined'])
    && isset($GLOBALS['wp_scripts']->registered['theme-app']));
check('core/plugin/own kept', isset($GLOBALS['wp_styles']->registered['wp-block-library'])
    && isset($GLOBALS['wp_styles']->registered['seo-css'])
    && isset($GLOBALS['wp_scripts']->registered['site-kit'])
    && isset($GLOBALS['wp_styles']->registered[Frontend::STYLE])
    && isset($GLOBALS['wp_scripts']->registered[Frontend::SCRIPT]));
check('body class added for theme header', in_array('pkcal-body',
    Frontend::bodyClass(['page']), true));
$template = (string) file_get_contents(PKCAL_DIR . 'templates/calendar-page.php');
check('landing uses theme header and footer', str_contains($template, 'get_header();')
    && str_contains($template, 'get_footer();')
    && !str_contains($template, 'pkcal-footer'));
$_GET['editor'] = '1';
check('editor query request detected', Frontend::isEditorRequest());
check('editor query noindex', Frontend::robots([]) === ['noindex' => true, 'nofollow' => true]);
check('editor page body class', in_array('pkcal-editor-page',
    Frontend::bodyClass([]), true));
check('editor hides admin bar', Frontend::showAdminBar(true) === false);
Frontend::enqueue();
check('builder enqueues only its own css and js',
    array_keys($GLOBALS['wp_styles']->registered) === [Frontend::STYLE]
    && array_keys($GLOBALS['wp_scripts']->registered) === [Frontend::SCRIPT]
    && $GLOBALS['wp_styles']->queue === [Frontend::STYLE]
    && $GLOBALS['wp_scripts']->queue === [Frontend::SCRIPT]);
unset($_GET['editor']);
check('landing indexable', !Frontend::isEditorRequest() && Frontend::robots([]) === []);
check('landing keeps admin bar', Frontend::showAdminBar(true) === true
    && Frontend::showAdminBar(false) === false);
$adHtml = '<!-- Google AdSense snippet added by Site Kit -->'
    . '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1"></script>'
    . '<!-- End Google AdSense snippet added by Site Kit -->'
    . '<link rel="dns-prefetch" href="//pagead2.googlesyndication.com" />'
    . '<ins class="adsbygoogle" data-ad-client="ca-pub-1"></ins>'
    . '<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>'
    . '<style>.theme{color:red}</style>'
    . '<link rel="stylesheet" href="https://example.test/theme.css">'
    . '<link rel="canonical" href="https://example.test/calendar/">'
    . '<link rel="stylesheet" id="pkcal-calendar-css" href="https://example.test/wp-content/plugins/padangkita-calendar-page/assets/css/calendar-v0.7.0.css?ver=0.7.0">'
    . '<script id="pkcal-calendar-js" src="https://example.test/wp-content/plugins/padangkita-calendar-page/assets/js/calendar-canvas.js?ver=1"></script>';
$strippedAds = Frontend::stripAds($adHtml);
check('builder prints only its own css and js tags',
    !str_contains($strippedAds, 'googlesyndication')
    && !str_contains($strippedAds, 'adsbygoogle')
    && !str_contains($strippedAds, 'googletagmanager')
    && !str_contains($strippedAds, 'theme.css')
    && !str_contains($strippedAds, '.theme{')
    && str_contains($strippedAds, Frontend::stylePath())
    && str_contains($strippedAds, 'assets/js/calendar-canvas.js')
    && str_contains($strippedAds, 'rel="canonical"')
    && str_contains($template, 'Frontend::stripAds')
    && substr_count($template, 'Frontend::isolateBuilderAssets();') === 2);
check('own script is calendar-canvas', str_contains(
    $GLOBALS['wp_scripts']->registered[Frontend::SCRIPT]->src, 'calendar-canvas.js'));
check('css filename and enqueue carry plugin version',
    Frontend::stylePath() === 'assets/css/calendar-v' . PKCAL_VERSION . '.css'
    && str_ends_with($GLOBALS['wp_styles']->registered[Frontend::STYLE]->src,
        Frontend::stylePath())
    && $GLOBALS['wp_styles']->registered[Frontend::STYLE]->ver === PKCAL_VERSION
    && Frontend::optimizerExcludes([])[0] === Frontend::stylePath());
$missingVersionTag = Frontend::noOptimizeTag(
    '<link rel="stylesheet" href="https://example.test/'
        . Frontend::stylePath() . '">',
    Frontend::STYLE
);
$staleVersionTag = Frontend::noOptimizeTag(
    '<link rel="stylesheet" href="https://example.test/'
        . Frontend::stylePath() . '?x=1&ver=0.0.1">',
    Frontend::STYLE
);
check('final css tag always carries version query',
    str_contains($missingVersionTag, Frontend::stylePath() . '?ver=' . PKCAL_VERSION)
    && str_contains($staleVersionTag, '?x=1&ver=' . PKCAL_VERSION)
    && !str_contains($staleVersionTag, 'ver=0.0.1')
    && str_contains($missingVersionTag, 'data-no-optimize="1"'));

// Title clean.
$parts = Frontend::documentTitleParts(['title' => ['x'], 'site' => 'Padangkita']);
check('document title clean no Array', $parts === ['title' => 'Kalender', 'site' => 'Padangkita']);

// Render: panel controls, canvas, SEO H1/list, landmarks.
$html = Renderer::render('Kalender');
foreach (['data-pkcal-panel', 'data-pkcal-setting="layout"', 'data-pkcal-setting="country"',
    'data-pkcal-setting="language"', 'data-pkcal-color="saturday"',
    'data-pkcal-file="bgImage"',
    'data-pkcal-day-name="0"', 'data-pkcal-export-open', 'data-pkcal-export-panel', 'data-pkcal-reset', '<canvas', 'role="img"',
    'data-pkcal-setting="year"', 'data-pkcal-templates-open', 'data-pkcal-templates',
    'data-pkcal-template="year-grid"', 'data-pkcal-template-preview',
    'role="dialog"', 'aria-modal="true"', 'data-pkcal-overlay',
    'data-pkcal-toolbar', 'data-pkcal-add-text', 'data-pkcal-add-image',
    'data-pkcal-upload', 'data-pkcal-dropzone', 'data-pkcal-inline-editor',
    'pkcal-panel__body', 'pkcal-panel__foot', 'pkcal-group__icon',
    'pkcal-btn--ghost', 'pkcal-btn--danger', 'pkcal-close-btn',
    'data-pkcal-confirm', 'data-pkcal-saved', 'data-pkcal-app',
    'data-pkcal-viewport', 'data-pkcal-transform', 'data-pkcal-gear',
    'data-pkcal-zoom-in', 'data-pkcal-zoom-fit', 'data-pkcal-preview',
    'data-pkcal-history-open', 'data-pkcal-preloader',
    'data-pkcal-topbar-collapse', 'data-pkcal-undo',
    'data-pkcal-font-open', 'data-pkcal-fonts', 'data-pkcal-font-list',
    'data-pkcal-font-upload', 'data-pkcal-font-input',
    'data-pkcal-font-search', 'data-pkcal-font-fetch', 'data-pkcal-font-cats',
    'data-pkcal-font-dropzone', 'pkcal-dropzone__icon', 'pkcal-dropzone__title',
    'data-pkcal-dropdown', 'pkcal-dropdown__trigger', 'pkcal-dropdown__menu',
    'role="listbox"', 'role="option"', 'data-pkcal-color="saturday"',
    'pkcal-swatch__chip', 'data-pkcal-file-pick', 'pkcal-file-pick__btn',
    'accept=".woff2,.woff,.ttf,.otf"'] as $needle) {
    check('render contains ' . $needle, str_contains($html, $needle));
}
check('render H1 page title', str_contains($html, '<h1 class="pkcal-tool__title">Kalender</h1>'));
check('render has no monthly holiday section', !str_contains($html, '25 Desember 2026')
    && !str_contains($html, 'Public holidays this month'));
check('render landmarks', str_contains($html, '<aside') && str_contains($html, '<section class="pkcal-app is-canvas-loading"'));
check('render all 8 layouts offered', substr_count($html, 'pkcal-dropdown__option') >= 8
    && str_contains($html, 'data-value="twelve-poster"')
    && str_contains($html, 'data-value="descending"'));
check('no native select or color input in render', !str_contains($html, '<select')
    && !str_contains($html, 'type="color"'));
$canvasJs = file_get_contents(PKCAL_DIR . 'assets/js/calendar-canvas.js');
$cssFiles = glob(PKCAL_DIR . 'assets/css/calendar-v*.css');
$css = file_get_contents($cssFiles[0]);
check('topbar actions right, new design visible in topbar',
    str_contains($css, '.pkcal-topbar__actions {')
    && str_contains($css, 'margin-left: auto; justify-content: flex-end;')
    && str_contains($html, 'data-pkcal-reset')
    && strpos($html, 'data-pkcal-new-design') < strpos($html, 'data-pkcal-undo'));
check('dark landing contrast for dark themes',
    str_contains($css, 'html[data-color-scheme="dark"] body .padangkita-calendar-page.pkcal-shell')
    && str_contains($css, '@media (prefers-color-scheme: dark)')
    && str_contains($css, '--pkcal-landing-ink: #f2f2f0;')
    && str_contains($css, '.padangkita-calendar-page.pkcal-shell .pkcal-tool__head .pkcal-tool__title {')
    && str_contains($css, '.padangkita-calendar-page:not(.padangkita-calendar-page--editor) {')
    && str_contains($css, 'background: var(--kk-paper, #f4f6f9);')
    && str_contains($css, 'background: var(--kk-paper, #121212);')
    && str_contains($css, '.pkcal-side-section { background: var(--pkcal-landing-surface);'));
check('all css scoped inside padangkita-calendar-page wrapper',
    !str_contains($css, "\n.pkcal-")
    && !str_contains($css, 'body.pkcal-body')
    && str_contains($css, '.padangkita-calendar-page .pkcal-tool__title {')
    && str_contains($css, 'html body:has(.padangkita-calendar-page--scroll-lock)'));
check('every selector starts with html so themes cannot override',
    !preg_match('/(^|[\n{};,])\s*\.padangkita-calendar-page/', $css)
    && !preg_match('/(^|[\n{};,])\s*body[.:]/', $css)
    && str_contains($css, 'html body .padangkita-calendar-page .pkcal-tool__title {')
    && str_contains($css, 'html body .padangkita-calendar-page.pkcal-shell .pkcal-action-panel'));
check('no dashed lines in css', !str_contains($css, 'dashed'));
check('flat buttons, no translate or scale theatrics',
    !str_contains($css, 'translateY(')
    && !str_contains($css, 'scale(1.')
    && !str_contains($css, 'pkcal-drop-bob')
    && !str_contains($css, 'pkcal-shake')
    && !str_contains($css, 'pkcal-slide-in')
    && !str_contains($css, 'pkcal-pop-in')
    && !str_contains($css, 'pkcal-menu-in')
    && !str_contains($css, 'transition: all')
    && !str_contains($css, 'transition: transform'));
check('flat design has no drop shadows',
    preg_match_all('/box-shadow: ([^;]+);/', $css, $shadowMatches) > 0
    && !str_contains($css, 'drop-shadow')
    && array_filter($shadowMatches[1], static function ($shadow) {
        return $shadow !== 'none';
    }) === []);
check('selection label chip styled', str_contains($css, '.pkcal-element__label')
    && str_contains($canvasJs, 'pkcal-element__label'));
check('hover paints no selection box', !str_contains($css, '.pkcal-element:hover')
    && !str_contains($canvasJs, 'is-pointer-active')
    && str_contains($css, '.pkcal-element.is-selected { outline-color: #f4b942;')
    && str_contains($css, '.pkcal-element.is-selected .pkcal-element__label'));
check('handles are circles centered on corners',
    str_contains($css, 'aspect-ratio: 1')
    && str_contains($css, 'translate(-50%, -50%) scale(var(--pkcal-ui-scale')
    && str_contains($css, 'translate(50%, 50%) scale(var(--pkcal-ui-scale')
    && !str_contains($css, '.pkcal-element:hover .pkcal-element__label,'));
check('shell pinned below admin bar, page cannot scroll',
    str_contains($css, '--pkcal-admin-bar: 32px')
    && str_contains($css, '--pkcal-admin-bar: 46px')
    && str_contains($css, 'top: var(--pkcal-admin-bar, 0px)')
    && str_contains($css, '.padangkita-calendar-page--editor { margin: 0; overflow: hidden;'));
check('custom dropdown and color popover in js',
    str_contains($canvasJs, 'function createDropdown')
    && str_contains($canvasJs, 'function wireSwatch')
    && str_contains($canvasJs, 'pkcal-color-pop')
    && !str_contains($canvasJs, '<select')
    && !str_contains($canvasJs, 'type="color"'));
check('google fonts fetch in js', str_contains($canvasJs, 'fetchGoogleFamily')
    && str_contains($canvasJs, 'fonts.googleapis.com/css2'));
check('today bold accent, no circle', str_contains($canvasJs, 'isToday ? c.accent'));
check('editor indexeddb + compression in js', str_contains($canvasJs, 'createDesignStore')
    && str_contains($canvasJs, 'compressPlan'));
check('google fonts payload at least 20', count($payload['googleFonts'] ?? []) >= 20
    && ($payload['googleFonts'][0]['family'] ?? '') === 'Inter');
check('google fonts cover categories', count(array_unique(array_column(
    $payload['googleFonts'], 'category'))) >= 5);
check('templates may specify google fonts', str_contains(
    json_encode($templates), 'g:Playfair Display'));
check('font labels in payload', isset($payload['labels']['upload_custom_font'],
    $payload['labels']['font_load_failed'], $payload['fontLabels']['sans'],
    $payload['labels']['font_search'], $payload['labels']['font_fetch'],
    $payload['labels']['font_not_found'], $payload['layouts']['month']));
check('year dropdown options are supported years',
    str_contains($html, 'data-pkcal-setting="year"')
    && str_contains($html, 'data-value="2026"')
    && str_contains($html, 'data-value="2027"')
    && !str_contains($html, 'data-value="2028"'));
$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id'],
    'yearMode' => 'custom', 'yearFrom' => 2024, 'yearTo' => 2025];
$pastHtml = Renderer::render('Kalender');
check('year dropdown limited to custom range',
    str_contains($pastHtml, 'data-value="2024"')
    && str_contains($pastHtml, 'data-value="2025"')
    && !str_contains($pastHtml, 'data-value="2026"'));
$GLOBALS['option'] = [];

// Template: wp_head/wp_footer markers, H1, editor content SEO section.
$GLOBALS['loop'] = 0;
ob_start();
include PKCAL_DIR . 'templates/calendar-page.php';
$template = ob_get_clean();
check('template theme header and footer run', str_contains($template, '<!--theme-header-marker-->')
    && str_contains($template, '<!--theme-footer-marker-->')
    && str_contains($template, '<!--wp-head-marker-->')
    && str_contains($template, '<!--wp-footer-marker-->'));
check('template shell + H1', str_contains($template, 'pkcal-shell') && str_contains($template, '<h1'));
check('template editor content SEO section', str_contains($template, 'pkcal-content')
    && str_contains($template, 'SEO copy about the calendar.'));
check('template has no monthly holiday section', !str_contains($template, 'pkcal-seo-list')
    && !str_contains($template, 'Public holidays this month'));
check('article full width below builder row', strpos($template, 'pkcal-content')
        < strpos($template, 'data-pkcal-config')
    && str_contains($css, '.pkcal-main { position: sticky; top: calc(var(--pkcal-admin-bar')
    && str_contains($css, 'grid-column: 1; grid-row: 1; align-self: start;')
    && str_contains($css, '.pkcal-action-panel { grid-column: 2; grid-row: 1;')
    && str_contains($css, '.pkcal-landing > .pkcal-content { grid-column: 1 / -1;')
    && !str_contains($css, '.pkcal-landing > .pkcal-content { grid-column: 2;')
    && !str_contains($css, 'grid-row: 1 / span 2;'));

check('previous template sets deleted', !str_contains(json_encode($templates),
    'bauhaus-grid') && !str_contains(json_encode($templates), 'koran-pagi')
    && !str_contains(json_encode($templates), 'meja-kayu')
    && count($templates) >= 24);
check('templates carry typography defaults', isset(
    $templates[0]['settings']['typography']['holiday']['size']));
check('defaults modern dot marker no grid boxes',
    $defaults['holidayStyle'] === 'dot' && $defaults['gridStyle'] === 'none'
    && $defaults['font'] === 'g:Inter'
    && $defaults['layout'] === 'twelve-grid');
check('typography panel controls', str_contains($html, 'data-pkcal-typo="list.size"')
    && !str_contains($html, 'data-pkcal-typo="holiday.size"')
    && str_contains($html, 'data-pkcal-typo="title.lineHeight"')
    && str_contains($html, 'data-pkcal-typo="day.letterSpacing"'));
check('design size controls', str_contains($html, 'data-pkcal-size="designWidth"')
    && str_contains($html, 'data-pkcal-design-size')
    && str_contains($html, 'a4-portrait'));
check('one export button sidebar', substr_count($html, 'data-pkcal-export-open') === 1
    && str_contains($html, 'data-pkcal-export-panel')
    && str_contains($html, 'data-pkcal-export-download')
    && str_contains($html, 'data-pkcal-export-transparent')
    && !str_contains($html, 'data-pkcal-export-png')
    && !str_contains($html, 'data-pkcal-export-pdf')
    && !str_contains($html, 'data-pkcal-print'));
check('square design no roundRect', !str_contains($canvasJs, 'roundRect')
    && str_contains($css, 'html body .padangkita-calendar-page .pkcal-canvas-box, html body .padangkita-calendar-page .pkcal-canvas'));
check('dropdown menu portal above panel', str_contains($canvasJs,
    'wrapper.appendChild(menu)')
    && str_contains($canvasJs, 'function dropdownPlacement')
    && str_contains($css, 'background: #26272e; color: #eceef4;')
    && str_contains($css, 'min-height: 40px;')
    && !str_contains($css, 'pkcal-dropdown__menu--dark')
    && str_contains($css, '.pkcal-rotate-handle { position: absolute;')
    && str_contains($css, '.pkcal-pages__row { display: flex;')
    && str_contains($canvasJs, "row.className = 'pkcal-pages__row'"));
check('template picker list and preview', str_contains($html, 'pkcal-tpl__list')
    && str_contains($html, 'data-pkcal-template-preview')
    && str_contains($html, 'data-pkcal-template-apply')
    && substr_count($html, 'pkcal-tpl__row') >= 9
    && !str_contains($html, 'pkcal-template__thumb'));
check('empty image never drawn on canvas',
    !str_contains($canvasJs, 'hexA(c.accent, 0.10)')
    && str_contains($canvasJs, 'pruneEmptyImages')
    && str_contains($canvasJs, 'pkcal-element__empty')
    && str_contains($canvasJs, 'openUploadsPanel'));
check('settings panel groups do not clip',
    str_contains($css, '.pkcal-panel__body { display: block; }')
    && str_contains($css, '.pkcal-group { overflow: visible;'));
check('dropdown focus does not scroll panel shut',
    str_contains($canvasJs, 'focus({ preventScroll: true })')
    && str_contains($canvasJs, 'positionMenu(openMenu.trigger'));
check('every element editable text font color', str_contains($canvasJs,
    'function isCaptionElement')
    && str_contains($canvasJs, 'function drawCaption')
    && str_contains($canvasJs, 'data-tb-swatch="accent"')
    && str_contains($canvasJs, 'data-tb-swatch="holiday"')
    && str_contains($canvasJs, 'data-tb-swatch="textColor"')
    && str_contains($canvasJs, 'item.sheetW = design.w'));
check('context menu per element', str_contains($canvasJs, 'bindContextMenu')
    && str_contains($canvasJs, "'contextmenu'")
    && str_contains($css, '.pkcal-context__item'));
check('zoom shortcuts', str_contains($canvasJs, "event.key === '0') fitStage()")
    && str_contains($canvasJs, "event.key === '1') zoomBy(1 / view.scale)"));

check('layout background presets and patterns',
    str_contains($html, 'data-pkcal-bg-preset="transparent"')
    && str_contains($html, 'data-pkcal-setting="bgPattern"')
    && str_contains($html, 'data-pkcal-color="bgPattern"')
    && str_contains($canvasJs, 'bgPaintPlan')
    && str_contains($canvasJs, 'exportCanvas(opts.format, opts.scale, captureText)')
    && str_contains($css, '.pkcal-bg-preset__swatch--transparent'));

check('popup buttons readable contrast', str_contains($css,
    '.pkcal-popup .pkcal-btn--primary')
    && str_contains($css, 'background: #052962; border-color: #052962; color: #fff;')
    && !str_contains($css, '.pkcal-app .pkcal-btn')
    && str_contains($css, '.pkcal-popup .pkcal-btn:disabled'));
check('id_ID fully translated no fuzzy',
    !str_contains(file_get_contents(PKCAL_DIR
        . 'languages/padangkita-calendar-page-id_ID.po'), '#, fuzzy'));

check('free images independent of background',
    str_contains($html, 'multiple data-pkcal-upload-input')
    && str_contains($canvasJs, 'addImageFiles(event.dataTransfer.files, stagePoint(event))')
    && str_contains($canvasJs, "document.addEventListener('paste'")
    && str_contains($canvasJs, 'pendingUpload.create ? files : files.slice(0, 1)')
    && substr_count($canvasJs, 'openUploadsPanel') >= 2
    && !str_contains($canvasJs, "? el.id : 'background'"));
check('layer controls context keyboard only, not toolbar',
    !str_contains($canvasJs, 'data-tb="layer-front"')
    && !str_contains($canvasJs, 'typoToolbarControl')
    && str_contains($canvasJs, "applyLayer(el, 'front')")
    && str_contains($canvasJs, "applyLayer(el, 'back')")
    && str_contains($canvasJs, "event.code === 'BracketRight'")
    && str_contains($canvasJs, 'moveLayerOrder(state.elements, item.id, action)')
    && str_contains($html, 'Bring to front')
    && str_contains($html, 'Send to back'));

check('export loading state blocks double click',
    str_contains($canvasJs, 'if (exporting) return Promise.resolve();')
    && str_contains($canvasJs, 'download.disabled = true')
    && str_contains($canvasJs, 'download.disabled = false')
    && str_contains($canvasJs, "setAttribute('aria-busy', 'true')")
    && str_contains($canvasJs, 'pkcal-btn__spinner')
    && str_contains($canvasJs, 'function pageSpec(widthPx, heightPx)')
    && str_contains($css, '.pkcal-btn__spinner'));

check('export page sizes auto follow design plus paper sizes',
    str_contains($html, 'data-value="auto"')
    && str_contains($html, 'Auto (follow design)')
    && str_contains($html, 'data-value="a2"')
    && str_contains($html, 'data-value="a5"')
    && str_contains($html, 'data-value="legal"')
    && str_contains($html, 'data-value="tabloid"')
    && str_contains($canvasJs, "pageSize: 'auto'")
    && str_contains($canvasJs, 'widthPx / 150 * 25.4')
    && str_contains($canvasJs, 'doc.addPage(spec.format,')
    && !str_contains($canvasJs, 'opts.pageSize = state.printSize'));
check('canva chrome rail drawer zoombar',
    str_contains($html, 'pkcal-rail')
    && str_contains($html, 'data-pkcal-rail="templates"')
    && str_contains($html, 'data-pkcal-rail="elements"')
    && str_contains($html, 'data-pkcal-rail="text"')
    && str_contains($html, 'data-pkcal-rail="uploads"')
    && str_contains($html, 'data-pkcal-rail="background"')
    && str_contains($html, 'data-pkcal-rail="settings"')
    && str_contains($html, 'data-pkcal-drawer')
    && str_contains($html, 'pkcal-zoombar')
    && str_contains($html, 'data-pkcal-zoom-slider')
    && str_contains($css, '.pkcal-rail {')
    && str_contains($css, '.pkcal-toolbar { top: 64px; bottom: auto; left: 8px;')
    && str_contains($canvasJs, 'leftInset')
    && str_contains($canvasJs, 'data-pkcal-zoom-slider'));
check('dark context menu icons shortcuts copy paste',
    str_contains($css, '.pkcal-context__shortcut')
    && str_contains($css, 'background: #26272e;')
    && str_contains($canvasJs, 'pkcal-context__icon')
    && str_contains($canvasJs, "'Ctrl+Shift+]'")
    && str_contains($canvasJs, 'copyElement(el)')
    && str_contains($canvasJs, 'pasteElement()')
    && str_contains($html, 'Copy')
    && str_contains($html, 'Paste'));

check('drag isolation element only, background global not element',
    str_contains($canvasJs, 'event.stopPropagation();')
    && str_contains($canvasJs, "pointerDragAction(event.button, spaceHeld, el.type)")
    && str_contains($canvasJs, 'stripBackgroundElements(state.elements)')
    && !str_contains($canvasJs, 'el.y + el.h + g.pad')
    && !str_contains($canvasJs, "id: 'background', type: 'background'")
    && !str_contains($html, 'data-value="checker"'));
check('dropdown label from portaled menu options',
    str_contains($canvasJs, 'wrapper.pkcalOptions = options;')
    && str_contains($canvasJs, 'const options = wrapper.pkcalOptions'));
check('export preview contained, size helper synced on render',
    str_contains($css, '.pkcal-export__preview canvas { display: block;')
    && str_contains($css, 'max-height: 280px;')
    && str_contains($canvasJs, 'syncSizeInputs();'));
$templateIds = array_column($templates, 'id');
check('templates distinct design styles',
    array_slice($templateIds, 0, 6) === ['year-grid', 'modular-grid',
        'black-poster', 'red-frame', 'bold-numerals', 'hero-photo']
    && count(array_unique(array_column(
        array_column($templates, 'settings'), 'designStyle'))) >= 12);
check('template category filters', str_contains($html, 'data-pkcal-template-filter')
    && str_contains($html, 'data-pkcal-template-category')
    && str_contains($canvasJs, 'data-pkcal-template-scope'));
check('wall desk cover templates', count(array_filter($templates,
        static fn ($t) => $t['kind'] === 'wall')) >= 30
    && count(array_filter($templates,
        static fn ($t) => $t['kind'] === 'desk')) >= 15
    && count(array_filter($templates,
        static fn ($t) => $t['cover'])) >= 8
    && str_contains($html, 'data-pkcal-template-kind')
    && str_contains($html, 'data-pkcal-gallery-more')
    && str_contains($canvasJs, 'GALLERY_LIMIT')
    && str_contains($canvasJs, 'coverPage')
    && str_contains($css, '.pkcal-main { position: sticky;')
    && str_contains($css, '.pkcal-action-panel .pkcal-gallery__grid { max-height:'));
check('contact and classic hijri weton templates',
    in_array('contact-hero', $templateIds, true)
    && in_array('classic-indonesian-wall', $templateIds, true)
    && str_contains($canvasJs, 'islamic-umalqura')
    && str_contains($canvasJs, 'wetonLabel')
    && str_contains($canvasJs, "style === 'contact'")
    && str_contains($canvasJs, "style === 'classicid'"));
check('page strip svg icons tooltips', str_contains($canvasJs, 'pkcal-page__tools')
    && str_contains($canvasJs, 'dataset.tooltip')
    && !str_contains($canvasJs, "['duplicate_page', 'D'")
    && str_contains($css, '.pkcal-page__tool::after'));
$templatesFlatReadable = true;
foreach ($templates as $template) {
    $settings = $template['settings'];
    $typo = $settings['typography'];
    if (!in_array($settings['headerStyle'] ?? '', ['flat', 'gradient'], true)
        || ($typo['day']['size'] ?? 0) < 110
        || ($typo['holiday']['size'] ?? 0) < 120
        || ($typo['month']['size'] ?? 0) < 112) {
        $templatesFlatReadable = false;
    }
}
check('templates flat readable typography', $templatesFlatReadable);
check('templates no boxes or borders',
    array_unique(array_column(array_column($templates, 'settings'),
        'gridStyle')) === ['none']
    && !str_contains($canvasJs, 'strokeRect')
    && !str_contains($canvasJs, "gridStyle === 'cells'")
    && str_contains($css, '.padangkita-calendar-page .pkcal-gallery__card')
    && str_contains($css, 'border: none; box-shadow: none;'));

check('canva toolbar text image calendar, segmented font filter',
    str_contains($canvasJs, "data-tb=\"italic\"")
    && str_contains($canvasJs, "data-tb=\"underline\"")
    && str_contains($canvasJs, "data-tb=\"lineHeight\"")
    && str_contains($canvasJs, "tbButton('flipH'")
    && str_contains($canvasJs, "action === 'year'")
    && str_contains($css, '.pkcal-font-cats { display: flex; flex-wrap: nowrap;')
    && str_contains($css, '.pkcal-font-cat.is-active { background: #fff;'));
check('uploads left panel grid recent indexeddb',
    str_contains($html, 'data-pkcal-uploads-grid')
    && str_contains($html, 'data-pkcal-uploads-drop')
    && str_contains($html, 'data-pkcal-uploads-pick')
    && str_contains($canvasJs, "store.put('uploads'")
    && str_contains($canvasJs, 'recordRecentUploads(results)')
    && str_contains($canvasJs, 'openUploadsPanel')
    && str_contains($css, '.pkcal-uploads__grid'));

check('color labels horizontal above full width swatch',
    str_contains($css, 'grid-template-columns: repeat(2, minmax(132px, 1fr))')
    && str_contains($css, '.pkcal-field--color { display: grid;')
    && str_contains($css, '.pkcal-field--color .pkcal-swatch { width: 100%;')
    && str_contains($css, 'overflow-wrap: normal; word-break: normal;'));
check('dropdown selected check visible, font footer clear of list',
    str_contains($css, '.pkcal-dropdown__option.is-selected .pkcal-dropdown__check { opacity: 1; }')
    && str_contains($css, '.pkcal-popup__card:has(.pkcal-font-list) > * { flex: none; }')
    && str_contains($css, '.pkcal-font-dropzone { position: static;'));
$po = file_get_contents(PKCAL_DIR . 'languages/padangkita-calendar-page-id_ID.po');
check('font helper translated once, not concatenated',
    substr_count($po, 'Pilih font, atau ketik nama font Google Fonts lalu tekan Enter.') === 1
    && !str_contains($po, 'ambil langsung.Pilih font'));

check('header section edited on canvas, restore toggle in settings',
    !str_contains($html, 'data-pkcal-group="header"')
    && substr_count($html, 'data-pkcal-setting="headerTitle"') === 1
    && str_contains($html, 'data-pkcal-settings-panel')
    && str_contains($html, 'data-pkcal-setting="showHeader"')
    && str_contains($html, 'data-pkcal-setting="showCalendar"')
    && !str_contains($html, 'data-pkcal-file="headerImage"')
    && ($defaults['showHeader'] ?? false) === true
    && str_contains($canvasJs, "id: 'headerImage'")
    && str_contains($canvasJs, "el.type === 'headerImage'"));

check('shape line rectangle elements generic editor',
    str_contains($html, 'data-pkcal-add-shape="rectangle"')
    && str_contains($html, 'data-pkcal-add-shape="circle"')
    && str_contains($html, 'data-pkcal-add-shape="line"')
    && str_contains($canvasJs, "el.type === 'shape'")
    && str_contains($canvasJs, "el.type === 'line'")
    && str_contains($canvasJs, "['text', 'image', 'shape', 'line']"));
check('segmented labels readable, overflow selection visible',
    str_contains($css, '-webkit-text-fill-color: #33445e;')
    && str_contains($canvasJs, 'is-overflow')
    && str_contains($css, '.pkcal-overflow-badge'));

check('image editor blank canvas and calendar widgets',
    str_contains($html, 'data-pkcal-add-calendar')
    && str_contains($html, 'data-pkcal-blank-canvas')
    && str_contains($canvasJs, 'el.settings')
    && str_contains($canvasJs, 'widgetMonths')
    && str_contains($canvasJs, 'state.blank = true'));

check('sheet bounds repair and template size reset',
    str_contains($canvasJs, 'repairCoreElements(state.elements')
    && str_contains($canvasJs, 'state.printSize = settings.printSize')
    && str_contains($canvasJs, '300 dpi')
    && str_contains($canvasJs, 'fitElementToSheet(el, g)'));
check('multi-select group align distribute lock opacity rotate',
    str_contains($canvasJs, 'elementsInMarquee(state.elements, rect)')
    && str_contains($canvasJs, 'selectElement(el.id, true)')
    && str_contains($canvasJs, "event.key.toLowerCase() === 'g'")
    && str_contains($canvasJs, 'groupSelection()')
    && str_contains($canvasJs, 'ungroupSelection()')
    && str_contains($canvasJs, 'alignElements(selectedElements()')
    && str_contains($canvasJs, 'distributeElements(selectedElements()')
    && str_contains($canvasJs, "data-tb=\"opacity\"")
    && str_contains($canvasJs, "data-tb=\"rotation\"")
    && str_contains($canvasJs, 'pkcal-rotate-handle')
    && str_contains($canvasJs, 'ctx.globalAlpha = elementOpacity(el)'));
check('overflow badge snap clamp text wrap in box',
    str_contains($canvasJs, 'pkcal-overflow-badge')
    && str_contains($canvasJs, 'overflow_outside_sheet')
    && str_contains($canvasJs, 'snapMoveDelta(members')
    && str_contains($canvasJs, 'clampElementsToSheet(selectedElements(), design)')
    && str_contains($canvasJs, 'ctx.rect(el.x, el.y, el.w, el.h)')
    && str_contains($css, '.pkcal-marquee')
    && str_contains($css, '.pkcal-selection-box.is-overflow'));

check('joint leave named in per-month notes, marker on date',
    str_contains($canvasJs, 'displayHolidayName(item)')
    && str_contains($canvasJs, 'holidayCellLayout(g.cellH, numSize')
    && !str_contains($canvasJs, 'ctx.rect(cx + 2, cy + 2, cellW - 4, g.cellH - 4)'));

check('date numbers one size and weight, holiday or not',
    str_contains($canvasJs, 'function dayNumberSize(baseCellH, cellW')
    && str_contains($canvasJs, "font(dayTypo.bold ? '800' : '600',")
    && !str_contains($canvasJs, 'dayTypo.bold || holiday || isToday'));

check('pdf export yields between pages, async encode, retryable load',
    str_contains($canvasJs, 'await yieldFrame();')
    && str_contains($canvasJs, 'await canvasBlob(off,')
    && !str_contains($canvasJs, "off.toDataURL('image/png')")
    && str_contains($canvasJs, "undefined, 'FAST')")
    && str_contains($canvasJs, 'pdfPromise = null;'));

check('one page design hides download options chevron',
    str_contains($canvasJs, 'function syncDownloadOptions()')
    && str_contains($canvasJs, 'syncDownloadOptions();')
    && str_contains($canvasJs, 'trigger.hidden = single;')
    && str_contains($css,
        '.pkcal-download__trigger[hidden] { display: none; }'));

check('disabled download faded pill, border matches fill',
    str_contains($css, '.pkcal-download__pill:disabled,')
    && str_contains($css, 'border: 1px solid var(--pkcal-landing-primary);')
    && str_contains($css, 'opacity: 0.55; cursor: not-allowed;'));

check('delete undo added widget shape persistence',
    substr_count($canvasJs, "data-pkcal-add-calendar") === 1
    && substr_count($canvasJs, "data-pkcal-blank-canvas") === 1
    && str_contains($canvasJs, 'uniqueElementId')
    && str_contains($canvasJs, 'removableElementIds(members)')
    && str_contains($canvasJs, 'flushSave();')
    && str_contains($canvasJs, 'json === lastStateJson')
    && !str_contains($canvasJs, 'lastUndoJson'));
check('toolbar in topbar, calendar click resolves element',
    str_contains($css, '.pkcal-topbar .pkcal-toolbar { position: static;')
    && str_contains($canvasJs, 'positionToolbar();')
    && str_contains($canvasJs, 'resolveClickElement(state.elements, point.x, point.y)')
    && str_contains($css, 'transform: none; z-index: 32;'));
check('templates poster principles not copies',
    str_contains($canvasJs, "style === 'yeargrid'")
    && str_contains($canvasJs, "style === 'modular'")
    && str_contains($canvasJs, "style === 'blackposter'")
    && str_contains($canvasJs, "style === 'redframe'")
    && str_contains($canvasJs, "style === 'numerals'")
    && str_contains($canvasJs, "style === 'hero'"));

check('page first preview, editor overlay on demand',
    str_contains($html, 'data-pkcal-open-editor')
    && str_contains($html, 'Edit with Editor')
    && str_contains($html, 'data-pkcal-close-editor')
    && !str_contains($html, 'is-editor-open')
    && str_contains($canvasJs, 'setEditorOpen(true)')
    && str_contains($canvasJs, 'setEditorOpen(false)')
    && str_contains($css, '.pkcal-app.is-editor-open { position: fixed;')
    && str_contains($css, '.padangkita-calendar-page--editor { overflow: auto; }'));
check('landing preview clean, editor stage only when open',
    str_contains($css, '.pkcal-app:not(.is-editor-open) { background: transparent;')
    && str_contains($css, '.pkcal-app:not(.is-editor-open) .pkcal-viewport::before { content: none; }')
    && str_contains($canvasJs, 'app.style.height'));
check('landing preview left action panel right simple',
    str_contains($html, 'pkcal-preview-card')
    && str_contains($html, 'pkcal-action-panel')
    && str_contains($html, 'data-pkcal-landing-export="pdf"')
    && !str_contains($html, 'data-pkcal-landing-export="print"')
    && !str_contains($html, 'data-pkcal-export-format="print"')
    && !str_contains($canvasJs, 'window.print')
    && str_contains($html, 'data-pkcal-landing-export="png"')
    && str_contains($html, 'Download PDF')
    && str_contains($html, 'Make your own version')
    && str_contains($html, 'pkcal-gallery__grid')
    && str_contains($css, 'grid-template-columns: minmax(0, 1fr) 300px')
    && str_contains($canvasJs, 'ResizeObserver')
    && str_contains($canvasJs, "querySelector('.pkcal-main')"));
check('multi page editor strip and export all pdf',
    str_contains($html, 'data-pkcal-pages')
    && str_contains($canvasJs, 'renderPageStrip')
    && str_contains($canvasJs, 'applyStyleToPages')
    && str_contains($canvasJs, 'doc.addPage')
    && str_contains($css, '.pkcal-app.is-editor-open .pkcal-pages'));

check('print wraps full, no decree or ellipsis in design',
    !str_contains($canvasJs, 'truncate(')
    && !str_contains($canvasJs, 'decrees')
    && str_contains($canvasJs, 'function drawMonthNotes')
    && str_contains($canvasJs, 'monthNotesUnderMonths(state, months.length)')
    && str_contains($canvasJs, 'partitionHolidayNotes(units, cols)')
    && !str_contains($html, 'pkcal-seo-list')
    && !str_contains($html, 'Public holidays this month'));
check('blank subtitle default and legacy migration',
    str_contains($canvasJs, 'stripLegacySubtitle(state)')
    && !str_contains($html, 'official decree'));
check('editor hides admin bar, drawer closed, preview refit',
    str_contains($css, 'body:has(.padangkita-calendar-page .pkcal-app.is-editor-open) #wpadminbar')
    && str_contains($css, 'html:has(.padangkita-calendar-page .pkcal-app.is-editor-open)')
    && str_contains($css, '.padangkita-calendar-page:has(.pkcal-app.is-editor-open) {')
    && str_contains($css, '--pkcal-admin-bar: 0px; }')
    && str_contains($canvasJs, "[data-pkcal-drawer], [data-pkcal-panel]")
    && str_contains($canvasJs, 'requestAnimationFrame(() => requestAnimationFrame(fitStage))'));

$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id']];
$siteDefaults = Renderer::defaults('Kalender');
check('default title is site title, subtitle blank',
    $siteDefaults['headerTitle'] === 'Padangkita'
    && $siteDefaults['subtitle'] === ''
    && $siteDefaults['year'] === 2027);
$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id'],
    'defaultTitle' => '  <b>Judul Admin</b>  ',
    'defaultSubtitle' => '  <i>Sub Admin</i>  '];
$adminDefaults = Renderer::defaults('Kalender');
check('admin default title override and subtitle',
    $adminDefaults['headerTitle'] === 'Judul Admin'
    && $adminDefaults['subtitle'] === 'Sub Admin'
    && Admin::sanitize($GLOBALS['option'])['defaultTitle'] === 'Judul Admin');
check('default subtitle blank, never decree wording',
    Admin::sanitize(['defaultSubtitle' =>
        'Hari libur nasional dan cuti bersama'])['defaultSubtitle'] === ''
    && Admin::sanitize(['defaultSubtitle' =>
        'Hari libur nasional dan cuti bersama.'])['defaultSubtitle'] === ''
    && Admin::sanitize(['defaultSubtitle' =>
        'Public holidays and joint leave, straight from the official decree.'])
        ['defaultSubtitle'] === ''
    && Admin::sanitize(['defaultSubtitle' => 'Sub Admin'])
        ['defaultSubtitle'] === 'Sub Admin'
    && !array_filter(Renderer::templates(), static fn ($template) =>
        array_key_exists('showHolidayLabel', $template['settings'])));
$GLOBALS['option'] = ['countries' => ['id', 'us'],
    'languages' => ['en', 'id'], 'defaultCountry' => 'us',
    'defaultLanguage' => 'id', 'defaultTemplate' => 'neon-month',
    'defaultTitle' => 'Judul Admin', 'defaultSubtitle' => 'Sub Admin',
    'defaultFooter' => 'Footer Admin'];
$activeDefaults = Renderer::defaults('Kalender');
check('admin default options active in defaults',
    $activeDefaults['country'] === 'us'
    && $activeDefaults['countryChoice'] === 'us'
    && $activeDefaults['language'] === 'id'
    && $activeDefaults['templateId'] === 'neon-month'
    && $activeDefaults['headerTitle'] === 'Judul Admin'
    && $activeDefaults['subtitle'] === 'Sub Admin'
    && $activeDefaults['footerText'] === 'Footer Admin'
    && Admin::sanitize(['countries' => ['id'],
        'defaultCountry' => 'us'])['defaultCountry'] === 'auto'
    && Admin::sanitize(['languages' => ['id'],
        'defaultLanguage' => 'en'])['defaultLanguage'] === 'id'
    && Admin::sanitize(['defaultTemplate' => 'Bad Template!'])
        ['defaultTemplate'] === 'year-grid');
$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id'],
    'defaultCountry' => 'none'];
$singleDefaults = Renderer::defaults('Kalender');
$singleHtml = Renderer::render('Kalender');
check('single supported country hides country select',
    $singleDefaults['country'] === 'id'
    && $singleDefaults['countryChoice'] === 'id'
    && !str_contains($singleHtml, 'data-pkcal-setting="country"')
    && str_contains($canvasJs, 'supported.length === 1')
    && str_contains($canvasJs, 'applyDefaultTemplate')
    && str_contains($canvasJs, 'defaults.templateId'));
$_SERVER['HTTP_CF_IPCOUNTRY'] = 'US';
$GLOBALS['option'] = ['countries' => ['id', 'us'],
    'languages' => ['en', 'id'], 'defaultCountry' => 'id'];
$autoDefaults = Renderer::defaults('Kalender');
check('auto country label names detected country, fixed default wins',
    $autoDefaults['country'] === 'id'
    && $autoDefaults['autoCountry'] === 'us'
    && str_contains(Renderer::render('Kalender'),
        'Automatic (United States (federal))'));
unset($_SERVER['HTTP_CF_IPCOUNTRY']);
$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id'],
    'defaultTitle' => 'Judul Admin', 'defaultSubtitle' => 'Sub Admin'];
ob_start();
Admin::renderPage();
$adminHtml = ob_get_clean();
check('admin default option fields rendered',
    str_contains($adminHtml, 'Default Options')
    && str_contains($adminHtml, '[defaultCountry]')
    && str_contains($adminHtml, '[defaultLanguage]')
    && str_contains($adminHtml, '[defaultTemplate]')
    && str_contains($adminHtml, '[defaultFooter]')
    && str_contains($adminHtml, '[defaultTitle]')
    && str_contains($adminHtml, '[defaultSubtitle]')
    && str_contains($adminHtml, '[holidayNameMode]')
    && str_contains($adminHtml, 'Translate to the calendar language')
    && str_contains($adminHtml, '[defaultYearMode]')
    && str_contains($adminHtml, 'Ads and Custom Code')
    && str_contains($adminHtml, '[landingAdCode]')
    && str_contains($adminHtml, '[popupAdCode]')
    && str_contains($adminHtml, 'Automatic: next year in December')
    && str_contains($adminHtml, 'placeholder="Padangkita"')
    && str_contains($adminHtml, 'Holiday Management')
    && str_contains($adminHtml, 'data-pkcal-holiday-admin')
    && str_contains($adminHtml, 'data-holiday-fetch')
    && str_contains($adminHtml, 'data-holiday-save')
    && str_contains($adminHtml, 'data-holiday-add')
    && str_contains($adminHtml, 'data-holiday-reset')
    && str_contains($adminHtml, 'Translation language'));
$GLOBALS['option'] = [];

check('preloader editor only, lazy editor load, preview pager',
    str_contains($html, 'data-pkcal-preloader role="status" hidden')
    && str_contains($canvasJs, 'function loadEditor()')
    && str_contains($canvasJs, "!document.body.classList.contains('pkcal-editor-page')")
    && !str_contains($canvasJs, 'restoreDesign().then(detectCountry)')
    && str_contains($html, 'data-pkcal-preview-pager')
    && str_contains($canvasJs, 'renderPreviewPager')
    && str_contains($canvasJs, 'Landing preview gestures')
    && str_contains($canvasJs, 'state.activePage + (dx < 0 ? 1 : -1)')
    && str_contains($canvasJs, 'landingPointers.size === 2')
    && str_contains($canvasJs, 'distance / landingPinch.distance')
    && str_contains($canvasJs, 'clampLandingView')
    && str_contains($canvasJs, "app.classList.remove('is-landing-zoomed')")
    && str_contains($css, ':not(.is-editor-open):not(.is-preview) .pkcal-viewport')
    && str_contains($css, 'touch-action: pan-y; }')
    && str_contains($css, '.pkcal-app.is-landing-zoomed'));

check('canvas skeleton server printed, removed after first paint',
    str_contains($html, 'class="pkcal-app is-canvas-loading"')
    && str_contains($html, 'aria-busy="true"')
    && str_contains($html, 'data-pkcal-canvas-skeleton role="status">')
    && !str_contains($html, 'data-pkcal-canvas-skeleton role="status" hidden')
    && substr_count($html, 'pkcal-canvas-skeleton__month') === 12
    && substr_count($html, 'Preparing your calendar...') === 2
    && str_contains($canvasJs, 'function clearCanvasSkeleton()')
    && str_contains($canvasJs, "app.classList.remove('is-canvas-loading')")
    && str_contains($canvasJs, 'skeleton.remove()')
    && str_contains($css, '.pkcal-canvas-skeleton { position: absolute;')
    && str_contains($css, '.pkcal-canvas-skeleton.is-done { opacity: 0; }')
    && str_contains($css,
        '.pkcal-app.is-canvas-loading .pkcal-preview-actions {'));

check('landing country and language custom dropdowns',
    substr_count($html, 'data-pkcal-setting="country"') >= 2
    && substr_count($html, 'data-pkcal-setting="language"') >= 2
    && str_contains($html, 'pkcal-landing-options')
    && str_contains($html, 'Automatic (Indonesia)')
    && !str_contains($html, 'Automatic (my country)')
    && str_contains($canvasJs, 'updateAutoCountryLabel')
    && str_contains($canvasJs, 'defaults.autoCountry')
    && str_contains($html, 'No holidays')
    && !str_contains($html, '<select')
    && str_contains($canvasJs, "key === 'language'")
    && str_contains($canvasJs, 'page.state.countryChoice = value')
    && str_contains($canvasJs, 'page.state.language = value'));
check('landing preview read-only, year changeable',
    str_contains($html, 'data-pkcal-year-prev')
    && str_contains($html, 'data-pkcal-year-next')
    && str_contains($html, 'data-pkcal-year-value')
    && str_contains($canvasJs, 'function editorIsOpen()')
    && str_contains($canvasJs, 'function setYear(year)')
    && str_contains($canvasJs, "overlay.innerHTML = '';"));

check('full page preview center actions only, esc, pager, read-only',
    !str_contains($html, 'data-pkcal-fullscreen"')
    && !str_contains($html, 'pkcal-fullscreen-btn')
    && !str_contains($css, 'pkcal-fullscreen-btn')
    && str_contains($html, 'data-pkcal-fullscreen-center')
    && str_contains($html, 'data-pkcal-fullpage')
    && str_contains($css, '.pkcal-preview-actions { position: absolute; left: 50%; top: 50%;')
    && str_contains($css, '.pkcal-main.is-fullscreen-preview .pkcal-preview-pager')
    && str_contains($canvasJs, 'requestFullscreen')
    && str_contains($canvasJs, 'fullscreenchange')
    && str_contains($canvasJs, "event.key === 'Escape' && app && app.classList.contains('is-preview')")
    && str_contains($canvasJs, 'renderPreviewPager();')
    && str_contains($css, '.pkcal-app.is-preview .pkcal-overlay'));
check('preview close X icon, back minimizes, touch pinch',
    str_contains($html, 'data-pkcal-preview-exit hidden')
    && str_contains($html, 'aria-label="Exit preview"')
    && str_contains($html, 'title="Exit preview"')
    && str_contains($html, 'M18 6 6 18M6 6l12 12')
    && !str_contains($html, '>Exit preview</button>')
    && str_contains($css, '.pkcal-app.is-preview .pkcal-preview-exit')
    && str_contains($css, 'width: 44px; height: 44px; padding: 0; border: none;')
    && str_contains($canvasJs, 'previewPushedHistory')
    && str_contains($canvasJs, 'window.history.back()')
    && str_contains($canvasJs, "previewApi.set(next.popup === 'preview', false, true);")
    && str_contains($canvasJs, 'Android Back / Esc left native fullscreen')
    && str_contains($css, '.pkcal-app.is-preview .pkcal-canvas { touch-action: none;')
    && str_contains($canvasJs, 'viewport.setPointerCapture(event.pointerId)')
    && str_contains($canvasJs, 'distance / pinch.distance')
    && str_contains($canvasJs, 'function togglePreviewZoom(clientX, clientY)')
    && str_contains($canvasJs, 'doubleTapAt = event.timeStamp;'));
check('holiday names per month, never on the date',
    !array_key_exists('showHolidayLabel', $defaults)
    && ($defaults['showLegend'] ?? null) === true
    && !str_contains($canvasJs, 'holiday && state.showHolidayLabel')
    && str_contains($canvasJs, "state.showList || state.showHolidayLabel")
    && ($defaults['holidayNotesMode'] ?? null) === 'off'
    && str_contains($canvasJs, "state.holidayStyle === 'dot'")
    && str_contains($canvasJs, 'function drawList')
    && str_contains($canvasJs, 'normalizeOptionDefaults'));
check('sidebar option toggles landing and editor',
    !str_contains($html, 'data-pkcal-setting="showHolidayLabel"')
    && !str_contains($html, 'data-pkcal-setting="showList"')
    && substr_count($html, 'type="radio" name="pkcal-holiday-notes-landing"') === 3
    && substr_count($html, 'type="radio" name="pkcal-holiday-notes-editor"') === 3
    && substr_count($html, 'data-pkcal-setting="holidayNotesMode"') === 6
    && substr_count($html, 'data-pkcal-setting="showLegend"') === 2
    && substr_count($html, 'data-pkcal-setting="showHijri"') === 2
    && substr_count($html, 'data-pkcal-setting="showJavanese"') === 2
    && substr_count($html, 'data-pkcal-setting="showArabic"') === 2
    && substr_count($html, '>Arabic calendar</span>') === 2
    && substr_count($html, 'data-pkcal-setting="showAdjacent"') === 2
    && substr_count($html, '>Adjacent month dates</span>') === 2
    && ($defaults['showAdjacent'] ?? null) === true
    && str_contains($canvasJs, 'function adjacentDays(year, month, weekStart)')
    && str_contains($canvasJs, 'state.showAdjacent === false')
    && str_contains($canvasJs, 'function arabicHijriDay(year, month, day)')
    && !str_contains($html, 'Holiday label on date')
    && substr_count($html, '>Holiday notes</span>') === 2
    && substr_count($html, 'value="off"') === 2
    && substr_count($html, 'value="month" data-pkcal-setting="holidayNotesMode"') === 2
    && substr_count($html, 'value="year"') === 2
    && substr_count($html, '>Per month</span>') === 2
    && substr_count($html, '>Per year</span>') === 2
    && !str_contains($html, 'Show holiday list')
    && str_contains($canvasJs, 'function holidayNotesVisible(state)')
    && str_contains($canvasJs, "input.type === 'radio'")
    && !str_contains($canvasJs, 'row.hidden = monthBasedLayout(state)')
    && str_contains($html, 'Show legend')
    && str_contains($html, 'Show Hijri month')
    && str_contains($html, 'Javanese calendar')
    && str_contains($canvasJs, 'function javaneseDate(year, month, day)')
    && str_contains($canvasJs, "jav.day + ' ' + jav.pasaran")
    && str_contains($canvasJs, 'pageOptionKeys'));
check('sidebar compact collapsible, not full height',
    str_contains($html, 'data-pkcal-side-toggle="options"')
    && str_contains($html, 'data-pkcal-side-toggle="templates"')
    && str_contains($html, 'data-pkcal-side-toggle="templates" aria-expanded="true"')
    && str_contains($html, 'data-pkcal-side-body="templates">')
    && !str_contains($html, 'data-pkcal-side-body="templates" hidden')
    && strpos($canvasJs, "urlState.template = preset.id;")
        < strpos($canvasJs, "    render();\n    window.addEventListener")
    && str_contains($css, '.pkcal-action-panel { position: static; max-height: none;')
    && str_contains($canvasJs, 'function bindSidebar()'));
check('download pills centered icon left, gear settings collapsible closed',
    str_contains($css, '.pkcal-action { min-height: 42px;')
    && substr_count($html, 'pkcal-download__pill') === 2
    && substr_count($html, 'data-pkcal-download-main') === 1
    && str_contains($css, 'justify-content: center; gap: 10px;')
    && str_contains($css, '.pkcal-download__pill { flex: 1 1 0;')
    && str_contains($css, 'border-radius: 999px;')
    && str_contains($html, 'data-pkcal-download-trigger')
    && str_contains($html, 'data-pkcal-landing-export="pdf"')
    && str_contains($html, 'data-pkcal-landing-export="png"')
    && substr_count($html, 'data-pkcal-landing-export=') === 2
    && substr_count($html, 'data-pkcal-download-format=') === 4
    && substr_count($html, 'role="menuitemradio"') === 4
    && substr_count($html, 'aria-checked="true"') === 2
    && substr_count($html, 'pkcal-download__check') === 4
    && str_contains($canvasJs, 'function selectDownloadScope(')
    && str_contains($canvasJs, 'pkcal-download-scope')
    && str_contains($css, '.pkcal-download__item.is-selected .pkcal-download__check')
    && str_contains($html, 'Download PDF')
    && str_contains($html, 'Download PNG')
    && str_contains($html, 'PDF - All pages')
    && str_contains($html, 'PDF - Current page')
    && str_contains($html, 'PNG - All pages')
    && str_contains($html, 'PNG - Current page')
    && substr_count($html, 'data-pkcal-export-scope="all"') === 3
    && substr_count($html, 'data-pkcal-export-scope="current"') === 3
    && str_contains($canvasJs, "scope === 'all'")
    && str_contains($canvasJs, "scope === 'current'")
    && str_contains($html, 'data-pkcal-settings-gear aria-expanded="false"')
    && str_contains($html, 'data-pkcal-settings-panel hidden')
    && !str_contains($html, 'pkcal-text-popover')
    && substr_count($html, 'data-pkcal-setting="subtitle"') === 1
    && substr_count($html, 'data-pkcal-setting="footerText"') === 1
    && str_contains($css, '.pkcal-download__pill svg { flex: none; }')
    && str_contains($html, 'pkcal-download__chev')
    && str_contains($html, '<path d="m6 9 6 6 6-6"/>')
    && str_contains($css, '.pkcal-download__chev svg { display: block; }')
    && !str_contains($css, '.pkcal-download__chev { width: 8px;')
    && str_contains($css, '.pkcal-settings-panel[hidden] { display: none; }')
    && str_contains($canvasJs, 'dropdownNextIndex(index, event.key, items.length)')
    && str_contains($canvasJs, "event.key === 'Escape'"));
check('usability audit: one-line download, stacked selectors, touch targets',
    str_contains($css, 'flex-wrap: nowrap; align-items: center;')
    && str_contains($css, '.pkcal-side-section .pkcal-landing-options {'
        . "\n    grid-template-columns: minmax(0, 1fr);")
    && str_contains($css, '.pkcal-download__item { display: flex;'
        . ' align-items: center; gap: 10px;'
        . "\n    min-height: 42px;")
    && str_contains($css, 'min-height: 40px; padding: 9px 10px;')
    && str_contains($css, '.pkcal-template-filter__btn { border: none;'
        . ' border-radius: 6px;'
        . "\n    min-height: 36px;")
    && str_contains($css, '.pkcal-year-control__btn { width: 40px;'
        . ' height: 40px;')
    && str_contains($css, 'aspect-ratio: 4 / 3; object-fit: contain;')
    && str_contains($css, '.pkcal-download__trigger:focus-visible {'
        . "\n    outline: 2px solid #f4b942;")
    && str_contains($canvasJs, 'const pad = viewportW < 760 ? 16 : 48;')
    && str_contains($canvasJs,
        "event.key === 'Escape' && !menu.hidden) setMenu(false);"));
check('standalone css theme independent, download row never wraps',
    !str_contains($html, 'pkcal-action pkcal-download__pill')
    && !str_contains($html, 'pkcal-action--primary pkcal-download__trigger')
    && str_contains($css, '.padangkita-calendar-page *::after'
        . ' { box-sizing: border-box; }')
    && str_contains($css, '.padangkita-calendar-page button {'
        . "\n    appearance: none;")
    && str_contains($css,
        '.pkcal-action-panel .pkcal-download {'
        . "\n    display: flex; flex-direction: row; flex-wrap: nowrap;")
    && str_contains($css,
        '.pkcal-action-panel .pkcal-download__pill {'
        . "\n    flex: 1 1 0; width: auto; min-width: 0;")
    && str_contains($css,
        '.pkcal-action-panel .pkcal-download__trigger {'
        . "\n    flex: 0 0 44px; width: 44px;")
    && str_contains($css, '.padangkita-calendar-page.pkcal-shell'
        . ' .pkcal-action-panel .pkcal-download__pill {')
    && str_contains(file_get_contents(PKCAL_DIR . 'inc/Frontend.php'), 'data-no-optimize="1"')
    && str_contains(file_get_contents(PKCAL_DIR . 'inc/Plugin.php'), 'litespeed_optm_css_excludes'));
check('month name overrides beside day name overrides',
    substr_count($html, 'data-pkcal-month-name=') === 12
    && substr_count($html, 'data-pkcal-day-name=') === 7
    && str_contains($html, 'data-pkcal-setting="monthName0"')
    && str_contains($html, 'data-pkcal-setting="monthName11"')
    && str_contains($canvasJs, "key.indexOf('monthName') === 0")
    && str_contains($canvasJs, 'state.monthNames[Number(key.slice(9))]'));
check('all templates popup search filter backdrop esc',
    str_contains($html, 'data-pkcal-gallery-more data-pkcal-templates-open')
    && str_contains($html, 'All templates')
    && str_contains($html, 'data-pkcal-template-search')
    && str_contains($html, 'Search templates')
    && str_contains($html, 'data-pkcal-template-empty hidden')
    && str_contains($html, 'data-pkcal-template-filter="wall"')
    && str_contains($html, 'data-pkcal-template-filter="desk"')
    && str_contains($html, 'data-pkcal-template-filter="cover"')
    && str_contains($css, 'backdrop-filter: blur(6px)')
    && str_contains($css, '.pkcal-popup { position: fixed; inset: 0; z-index: 9999; display: flex;')
    && str_contains($canvasJs, "search.addEventListener('input', applyFilter)")
    && str_contains($canvasJs, 'function rowMatches(row)')
    && str_contains($canvasJs, "event.key === 'Escape'"));
$jointDistinct = true;
foreach (Renderer::templates() as $template) {
    $colors = $template['settings']['colors'];
    if (strcasecmp($colors['joint'], $colors['holiday']) === 0) {
        $jointDistinct = false;
    }
}
check('joint leave marker distinct from national holiday',
    $jointDistinct && count(Renderer::templates()) === 70
    && Renderer::defaults('Kalender')['colors']['joint']
        !== Renderer::defaults('Kalender')['colors']['holiday']);
check('search focus has no yellow outline',
    str_contains($css, '.pkcal-tool input[type="search"]:focus-visible')
    && str_contains($css, '.pkcal-tool .pkcal-tpl__search input:focus-visible')
    && str_contains($css, 'outline: none; box-shadow: none; }')
    && !str_contains($css,
        '.pkcal-font-search input[type="search"]:focus { outline: none;'
        . "\n    border-color: #f4b942;"));
$navyTitles = [];
foreach (Renderer::templates() as $template) {
    if (in_array($template['id'],
        ['corporate-navy', 'contact-navy', 'desk-company',
            'wall-corporate-building', 'wall-master-print'], true)) {
        $navyTitles[$template['id']] =
            $template['settings']['colors']['title'];
    }
}
check('navy corporate and contact titles visible on navy',
    count($navyTitles) === 5
    && array_unique(array_values($navyTitles)) === ['#ffffff']
    && str_contains($canvasJs, 'function readableOn('));
check('close icon only and icon button tooltips',
    str_contains($html, 'pkcal-close-btn')
    && str_contains($html, 'title="Close">&times;</button>')
    && str_contains($canvasJs, 'function syncIconTooltips(')
    && str_contains($canvasJs, "btn.title = btn.getAttribute('aria-label')")
    && str_contains($canvasJs, 'new MutationObserver('));
check('page strip bottom hide show toggle remembered',
    str_contains($html, 'data-pkcal-pages-toggle')
    && str_contains($html, 'aria-expanded="true"')
    && str_contains($css, '.pkcal-app.is-editor-open.is-pages-hidden .pkcal-pages')
    && str_contains($canvasJs, "localStorage.setItem('pkcal-pages'"));
check('custom font upload collapsed in font picker',
    str_contains($html, 'data-pkcal-font-upload-toggle aria-expanded="false"')
    && str_contains($html, 'data-pkcal-font-upload-body hidden')
    && str_contains($canvasJs, 'function setFontUploadOpen(')
    && str_contains($canvasJs, 'setFontUploadOpen(false);')
    && str_contains($css, '.pkcal-font-upload__toggle.is-open svg'));
check('zoom cluster clear above page strip',
    str_contains($css, '.pkcal-app.is-editor-open .pkcal-pages { height: 184px;')
    && str_contains($css, '.pkcal-app.is-editor-open .pkcal-zoombar { bottom: 212px; }')
    && str_contains($css, '.pkcal-app.is-editor-open .pkcal-pages-toggle { bottom: 184px; }'));
check('sidebar stacking above zoom and page strip',
    str_contains($css, '.pkcal-app.is-editor-open .pkcal-pages {')
    && str_contains($css, 'z-index: 30; }')
    && str_contains($css, '.pkcal-app.is-editor-open .pkcal-zoombar {')
    && str_contains($css, 'z-index: 32; }')
    && str_contains($css, '.pkcal-drawer { z-index: 40; }')
    && str_contains($css, '.pkcal-rail { z-index: 41; }')
    && str_contains($css, '.pkcal-panel { z-index: 42; }')
    && str_contains($css, '.pkcal-export { z-index: 46; }')
    && str_contains($css, '.pkcal-dropdown__menu { position: fixed; z-index: 10001;'));
check('floating sidebar never moves canvas',
    str_contains($canvasJs, 'Drawer, settings and export panels float above the')
    && !str_contains($canvasJs, 'drawer.offsetWidth')
    && !str_contains($canvasJs, 'panel.offsetWidth')
    && !str_contains($canvasJs, 'exportPanel.offsetWidth')
    && str_contains($canvasJs, 'Floating panel: canvas position and zoom stay put.')
    && str_contains($canvasJs, 'Floating drawer: canvas position and zoom stay put.'));
check('touch drag pans zoomed stage to far months',
    str_contains($canvasJs, 'function touchDragAction(alreadySelected, coversViewport, onHandle)')
    && str_contains($canvasJs, "event.pointerType === 'touch' && !event.shiftKey")
    && str_contains($canvasJs, 'bounds.w * view.scale >= stage.clientWidth * 0.95')
    && str_contains($canvasJs, 'startPan(event, alreadySelected ? null')
    && str_contains($canvasJs, ': () => selectElement(el.id));'));
check('inline edit hides canvas copy by id, no ghost duplicate',
    str_contains($canvasJs, 'let inlineEditingId = null;')
    && str_contains($canvasJs, 'function isInlineEditing(el)')
    && str_contains($canvasJs, 'el.id === inlineEditingId')
    && str_contains($canvasJs, 'if (isInlineEditing(el)) return;')
    && str_contains($canvasJs, 'inlineEditingId = el.id;')
    && str_contains($canvasJs, 'inlineEditingId = null;')
    && str_contains($canvasJs, 'inlineSession && inlineEditingId === el.id'));
check('zoom bar only while zooming or hover',
    str_contains($canvasJs, 'function showZoomBar()')
    && str_contains($canvasJs, "app.classList.add('is-zoombar-visible')")
    && str_contains($canvasJs, 'Math.abs(view.scale - lastZoomScale) > 0.0001')
    && str_contains($css, '.pkcal-app.is-editor-open:not(.is-preview) .pkcal-zoombar {')
    && str_contains($css, 'opacity: 0; pointer-events: none;')
    && str_contains($css, '.is-zoombar-visible .pkcal-zoombar'));
check('new design popup templates blank confirm',
    str_contains($html, 'data-pkcal-new-design')
    && str_contains($html, 'data-pkcal-template-blank')
    && str_contains($html, 'data-pkcal-new-confirm')
    && str_contains($canvasJs, 'function startNewDesign(preset)')
    && str_contains($canvasJs, "openMode('new')")
    && str_contains($canvasJs, 'editorChangedSinceOpen() && !confirmed')
    && str_contains($css, '.pkcal-popup.is-new-design .pkcal-popup__card--templates'));
check('export sidebar full height sticky download',
    str_contains($css, 'width: min(360px, calc(100vw - 84px));')
    && str_contains($css, 'width: min(340px, calc(100vw - 66px));')
    && str_contains($html, 'pkcal-panel__foot')
    && str_contains($html, 'data-pkcal-export-download'));
check('dropdown portals outside panels, no panel backdrop blur',
    str_contains($canvasJs, 'root.appendChild(menu);')
    && str_contains($canvasJs, 'root.appendChild(pop);')
    && str_contains($css, 'backdrop-filter: none; -webkit-backdrop-filter: none; }'));
check('lock toast compact both ways',
    str_contains($canvasJs, 'config.labels.view_only : config.labels.editing_on')
    && str_contains($css, 'width: max-content; max-width: calc(100vw - 32px);'));
check('center hover actions and full page gallery pagination',
    str_contains($html, 'data-pkcal-fullscreen-center')
    && str_contains($html, 'data-pkcal-fullpage')
    && str_contains($html, 'aria-label="Full Screen"')
    && str_contains($html, 'aria-label="Full Page"')
    && !str_contains($html, '<span>Full Screen</span>')
    && !str_contains($html, '<span>Full Page</span>')
    && str_contains($css, '.pkcal-preview-actions__btn { display: inline-flex;')
    && str_contains($css, 'width: 48px; height: 48px; padding: 0;')
    && str_contains($html, 'data-pkcal-preview-thumbs')
    && str_contains($css, '.pkcal-app:hover .pkcal-preview-actions')
    && str_contains($css, '.pkcal-app:focus-within .pkcal-preview-actions')
    && str_contains($css, '.pkcal-app.is-preview-actions-visible .pkcal-preview-actions')
    && str_contains($css, '.pkcal-shell { width: 100%; max-width: none;')
    && str_contains($css, '.pkcal-preview-thumb.is-active')
    && str_contains($canvasJs, "event.key === 'ArrowLeft'")
    && str_contains($canvasJs, "event.key === 'ArrowRight'"));
check('templates popup inside tool root',
    strpos($html, 'data-pkcal-templates hidden')
        < strrpos($html, '</div>'));
check('fullscreen preview zoom pan wheel pinch percent',
    str_contains($html, 'data-pkcal-zoom-in')
    && str_contains($html, 'data-pkcal-zoom-out')
    && str_contains($html, 'data-pkcal-zoom-fit')
    && str_contains($css, '.pkcal-app.is-preview .pkcal-zoombar { display: flex !important;')
    && str_contains($css, 'touch-action: none;')
    && str_contains($canvasJs, 'function previewIsOpen()')
    && str_contains($canvasJs, 'Math.exp(-event.deltaY * 0.0015)')
    && str_contains($canvasJs, "viewport.addEventListener('dblclick'"));
check('title editable in gear settings panel',
    str_contains($html, 'data-pkcal-settings-panel hidden')
    && substr_count($html, 'data-pkcal-setting="headerTitle"') === 1
    && substr_count($html, 'data-pkcal-setting="subtitle"') === 1
    && substr_count($html, 'data-pkcal-setting="footerText"') === 1);
check('download export loading disables trigger and items',
    str_contains($canvasJs, '[data-pkcal-download-trigger]')
    && str_contains($canvasJs, 'landingBtns.forEach')
    && str_contains($canvasJs, 'run(btn,'));
check('repeat downloads use in-document anchor and bounded waits',
    str_contains($canvasJs, 'function saveBlob(blob, name)')
    && str_contains($canvasJs, 'wrapper.appendChild(a);')
    && str_contains($canvasJs, "saveBlob(doc.output('blob'), fileName('pdf'));")
    && !str_contains($canvasJs, 'doc.save(')
    && str_contains($canvasJs, 'setTimeout(finish, 120);')
    && str_contains($canvasJs, "'encode timeout'"));
check('button contrast and year control narrow width',
    str_contains($css, '.pkcal-action-panel .pkcal-btn { background: #fff; color: #052962;')
    && str_contains($css, '.pkcal-action-panel .pkcal-open-editor { background: #052962; color: #fff;')
    && str_contains($css, '.pkcal-year-control { flex-wrap: nowrap;')
    && str_contains($css, '@media (max-width: 380px)'));
check('landing sidebar hidden in editor and fullscreen preview',
    str_contains($css, '.pkcal-landing:has(.pkcal-app.is-editor-open) .pkcal-action-panel')
    && str_contains($css, '.pkcal-landing:has(.pkcal-app.is-preview) .pkcal-action-panel'));
$legend = Renderer::legendLabels();
check('legend localized by language and country, joint Indonesia only',
    $legend['id']['id'] === 'Hari libur nasional'
    && $legend['id']['joint'] === 'Cuti bersama'
    && $legend['en']['us'] === 'Federal holiday'
    && $legend['en']['gb'] === 'Bank holiday'
    && str_contains($canvasJs, 'function legendEntries')
    && str_contains($canvasJs, "country === 'id'")
    && !str_contains($canvasJs, 'config.labels.today'));

check('section grouping enter exit ungroup shortcuts',
    str_contains($canvasJs, "sectionId: headSection")
    && str_contains($canvasJs, "sectionId: 'calendar'")
    && str_contains($canvasJs, "sectionId: 'holidays'")
    && str_contains($canvasJs, "sectionId: 'footer'")
    && str_contains($canvasJs, 'function enterGroup(el)')
    && str_contains($canvasJs, 'function exitGroup(reselect)')
    && str_contains($canvasJs, "event.key.toLowerCase() === 'g'")
    && str_contains($html, 'Edit section')
    && str_contains($html, 'Exit section'));
check('element toolbar in topbar, hidden rows really hidden',
    strpos($html, 'pkcal-topbar') < strpos($html, 'data-pkcal-toolbar')
    && strpos($html, 'data-pkcal-toolbar') < strpos($html, 'data-pkcal-rail=')
    && str_contains($css, '.pkcal-topbar .pkcal-toolbar { position: static;')
    && str_contains($css, '.pkcal-tool [hidden] { display: none !important; }')
    && str_contains($css, 'top: var(--pkcal-topbar-h, 52px);')
    && !str_contains($canvasJs, 'toolbar.style.left'));
check('checkerboard indicator only, never a pattern option',
    !str_contains($html, 'Checkerboard')
    && str_contains($canvasJs, "const BG_PATTERNS = ['plain', 'dots', 'grid'];")
    && str_contains($canvasJs, 'checkerIndicator: transparent'));

check('template apply sticky footer, url state, background reset',
    str_contains($css, '.pkcal-popup__card--templates .pkcal-tpl__bar {')
    && str_contains($css, 'position: sticky; bottom: -22px;')
    && strpos($html, 'data-pkcal-template-preview')
        < strpos($html, 'pkcal-tpl__bar')
    && str_contains($canvasJs, "window.addEventListener('popstate', onUrlNavigate)")
    && str_contains($canvasJs, "window.addEventListener('hashchange', onUrlNavigate)")
    && str_contains($canvasJs, 'delete images.background;')
    && str_contains($canvasJs, 'state.bgImage = false;')
    && str_contains($canvasJs, 'const bgImage = state.bgImage && images.background'));

check('year chevrons transparent, landing dropdown light, radius capped',
    str_contains($css, '.padangkita-calendar-page .pkcal-action-panel .pkcal-year-control__btn {')
    && str_contains($css, 'background: transparent; border: none; color: #052962;')
    && str_contains($css, '.padangkita-calendar-page .pkcal-dropdown__menu--light { background: #ffffff;')
    && str_contains($canvasJs, "pkcal-dropdown__menu--light")
    && str_contains($css, '.padangkita-calendar-page .pkcal-download__menu {')
    && !preg_match('/border-radius:[^;]*\b(?:[7-9]|[1-9][0-9])px/', str_replace('999px', '6px', $css)));

check('year is its own editable element, not header paint',
    str_contains($canvasJs, "id: 'year', type: 'year'")
    && str_contains($canvasJs, "['title', 'subtitle', 'footer', 'year', 'text']")
    && str_contains($canvasJs, 'yearEl.customText')
    && !preg_match('/(?:fillText|strokeText)\(year/', $canvasJs)
    && str_contains($html, 'Year'));


$mainFile = file_get_contents(PKCAL_DIR . 'padangkita-calendar-page.php');
$header = Updater::parseHeader($mainFile);
check('github update header and version agree',
    ($header['UpdateURI'] ?? '') === Updater::REPO_URL
    && preg_match('/^\\d+\\.\\d+\\.\\d+$/', $header['Version'] ?? '') === 1
    && str_contains($mainFile, "define('PKCAL_VERSION', '" . $header['Version'] . "')")
    && isset($GLOBALS['hooks']['pre_set_site_transient_update_plugins'])
    && isset($GLOBALS['hooks']['site_transient_update_plugins'])
    && isset($GLOBALS['hooks']['update_plugins_github.com'])
    && isset($GLOBALS['hooks']['plugins_api'])
    && isset($GLOBALS['hooks']['upgrader_source_selection'])
    && isset($GLOBALS['hooks']['upgrader_process_complete'])
    && count($cssFiles) === 1
    && basename($cssFiles[0]) === 'calendar-v' . $header['Version'] . '.css');
$release = [
    'tag_name' => 'v9.9.9',
    'html_url' => Updater::REPO_URL . '/releases/tag/v9.9.9',
    'body' => 'Notes <b>here</b>',
    'published_at' => '2026-12-23T00:00:00Z',
    'assets' => [
        ['browser_download_url' => 'https://evil.test/padangkita-calendar-page-9.9.9.zip'],
        ['browser_download_url' => Updater::REPO_URL
            . '/releases/download/v9.9.9/padangkita-calendar-page-9.9.9.zip'],
    ],
];
$remote = Updater::fromRelease($release, ['Version' => '9.9.9',
    'RequiresWP' => '6.5', 'RequiresPHP' => '8.3']);
$update = $remote === null ? null : Updater::updateObject($remote, '0.9.5');
check('github release update object, foreign package refused',
    $update !== null && $update->new_version === '9.9.9'
    && $update->slug === 'padangkita-calendar-page'
    && str_contains($update->package, '/releases/download/v9.9.9/')
    && !Updater::isAllowedPackage('https://github.com/Other/repo/releases/x.zip')
    && !Updater::isAllowedPackage('http://github.com/ArrayIterator/padangkita-calendar-page/x.zip'));
$GLOBALS['site_transients'][Updater::CACHE] = $remote;
$transient = new stdClass();
$transient->checked = [Updater::pluginFile() => PKCAL_VERSION];
$transient->response = [];
$transient = Updater::checkForUpdates($transient);
$info = Updater::pluginInfo(false, 'plugin_information',
    (object) ['slug' => 'padangkita-calendar-page']);
check('update transient response and plugin info',
    isset($transient->response[Updater::pluginFile()])
    && $info->version === '9.9.9'
    && $info->download_link === $update->package
    && str_contains($info->sections['changelog'], '&lt;b&gt;')
    && Updater::pluginInfo(false, 'plugin_information',
        (object) ['slug' => 'other']) === false);
$GLOBALS['site_transients'][Updater::CACHE] = [
    'version' => PKCAL_VERSION, 'package' => Updater::MAIN_PACKAGE,
    'url' => Updater::REPO_URL, 'notes' => '', 'published' => '',
    'header' => $header,
];
$current = new stdClass();
$current->checked = [Updater::pluginFile() => PKCAL_VERSION];
$current->response = [];
$current = Updater::checkForUpdates($current);
check('current version lands in no_update for auto-update toggle',
    !isset($current->response[Updater::pluginFile()])
    && isset($current->no_update[Updater::pluginFile()])
    && $current->no_update[Updater::pluginFile()]->package === '');
$GLOBALS['site_transients'][Updater::CACHE] = [];
$offline = new stdClass();
$offline->checked = [Updater::pluginFile() => PKCAL_VERSION];
$offline->response = [];
$offline = Updater::checkForUpdates($offline);
check('unreachable GitHub keeps no_update auto-update flag',
    !isset($offline->response[Updater::pluginFile()])
    && isset($offline->no_update[Updater::pluginFile()])
    && $offline->no_update[Updater::pluginFile()]->new_version === PKCAL_VERSION
    && $offline->no_update[Updater::pluginFile()]->package === '');
$stale = new stdClass();
$stale->checked = [Updater::pluginFile() => '0.0.1'];
$staleOffer = new stdClass();
$staleOffer->new_version = PKCAL_VERSION;
$staleOffer->package = Updater::MAIN_PACKAGE;
$stale->response = [Updater::pluginFile() => $staleOffer];
$stale = Updater::pruneStaleUpdate($stale);
$newer = new stdClass();
$newer->checked = [Updater::pluginFile() => PKCAL_VERSION];
$newerOffer = new stdClass();
$newerOffer->new_version = '9.9.9';
$newer->response = [Updater::pluginFile() => $newerOffer];
$newer = Updater::pruneStaleUpdate($newer);
$GLOBALS['site_transients'][Updater::CACHE] = [
    'version' => PKCAL_VERSION, 'package' => Updater::MAIN_PACKAGE,
    'url' => Updater::REPO_URL, 'notes' => '', 'published' => '',
    'header' => $header,
];
$sameAnswer = Updater::updatePlugins($staleOffer,
    ['Version' => PKCAL_VERSION], Updater::pluginFile());
$GLOBALS['site_transients']['update_plugins'] = $stale;
Updater::afterUpgrade(null, ['type' => 'plugin', 'action' => 'update',
    'plugins' => [Updater::pluginFile()]]);
check('stale same-version update pruned on transient read',
    !isset($stale->response[Updater::pluginFile()])
    && isset($stale->no_update[Updater::pluginFile()])
    && $stale->no_update[Updater::pluginFile()]->new_version === PKCAL_VERSION
    && $stale->no_update[Updater::pluginFile()]->package === ''
    && $stale->checked[Updater::pluginFile()] === PKCAL_VERSION
    && isset($newer->response[Updater::pluginFile()])
    && $sameAnswer === false
    && !isset($GLOBALS['site_transients'][Updater::CACHE])
    && !isset($GLOBALS['site_transients']['update_plugins']));
check('editor fit clears page strip, status chip above it',
    str_contains($canvasJs, "pagesHidden ? 64 : 212")
    && str_contains($css, '.pkcal-app.is-editor-open .pkcal-stage__status {')
    && str_contains($css, 'bottom: 262px;')
    && str_contains($css, '.pkcal-side-section .pkcal-dropdown__trigger { min-height: 44px; }')
    && str_contains($css, '@media (max-width: 520px)'));

check('editor touch pinch drag tap long-press context',
    str_contains($css, '.pkcal-app.is-editor-open .pkcal-viewport,')
    && str_contains($css, '@media (pointer: coarse)')
    && str_contains($canvasJs, 'let editorPinch = null;')
    && str_contains($canvasJs, 'distance / editorPinch.distance')
    && str_contains($canvasJs, "startPan(event, () => clearSelection())")
    && str_contains($canvasJs, 'longPressTimer = setTimeout')
    && str_contains($canvasJs, "upEvent.type === 'pointercancel'")
    && str_contains($canvasJs, 'touchPointers.delete(event.pointerId);')
    && str_contains($canvasJs, 'if (!event.isTrusted) return;')
    && str_contains($canvasJs, 'window.addEventListener(name, (event) => {')
    && str_contains($canvasJs, 'statusTimer = setTimeout'));

check('view-only lock in left rail, editing surfaces guarded',
    str_contains($html, 'data-pkcal-lock-edit')
    && str_contains($html, 'aria-pressed="false"')
    && !str_contains($html, 'data-pkcal-lock-note')
    && !str_contains($css, '.pkcal-lock-note')
    && str_contains($canvasJs, 'if (editorIsOpen() && editLocked()) return;')
    && !str_contains($canvasJs, "'[data-pkcal-gallery-template],'")
    && str_contains($html, 'Lock editing')
    && ($defaults['editLocked'] ?? null) === false
    && str_contains($css, '.pkcal-rail__btn--lock { margin-top: auto;')
    && str_contains($css, '.pkcal-app.is-edit-locked .pkcal-toolbar')
    && str_contains($canvasJs, 'function syncEditLock()')
    && str_contains($canvasJs, 'function setEditLocked(locked)')
    && str_contains($canvasJs, "localStorage.getItem('pkcal-edit-locked')")
    && str_contains($canvasJs, 'delete copy.editLocked;')
    && str_contains($canvasJs, 'loaded.editLocked = !!state.editLocked;')
    && str_contains($canvasJs, 'if (!editorIsOpen() || editLocked()) return;')
    && str_contains($canvasJs, 'startPan(event);')
    && str_contains($canvasJs, "event.key !== 'pkcal-edit-locked'"));
check('pdf is lossless canvas raster plus selectable text layer',
    str_contains($canvasJs, 'captureText: captureText || null')
    && str_contains($canvasJs, 'ctx.fillText = (text, x, y, maxWidth) => {')
    && str_contains($canvasJs, 'function addPdfTextLayer(doc, ops, originX, originY, mmPerPx)')
    && str_contains($canvasJs, "renderingMode: 'invisible'")
    && str_contains($canvasJs, "lossless ? 'image/png' : 'image/jpeg'")
    && str_contains($canvasJs, "lossless ? 'PNG' : 'JPEG'")
    && str_contains($canvasJs, 'function pdfSafeText(text)'));

check('export default quality fast, progress, bounded font wait',
    str_contains($canvasJs, "orientation: 'auto', quality: 95 }")
    && str_contains($html, 'step="5" value="95"')
    && str_contains($canvasJs, 'const setProgress = (done, total)')
    && str_contains($canvasJs, 'setProgress(position + 1, indexes.length)')
    && str_contains($canvasJs, 'Promise.race([ensureDesignFonts()')
    && str_contains($canvasJs, 'Promise.race([load,'));
check('editor url query changes even when hash stays same',
    str_contains($canvasJs, "query.set('editor', '1')")
    && str_contains($canvasJs, 'if (url === window.location.pathname')
    && str_contains($canvasJs,
        'window.location.search + window.location.hash')
    && !str_contains($canvasJs, 'lastAppliedHash'));

check('shared hash carries landing choices only when non-default',
    str_contains($canvasJs, 'function shareStateFromLanding()')
    && str_contains($canvasJs, 'function shareBaseline(templateId)')
    && str_contains($canvasJs, 'function applyShareState(next, resetAbsent, deferRender)')
    && str_contains($canvasJs, 'applyShareState(initialUrl, true, true);')
    && str_contains($canvasJs, 'syncLandingShare(false);')
    && str_contains($canvasJs, 'scheduleLandingShareSync()')
    && str_contains($canvasJs, "params.set('country', urlState.country === 'auto'")
    && str_contains($canvasJs, 'if (applyingUrl || editorIsOpen()) return;'));

check('landing and editor separate memory variables',
    str_contains($canvasJs, 'let landingMemory = null;')
    && str_contains($canvasJs, 'let editorMemory = null;')
    && str_contains($canvasJs, 'function captureMemory()')
    && str_contains($canvasJs, 'function applyMemory(memory)')
    && str_contains($canvasJs, 'function seedEditorMemory()')
    && str_contains($canvasJs, 'landingMemory = captureMemory();')
    && str_contains($canvasJs, 'editorMemory = captureMemory();')
    && str_contains($canvasJs, 'applyMemory(landingMemory);')
    && str_contains($canvasJs,
        'if (!restored || restoring || !editorIsOpen()) return;')
    && str_contains($canvasJs,
        'if (!editorIsOpen()) return Promise.resolve();'));

check('year value click opens year picker popup',
    str_contains($html, 'data-pkcal-year-picker-open')
    && str_contains($html, 'data-pkcal-year-picker')
    && str_contains($html, 'data-pkcal-year-grid')
    && str_contains($canvasJs, 'function openYearPicker()')
    && str_contains($canvasJs, "(config.years || []).forEach((year)")
    && str_contains($canvasJs, 'setYear(year);')
    && str_contains($css, '.pkcal-year-picker__grid'));

check('holiday names translate per language, plugin setting modes',
    Admin::defaults()['holidayNameMode'] === 'translate'
    && Admin::sanitize(['holidayNameMode' => 'official'])['holidayNameMode'] === 'official'
    && Admin::sanitize(['holidayNameMode' => 'nope'])['holidayNameMode'] === 'translate'
    && HolidayNames::translate('Kelahiran Yesus Kristus', 'en') === 'Christmas Day'
    && HolidayNames::translate('Christmas Day', 'id') === 'Kelahiran Yesus Kristus'
    && HolidayNames::translate('Idul Fitri 1448 Hijriah', 'en') === 'Eid al-Fitr 1448'
    && HolidayNames::translate('Tahun Baru Imlek 2578 Kongzili', 'es')
        === "A\u{00f1}o Nuevo Chino 2578"
    && str_contains($canvasJs, 'config.holidayNameMode')
    && str_contains($canvasJs, 'data.holidayNames'));

$holidayRows = HolidayOverrides::rows('id', 2027, 'en');
$christmasRow = null;
foreach ($holidayRows as $row) {
    if ($row['date'] === '2027-12-25') {
        $christmasRow = $row;
    }
}
check('holiday management fetches official rows with translations',
    $christmasRow !== null
    && $christmasRow['name'] === 'Kelahiran Yesus Kristus'
    && $christmasRow['translation'] === 'Christmas Day'
    && isset($GLOBALS['hooks']['wp_ajax_pkcal_holidays_fetch'])
    && isset($GLOBALS['hooks']['wp_ajax_pkcal_holidays_save'])
    && isset($GLOBALS['hooks']['wp_ajax_pkcal_holidays_reset']));
foreach ($holidayRows as &$row) {
    if ($row['date'] === '2027-12-25') {
        $row['translation'] = 'Christmas Custom';
    }
    if ($row['date'] === '2027-01-01') {
        $row['deleted'] = true;
    }
}
unset($row);
$holidayRows[] = [
    'date' => '2027-06-15', 'name' => 'Company Day', 'type' => 'national',
    'translation' => 'Company Day EN', 'custom' => true, 'deleted' => false,
    'originalDate' => '2027-06-15',
];
check('holiday management saves translation, removal, and custom holiday',
    HolidayOverrides::save('id', 2027, 'en', $holidayRows) === ''
    && HolidayNames::translate('Kelahiran Yesus Kristus', 'en', 'id')
        === 'Christmas Custom'
    && HolidayNames::translate('Kelahiran Yesus Kristus', 'en', 'us')
        === 'Christmas Day'
    && !isset(Holidays::all('id')['2027-01-01'])
    && (Holidays::all('id')['2027-06-15']['name'] ?? '') === 'Company Day'
    && (Ajax::payload('id', 2027)['holidayNames']['Kelahiran Yesus Kristus']['en'] ?? '')
        === 'Christmas Custom');
check('holiday management rejects duplicate dates',
    HolidayOverrides::save('id', 2027, 'en', [
        ['date' => '2027-06-15', 'name' => 'One', 'type' => 'national',
            'translation' => '', 'custom' => true, 'deleted' => false],
        ['date' => '2027-06-15', 'name' => 'Two', 'type' => 'national',
            'translation' => '', 'custom' => true, 'deleted' => false],
    ]) === 'duplicate_date');
HolidayOverrides::reset('id', 2027, 'en');
check('holiday management reset restores official pack',
    HolidayNames::translate('Kelahiran Yesus Kristus', 'en', 'id')
        === 'Christmas Day'
    && isset(Holidays::all('id')['2027-01-01'])
    && !isset(Holidays::all('id')['2027-06-15']));

check('editor close asks only after a design change',
    str_contains($html, 'data-pkcal-leave hidden')
    && str_contains($html, 'Leave editor?')
    && str_contains($html, 'data-pkcal-leave-stay')
    && str_contains($html, 'data-pkcal-leave-confirm')
    && str_contains($canvasJs, 'function requestCloseEditor()')
    && str_contains($canvasJs, 'editorChangedSinceOpen()')
    && str_contains($canvasJs, 'captureEditorBaseline(session)')
    && str_contains($canvasJs, "addEventListener('click', requestCloseEditor)")
    && str_contains($css, '.pkcal-popup--editor .pkcal-popup__card')
    && str_contains($css, 'background: #26272e; color: #eceef4;'));

check('undo redo disabled while history stacks empty',
    str_contains($html, 'data-pkcal-undo disabled')
    && str_contains($html, 'data-pkcal-redo disabled')
    && str_contains($canvasJs, 'function syncUndoRedoButtons()')
    && str_contains($canvasJs,
        'undoBtn.disabled = locked || !undoStack.length;')
    && str_contains($canvasJs,
        'redoBtn.disabled = locked || !redoStack.length;')
    && substr_count($canvasJs, 'syncUndoRedoButtons();') >= 5
    && str_contains($css,
        '.pkcal-app .pkcal-icon-btn:disabled { opacity: 0.38;'));

$landingAd = '<ins class="adsbygoogle" data-ad-slot="landing-test"></ins>'
    . '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>';
$popupAd = '<ins class="adsbygoogle" data-ad-slot="popup-test"></ins>'
    . '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>';
$GLOBALS['option'] = ['countries' => ['id'], 'languages' => ['id'],
    'landingAdCode' => '  ' . $landingAd . '  ',
    'popupAdCode' => $popupAd];
$adHtml = Renderer::render('Kalender');
check('ad code settings landing slot and lazy popup slot',
    Admin::defaults()['landingAdCode'] === ''
    && Admin::defaults()['popupAdCode'] === ''
    && Admin::sanitize($GLOBALS['option'])['landingAdCode'] === $landingAd
    && !str_contains($html, 'data-pkcal-ad-slot')
    && str_contains($adHtml, 'data-pkcal-ad-slot="landing"')
    && str_contains($adHtml, $landingAd)
    && str_contains($adHtml, 'data-pkcal-ad-slot="popup"')
    && str_contains($adHtml,
        '<template data-pkcal-ad-template>' . $popupAd . '</template>')
    && str_contains($canvasJs, 'async function activatePopupAd()')
    && str_contains($canvasJs, 'activatePopupAd();')
    && str_contains($css, '.pkcal-ad-slot--landing')
    && str_contains($css,
        '.pkcal-tool:has(.pkcal-app.is-editor-open) .pkcal-ad-slot--popup'));
$_GET['editor'] = '1';
$editorAdHtml = Renderer::render('Kalender');
unset($_GET['editor']);
check('ad code omitted from direct editor document',
    !str_contains($editorAdHtml, 'landing-test')
    && !str_contains($editorAdHtml, 'popup-test')
    && !str_contains($editorAdHtml, 'data-pkcal-ad-slot'));
check('direct editor paints editor shell, landing hidden',
    str_contains($editorAdHtml, 'pkcal-app is-canvas-loading is-editor-open')
    && str_contains($editorAdHtml, 'pkcal-tool__head" hidden')
    && str_contains($editorAdHtml, 'pkcal-action-panel" hidden')
    && !str_contains($html, 'pkcal-app is-canvas-loading is-editor-open')
    && str_contains($canvasJs, 'let editorBooted = false;')
    && str_contains($canvasJs, 'editorNow && wantEditor && !editorBooted'));
$GLOBALS['can_unfiltered_html'] = false;
$guardedSave = Admin::sanitizeSetting([
    'countries' => ['id'], 'languages' => ['id'],
    'landingAdCode' => '<script>replacement</script>',
    'popupAdCode' => '<script>replacement</script>',
]);
$GLOBALS['can_unfiltered_html'] = true;
check('ad code save requires unfiltered html capability',
    $guardedSave['landingAdCode'] === $landingAd
    && $guardedSave['popupAdCode'] === $popupAd
    && Admin::sanitizeSetting($GLOBALS['option'])['landingAdCode']
        === $landingAd);
$GLOBALS['option'] = [];

echo $failures === 0 ? "ALL CHECKS PASSED\n" : $failures . " CHECKS FAILED\n";
exit($failures === 0 ? 0 : 1);
