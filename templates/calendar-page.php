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
    <?php echo Renderer::render(get_the_title()); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Renderer escapes every value. ?>
    <?php
    // Page editor content renders as indexable SEO copy below the
    // client-side builder; the builder itself stays above it.
    while (have_posts()) {
        the_post();
        $pkcal_content = trim((string) get_the_content());
        if ($pkcal_content !== '') {
            echo '<section class="pkcal-content" aria-label="'
                . esc_attr__('About this calendar', 'padangkita-calendar-page') . '">';
            the_content();
            echo '</section>';
        }
    }
    ?>
    <footer class="pkcal-footer">
        <a href="<?php echo esc_url(home_url('/')); ?>"><?php echo esc_html(get_bloginfo('name')); ?></a>
    </footer>
</main>
<?php wp_footer(); ?>
</body>
</html>
