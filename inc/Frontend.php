<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

use DateTimeImmutable;

final class Frontend
{
    public const TEMPLATE = 'padangkita-calendar-page';
    public const STYLE = 'pkcal-calendar';
    public const SCRIPT = 'pkcal-calendar';

    public static function stylePath(): string
    {
        return 'assets/css/calendar-v' . PKCAL_VERSION . '.css';
    }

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
     * The builder is standalone: theme, core, and other plugin
     * assets do not exist there. Only the builder stylesheet and
     * script stay enqueued; the landing page keeps everything.
     */
    public static function isolateBuilderAssets(): void
    {
        if (!self::isEditorRequest()) {
            return;
        }
        global $wp_styles, $wp_scripts;
        $styleDone = is_object($wp_styles)
            && isset($wp_styles->done) && is_array($wp_styles->done)
            && in_array(self::STYLE, $wp_styles->done, true);
        $scriptDone = is_object($wp_scripts)
            && isset($wp_scripts->done) && is_array($wp_scripts->done)
            && in_array(self::SCRIPT, $wp_scripts->done, true);
        if (!$styleDone) {
            wp_enqueue_style(self::STYLE, PKCAL_URL . self::stylePath(), [], PKCAL_VERSION);
        }
        if (!$scriptDone) {
            wp_enqueue_script(self::SCRIPT, PKCAL_URL . 'assets/js/calendar-canvas.js', [], PKCAL_VERSION, true);
        }
        if (is_object($wp_styles) && isset($wp_styles->registered)
            && is_array($wp_styles->registered)) {
            foreach (array_keys($wp_styles->registered) as $handle) {
                if ($handle !== self::STYLE) {
                    wp_dequeue_style((string) $handle);
                    wp_deregister_style((string) $handle);
                }
            }
        }
        if (is_object($wp_scripts) && isset($wp_scripts->registered)
            && is_array($wp_scripts->registered)) {
            foreach (array_keys($wp_scripts->registered) as $handle) {
                if ($handle !== self::SCRIPT) {
                    wp_dequeue_script((string) $handle);
                    wp_deregister_script((string) $handle);
                }
            }
        }
    }

    /*
     * Enqueue isolation cannot stop a plugin echoing a tag straight
     * into wp_head/wp_footer, so the builder document also drops
     * every printed style/script tag except its own two assets.
     * Meta, canonical, and icon links are not assets and stay.
     */
    public static function stripAds(string $html): string
    {
        $html = (string) preg_replace('#<style\b[^>]*>.*?</style>#is', '', $html);
        $html = (string) preg_replace_callback(
            '#<script\b[^>]*>.*?</script>#is',
            static function (array $match): string {
                return str_contains($match[0], 'assets/js/calendar-canvas.js')
                    ? $match[0] : '';
            },
            $html
        );
        $html = (string) preg_replace_callback(
            '#<link\b[^>]*>#i',
            static function (array $match): string {
                if (str_contains($match[0], self::stylePath())
                    || str_contains($match[0], 'assets/js/calendar-canvas.js')) {
                    return $match[0];
                }
                return preg_match(
                    '/\brel=["\'][^"\']*\b(?:stylesheet|modulepreload|preload|dns-prefetch|preconnect)\b/i',
                    $match[0]
                ) ? '' : $match[0];
            },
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
     * assets stay enqueued there. The builder document enqueues
     * only its own stylesheet and script.
     */
    /*
     * Optimizers that merge stylesheets serve a stale combined file
     * after an update, which restyles the download row with old
     * rules. The builder assets stay out of every optimizer, the
     * stylesheet filename carries the plugin version, and the final
     * tag restores the version query if another filter removed it.
     */
    public static function noOptimizeTag(string $tag, string $handle): string
    {
        if ($handle !== self::STYLE) {
            return $tag;
        }
        $tag = (string) preg_replace_callback(
            '/\b(href|src)=(["\'])(.*?)\2/',
            static function (array $match): string {
                $url = $match[3];
                $version = rawurlencode(PKCAL_VERSION);
                if (preg_match('/([?&])ver=[^&\x22\x27]*/', $url)) {
                    $url = (string) preg_replace(
                        '/([?&])ver=[^&\x22\x27]*/',
                        '$1ver=' . $version,
                        $url,
                        1
                    );
                } else {
                    $url .= (str_contains($url, '?') ? '&' : '?')
                        . 'ver=' . $version;
                }
                return $match[1] . '=' . $match[2] . $url . $match[2];
            },
            $tag,
            1
        );
        return (string) preg_replace(
            '/<(link|script)\b/',
            '<$1 data-no-optimize="1" data-no-minify="1"',
            $tag,
            1
        );
    }

    /**
     * @param string[] $excludes
     * @return string[]
     */
    public static function optimizerExcludes(array $excludes): array
    {
        $excludes[] = self::stylePath();
        $excludes[] = 'assets/js/calendar-canvas.js';
        return $excludes;
    }

    public static function enqueue(): void
    {
        if (!self::isCalendarPage()) {
            return;
        }
        if (self::isEditorRequest()) {
            self::isolateBuilderAssets();
            return;
        }
        wp_enqueue_style(self::STYLE, PKCAL_URL . self::stylePath(), [], PKCAL_VERSION);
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
