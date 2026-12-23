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

    public static function isEditorRequest(): bool
    {
        return self::isCalendarPage()
            && isset($_GET['editor']) // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only view switch.
            && sanitize_text_field(wp_unslash($_GET['editor'])) === '1'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only view switch.
    }

    /** @param array<string, bool|string> $robots */
    public static function robots(array $robots): array
    {
        if (self::isEditorRequest()) {
            $robots['noindex'] = true;
            $robots['nofollow'] = true;
        }
        return $robots;
    }

    /*
     * SEO plugins print their own robots meta and ignore wp_robots,
     * so the editor switch must speak their filters too.
     *
     * @param array<string, string> $robots
     * @return array<string, string>
     */
    public static function seoRobots(array $robots): array
    {
        if (self::isEditorRequest()) {
            $robots = array_diff($robots, ['index', 'follow']);
            $robots['index'] = 'noindex';
            $robots['follow'] = 'nofollow';
        }
        return $robots;
    }

    public static function yoastRobots(string $robots): string
    {
        return self::isEditorRequest() ? 'noindex, nofollow' : $robots;
    }

    /*
     * The editor is a fullscreen tool: the WordPress admin bar
     * does not exist there, even for logged-in users. The landing
     * page keeps it like any other page.
     */
    public static function showAdminBar(bool $show): bool
    {
        return self::isEditorRequest() ? false : $show;
    }

    /*
     * The editor page is a tool, not a page view: ad network
     * scripts printed into wp_head/wp_footer by other plugins
     * (Site Kit AdSense and friends) are removed so auto ads can
     * never cover the canvas. The landing page keeps its ads.
     */
    public static function stripAds(string $html): string
    {
        $hosts = 'googlesyndication|doubleclick|googleads|adsbygoogle'
            . '|amazon-adsystem|adnxs|criteo|taboola|outbrain';
        $html = (string) preg_replace(
            '#<!--[^>]*\bAdSense\b[^>]*-->.*?<!--[^>]*\bAdSense\b[^>]*-->#is',
            '',
            $html
        );
        $html = (string) preg_replace(
            '#<script\b[^>]*\bsrc=["\'][^"\']*(?:' . $hosts . ')[^"\']*["\'][^>]*>\s*</script>#i',
            '',
            $html
        );
        $html = (string) preg_replace(
            '#<link\b[^>]*\bhref=["\'][^"\']*(?:' . $hosts . ')[^"\']*["\'][^>]*>#i',
            '',
            $html
        );
        return (string) preg_replace(
            '#<ins\b[^>]*\bclass=["\'][^"\']*\badsbygoogle\b[^"\']*["\'][^>]*>.*?</ins>#is',
            '',
            $html
        );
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
     * The landing page keeps the theme header and footer, so theme
     * assets stay enqueued; the plugin only adds its own. The opened
     * editor covers the page as a fullscreen overlay.
     */
    public static function enqueue(): void
    {
        if (!self::isCalendarPage()) {
            return;
        }
        wp_enqueue_style(self::STYLE, PKCAL_URL . 'assets/css/calendar.css', [], PKCAL_VERSION);
        wp_enqueue_script(self::SCRIPT, PKCAL_URL . 'assets/js/calendar-canvas.js', [], PKCAL_VERSION, true);
    }

    /**
     * The theme prints body_class() in its header; the calendar page
     * adds its own class for the landing and editor styles.
     *
     * @param string[] $classes
     * @return string[]
     */
    public static function bodyClass(array $classes): array
    {
        if (self::isCalendarPage()) {
            $classes[] = 'pkcal-body';
            if (self::isEditorRequest()) {
                $classes[] = 'pkcal-editor-page';
            }
        }
        return $classes;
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

    public static function today(): DateTimeImmutable
    {
        return current_datetime();
    }
}
