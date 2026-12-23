<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

/*
 * Client-side calendar tool. Admin only chooses supported countries
 * and languages; the visitor customizes everything else on the
 * landing page itself, and defaults live in Renderer::defaults().
 */
final class Plugin
{
    public static function boot(): void
    {
        add_action('init', [self::class, 'loadTextDomain']);
        Ajax::register();
        Updater::register();
        Admin::register();
        add_filter('theme_page_templates', [Frontend::class, 'pageTemplates']);
        add_filter('template_include', [Frontend::class, 'templateInclude'], 99);
        add_action('wp_enqueue_scripts', [Frontend::class, 'enqueue'], PHP_INT_MAX);
        add_filter('body_class', [Frontend::class, 'bodyClass']);
        add_filter('wp_robots', [Frontend::class, 'robots']);
        add_filter('rank_math/frontend/robots', [Frontend::class, 'seoRobots']);
        add_filter('wpseo_robots', [Frontend::class, 'yoastRobots']);
        add_filter('show_admin_bar', [Frontend::class, 'showAdminBar']);
        add_filter('style_loader_tag', [Frontend::class, 'noOptimizeTag'], PHP_INT_MAX, 2);
        add_filter('script_loader_tag', [Frontend::class, 'noOptimizeTag'], PHP_INT_MAX, 2);
        add_filter('litespeed_optm_css_excludes', [Frontend::class, 'optimizerExcludes']);
        add_filter('litespeed_optm_js_excludes', [Frontend::class, 'optimizerExcludes']);
        add_filter('document_title_parts', [Frontend::class, 'documentTitleParts'], PHP_INT_MAX);
    }

    public static function loadTextDomain(): void
    {
        load_plugin_textdomain(
            'padangkita-calendar-page',
            false,
            dirname(plugin_basename(PKCAL_FILE)) . '/languages'
        );
    }
}
