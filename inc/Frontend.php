<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

use DateTimeImmutable;

final class Frontend
{
    public const TEMPLATE = 'padangkita-calendar-page';
    public const STYLE = 'pkcal-calendar';
    public const SCRIPT = 'pkcal-calendar';

    /**
     * @param array<string, string> $templates
     * @return array<string, string>
     */
    public static function pageTemplates(array $templates): array
    {
        $templates[self::TEMPLATE] = __('Calendar Landing Page', 'padangkita-calendar-page');
        return $templates;
    }

    public static function templateInclude(string $template): string
    {
        return self::isCalendarPage() ? PKCAL_DIR . 'templates/calendar-page.php' : $template;
    }

    public static function isCalendarPage(): bool
    {
        if (!is_page()) {
            return false;
        }
        $id = (int) get_queried_object_id();
        return $id > 0 && get_page_template_slug($id) === self::TEMPLATE;
    }

    /*
     * Only theme assets are dequeued on the landing template, so the
     * calendar keeps its own design. Core assets (admin bar, block
     * library, dashicons), other plugins' assets, and wp_head/wp_footer
     * output (SEO meta and the like) stay exactly as WordPress and the
     * site configured them. Runs last on wp_enqueue_scripts; a theme
     * asset is any enqueued style/script whose source URL lives inside
     * the child or parent theme directory.
     */
    public static function enqueue(): void
    {
        if (!self::isCalendarPage()) {
            return;
        }
        self::stripThemeAssets();
        wp_enqueue_style(self::STYLE, PKCAL_URL . 'assets/css/calendar.css', [], PKCAL_VERSION);
        wp_enqueue_script(self::SCRIPT, PKCAL_URL . 'assets/js/calendar-canvas.js', [], PKCAL_VERSION, true);
    }

    /*
     * A theme can enqueue straight into the footer after
     * wp_enqueue_scripts; strip theme scripts once more before they
     * print. Core and plugin footer scripts are untouched.
     */
    public static function stripThemeFooterScripts(): void
    {
        if (!self::isCalendarPage()) {
            return;
        }
        global $wp_scripts;
        self::stripThemeFrom($wp_scripts, 'wp_dequeue_script', 'wp_deregister_script');
    }

    private static function stripThemeAssets(): void
    {
        global $wp_styles, $wp_scripts;
        self::stripThemeFrom($wp_styles, 'wp_dequeue_style', 'wp_deregister_style');
        self::stripThemeFrom($wp_scripts, 'wp_dequeue_script', 'wp_deregister_script');
    }

    /**
     * @param mixed $registry WP_Styles or WP_Scripts.
     */
    private static function stripThemeFrom($registry, string $dequeue, string $deregister): void
    {
        if (!is_object($registry) || !isset($registry->registered)) {
            return;
        }
        foreach ($registry->registered as $handle => $asset) {
            if (is_object($asset) && isset($asset->src) && self::isThemeSrc((string) $asset->src)) {
                $dequeue($handle);
                $deregister($handle);
            }
        }
    }

    public static function isThemeSrc(string $src): bool
    {
        $srcPath = self::urlPath($src);
        if ($srcPath === '') {
            return false;
        }
        foreach ([get_stylesheet_directory_uri(), get_template_directory_uri()] as $dirUri) {
            $dirPath = rtrim(self::urlPath((string) $dirUri), '/');
            if ($dirPath !== '' && str_starts_with($srcPath, $dirPath . '/')) {
                return true;
            }
            // Themes also generate combined assets outside the theme
            // directory (uploads/<theme-slug>/combined-....css), so a
            // path segment equal to the theme slug counts as theme too.
            $slug = basename($dirPath);
            if ($slug !== '' && str_contains($srcPath, '/' . $slug . '/')) {
                return true;
            }
        }
        return false;
    }

    /**
     * Keep the document title clean on the landing template: page title
     * plus site name, nothing else. Guards against a theme filter
     * leaving a non-string part behind, which WordPress would print
     * as the literal word "Array".
     *
     * @param array<string, mixed> $parts
     * @return array<string, string>
     */
    public static function documentTitleParts(array $parts): array
    {
        if (!self::isCalendarPage()) {
            return $parts;
        }
        $title = trim(get_the_title());
        $clean = ['title' => $title !== '' ? $title : (string) ($parts['title'] ?? '')];
        $site = trim((string) get_bloginfo('name'));
        if ($site !== '' && $site !== $clean['title']) {
            $clean['site'] = $site;
        }
        return $clean;
    }

    private static function urlPath(string $url): string
    {
        $path = parse_url(trim($url), PHP_URL_PATH);
        return is_string($path) ? $path : '';
    }

    public static function today(): DateTimeImmutable
    {
        return current_datetime();
    }
}
