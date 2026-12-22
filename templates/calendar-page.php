<?php

declare(strict_types=1);

use Padangkita\CalendarPage\Renderer;

if (!defined('ABSPATH')) {
    return;
}

/*
 * Landing page shell for the client-side calendar tool. wp_head() and
 * wp_footer() run normally so core and other plugins (Site Kit, SEO)
 * print their assets and meta; only theme assets are dequeued (see
 * Frontend::enqueue). Customization happens in the builder panel on
 * this page, in the visitor's browser.
 */
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo('charset'); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body <?php body_class('pkcal-body'); ?>>
<main class="pkcal-shell">
    <?php
    // Page editor content is indexable SEO copy in the landing grid,
    // beside the sticky preview, so the calendar stays in view while
    // the article scrolls.
    $pkcal_article = '';
    while (have_posts()) {
        the_post();
        if (trim((string) get_the_content()) !== '') {
            ob_start();
            the_content();
            $pkcal_article = '<section class="pkcal-content" aria-label="'
                . esc_attr__('About this calendar', 'padangkita-calendar-page') . '">'
                . (string) ob_get_clean() . '</section>';
        }
    }
    echo Renderer::render(get_the_title(), $pkcal_article); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Renderer escapes every value; article is filtered page content.
    ?>
    <footer class="pkcal-footer">
        <a href="<?php echo esc_url(home_url('/')); ?>"><?php echo esc_html(get_bloginfo('name')); ?></a>
    </footer>
</main>
<?php wp_footer(); ?>
</body>
</html>
