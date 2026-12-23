<?php

declare(strict_types=1);

/*
 * Generates preview.html: standalone client tool demo with sample data.
 * Run: php tests/preview.php - local eyeball only, excluded from zip.
 */

define('ABSPATH', '/tmp/');
define('PKCAL_VERSION', '1.0.21');
define('PKCAL_FILE', dirname(__DIR__) . '/padangkita-calendar-page.php');
define('PKCAL_DIR', dirname(__DIR__) . '/');
define('PKCAL_URL', '');

$GLOBALS['today'] = new DateTimeImmutable('2026-12-22', new DateTimeZone('Asia/Jakarta'));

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
function get_option(string $key, $default = false)
{
    return $default;
}
function sanitize_text_field($text): string
{
    return trim(strip_tags((string) $text));
}
function wp_unslash($value)
{
    return $value;
}
function get_locale(): string
{
    return 'id_ID';
}
function admin_url(string $path = ''): string
{
    return 'https://example.test/wp-admin/' . $path;
}
function wp_json_encode($data): string
{
    return json_encode($data, JSON_UNESCAPED_SLASHES);
}
function current_datetime(): DateTimeImmutable
{
    return $GLOBALS['today'];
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
    return 'padangkita-calendar-page';
}
function get_the_title(): string
{
    return 'Kalender';
}
function get_bloginfo(string $show = ''): string
{
    return 'Padangkita';
}

require PKCAL_DIR . 'inc/Holidays.php';
require PKCAL_DIR . 'inc/HolidayNames.php';
require PKCAL_DIR . 'inc/HolidayOverrides.php';
require PKCAL_DIR . 'inc/Admin.php';
require PKCAL_DIR . 'inc/Renderer.php';
require PKCAL_DIR . 'inc/Frontend.php';

use Padangkita\CalendarPage\Renderer;

$cssFiles = glob(PKCAL_DIR . 'assets/css/calendar-v*.css');
$css = file_get_contents($cssFiles[0]);
$js = file_get_contents(PKCAL_DIR . 'assets/js/calendar-canvas.js');
$tool = Renderer::render('Kalender');
$html = "<!DOCTYPE html>\n<html lang=\"id\">\n<head>\n<meta charset=\"UTF-8\">\n"
    . "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
    . "<title>Calendar Builder preview</title>\n<style>\n" . $css . "\n</style>\n</head>\n"
    . "<body class=\"pkcal-body\">\n<main class=\"pkcal-shell padangkita-calendar-page\">\n" . $tool
    . "\n</main>\n<script>\n" . $js . "\n</script>\n</body>\n</html>\n";
file_put_contents(PKCAL_DIR . 'preview.html', $html);
echo 'preview.html ' . strlen($html) . " bytes\n";
