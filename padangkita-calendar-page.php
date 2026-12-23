<?php

/**
 * Plugin Name: Padangkita Calendar Builder
 * Plugin URI: https://padangkita.com
 * Description: Client-side calendar builder tool on a landing page: printed-calendar layouts, canvas render, PNG/PDF/print export, official public holidays by country. Visitors customize on the page itself; theme header and footer wrap the landing page.
 * Version: 1.0.46
 * Update URI: https://github.com/ArrayIterator/padangkita-calendar-page
 * Author: Padangkita
 * Author URI: https://padangkita.com
 * License: GPLv3
 * License URI: https://www.gnu.org/licenses/gpl-3.0.html
 * Requires at least: 6.5
 * Requires PHP: 8.3
 * Text Domain: padangkita-calendar-page
 * Domain Path: /languages
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    return;
}

define('PKCAL_VERSION', '1.0.46');
define('PKCAL_FILE', __FILE__);
define('PKCAL_DIR', plugin_dir_path(__FILE__));
define('PKCAL_URL', plugin_dir_url(__FILE__));

require_once PKCAL_DIR . 'inc/Holidays.php';
require_once PKCAL_DIR . 'inc/HolidayOverrides.php';
require_once PKCAL_DIR . 'inc/HolidayNames.php';
require_once PKCAL_DIR . 'inc/Renderer.php';
require_once PKCAL_DIR . 'inc/Admin.php';
require_once PKCAL_DIR . 'inc/Ajax.php';
require_once PKCAL_DIR . 'inc/Frontend.php';
require_once PKCAL_DIR . 'inc/Updater.php';
require_once PKCAL_DIR . 'inc/Plugin.php';

Padangkita\CalendarPage\Plugin::boot();
