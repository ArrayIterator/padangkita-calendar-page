<?php

declare(strict_types=1);

use Padangkita\CalendarPage\Frontend;
use Padangkita\CalendarPage\Renderer;

if (!defined('ABSPATH')) {
    return;
}

/*
 * Landing page for the client-side calendar tool. The theme header
 * and footer wrap the landing page like any other page; only the
 * opened editor is a fullscreen overlay without them. Customization
 * happens in the builder panel on this page, in the visitor's browser.
 */
$pkcal_editor_page = Frontend::isEditorRequest();
if ($pkcal_editor_page) {
    ?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo('charset'); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php
    Frontend::isolateBuilderAssets();
    ob_start();
    wp_head();
    echo Frontend::stripAds((string) ob_get_clean()); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_head output, ad scripts removed.
    ?>
</head>
<body <?php body_class(); ?>>
<?php
} else {
    get_header();
}
?>
<div class="pkcal-shell padangkita-calendar-page<?php echo $pkcal_editor_page ? ' padangkita-calendar-page--editor' : ''; ?>">
    <?php
    // Page editor content is indexable SEO copy in the landing grid,
    // below the builder row at full shell width, never squeezed
    // into the options panel column.
    $pkcal_article = '';
    while (!$pkcal_editor_page && have_posts()) {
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
</div>
<?php
if ($pkcal_editor_page) {
    Frontend::isolateBuilderAssets();
    ob_start();
    wp_footer();
    echo Frontend::stripAds((string) ob_get_clean()); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_footer output, ad scripts removed.
    echo '</body></html>';
} else {
    get_footer();
}
