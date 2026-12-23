<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

/*
 * Admin settings: which countries, calendar languages, and years the
 * front-page tool offers, the default options a new design starts
 * with, and optional ad or custom code for the landing page and
 * templates popup. Everything else is customized by the visitor on
 * the landing page itself and never stored.
 */
final class Admin
{
    public const OPTION = 'pkcal_supported';
    public const PAGE = 'pkcal-settings';
    private const AD_CODE_MAX = 100000;

    /** @var array<string, string> */
    /* Native language names, left-to-right languages only. */
    public const LANGUAGES = [
        'en' => 'English',
        'id' => 'Bahasa Indonesia',
        'es' => 'Español',
        'fr' => 'Français',
        'de' => 'Deutsch',
        'pt' => 'Português',
        'nl' => 'Nederlands',
        'ja' => '日本語',
        'ko' => '한국어',
        'zh' => '中文',
        'hi' => 'हिन्दी',
        'ms' => 'Bahasa Melayu',
    ];

    /** @var string[] */
    public const YEAR_MODES = ['only_year', 'this_year', 'ahead', 'custom'];

    /** @var string[] */
    public const DEFAULT_YEAR_MODES = ['auto', 'current', 'next'];

    /** @var string[] */
    public const HOLIDAY_NAME_MODES = ['translate', 'official', 'english'];

    public static function register(): void
    {
        add_action('admin_init', [self::class, 'registerSetting']);
        add_action('admin_menu', [self::class, 'menu']);
        add_action('admin_enqueue_scripts', [self::class, 'enqueueAssets']);
        add_action('wp_ajax_pkcal_holidays_fetch', [self::class, 'ajaxFetch']);
        add_action('wp_ajax_pkcal_holidays_save', [self::class, 'ajaxSave']);
        add_action('wp_ajax_pkcal_holidays_reset', [self::class, 'ajaxReset']);
    }

    public static function registerSetting(): void
    {
        register_setting('pkcal', self::OPTION, [
            'type' => 'array',
            'sanitize_callback' => [self::class, 'sanitizeSetting'],
            'default' => self::defaults(),
        ]);
    }

    public static function enqueueAssets(string $hook): void
    {
        if ($hook !== 'settings_page_' . self::PAGE) {
            return;
        }
        wp_enqueue_style(
            'pkcal-admin-holidays',
            PKCAL_URL . 'assets/css/admin-holidays.css',
            [],
            PKCAL_VERSION
        );
        wp_enqueue_script(
            'pkcal-admin-holidays',
            PKCAL_URL . 'assets/js/admin-holidays.js',
            [],
            PKCAL_VERSION,
            true
        );
    }

    public static function menu(): void
    {
        add_options_page(
            __('Calendar Builder', 'padangkita-calendar-page'),
            __('Calendar Builder', 'padangkita-calendar-page'),
            'manage_options',
            self::PAGE,
            [self::class, 'renderPage']
        );
    }

    /**
     * @return array{countries:string[], languages:string[], yearMode:string,
     *     onlyYear:int, yearsAhead:int, yearFrom:int, yearTo:int, defaultYearMode:string,
     *     defaultCountry:string, defaultLanguage:string, defaultTemplate:string,
     *     defaultTitle:string, defaultSubtitle:string, defaultFooter:string,
     *     holidayNameMode:string, landingAdCode:string, popupAdCode:string}
     */
    public static function defaults(): array
    {
        $thisYear = (int) current_datetime()->format('Y');
        return [
            'countries' => array_keys(Holidays::countries()),
            'languages' => array_keys(self::LANGUAGES),
            'yearMode' => 'ahead',
            'onlyYear' => $thisYear + 1,
            'yearsAhead' => 1,
            'yearFrom' => $thisYear,
            'yearTo' => $thisYear + 1,
            'defaultYearMode' => 'auto',
            'defaultCountry' => 'auto',
            'defaultLanguage' => 'en',
            'defaultTemplate' => 'year-grid',
            'defaultTitle' => '',
            'defaultSubtitle' => '',
            'defaultFooter' => '',
            'holidayNameMode' => 'translate',
            'landingAdCode' => '',
            'popupAdCode' => '',
        ];
    }

    /**
     * @param mixed $value
     * @return array{countries:string[], languages:string[], yearMode:string,
     *     onlyYear:int, yearsAhead:int, yearFrom:int, yearTo:int, defaultYearMode:string,
     *     defaultCountry:string, defaultLanguage:string, defaultTemplate:string,
     *     defaultTitle:string, defaultSubtitle:string, defaultFooter:string,
     *     holidayNameMode:string, landingAdCode:string, popupAdCode:string}
     */
    public static function sanitize($value): array
    {
        $defaults = self::defaults();
        if (!is_array($value)) {
            return $defaults;
        }
        $countries = self::whitelist($value['countries'] ?? [], $defaults['countries']);
        $languages = self::whitelist($value['languages'] ?? [], $defaults['languages']);
        $mode = strtolower(trim((string) ($value['yearMode'] ?? '')));
        $defaultYearMode = strtolower(trim(
            (string) ($value['defaultYearMode'] ?? '')));
        $holidayNameMode = strtolower(trim(
            (string) ($value['holidayNameMode'] ?? '')));
        $from = self::clampInt($value['yearFrom'] ?? $defaults['yearFrom'], 1900, 2200);
        $to = self::clampInt($value['yearTo'] ?? $defaults['yearTo'], 1900, 2200);
        if ($from > $to) {
            [$from, $to] = [$to, $from];
        }
        $countryChoices = $countries !== [] ? $countries : $defaults['countries'];
        $languageChoices = $languages !== [] ? $languages : $defaults['languages'];
        $defaultCountry = strtolower(trim(
            (string) ($value['defaultCountry'] ?? 'auto')));
        if ($defaultCountry !== 'auto' && $defaultCountry !== 'none'
            && !in_array($defaultCountry, $countryChoices, true)) {
            $defaultCountry = 'auto';
        }
        $defaultLanguage = strtolower(trim(
            (string) ($value['defaultLanguage'] ?? 'en')));
        if (!in_array($defaultLanguage, $languageChoices, true)) {
            $defaultLanguage = in_array('en', $languageChoices, true)
                ? 'en' : ($languageChoices[0] ?? 'en');
        }
        $defaultTemplate = strtolower(trim(
            (string) ($value['defaultTemplate'] ?? 'year-grid')));
        if (!preg_match('/^[a-z0-9][a-z0-9-]*$/', $defaultTemplate)) {
            $defaultTemplate = 'year-grid';
        }
        return [
            'countries' => $countries !== [] ? $countries : $defaults['countries'],
            'languages' => $languages !== [] ? $languages : $defaults['languages'],
            'yearMode' => in_array($mode, self::YEAR_MODES, true) ? $mode : $defaults['yearMode'],
            'onlyYear' => self::clampInt($value['onlyYear'] ?? $defaults['onlyYear'], 1900, 2200),
            'yearsAhead' => self::clampInt($value['yearsAhead'] ?? $defaults['yearsAhead'], 1, 10),
            'yearFrom' => $from,
            'yearTo' => min($to, $from + 50),
            'defaultYearMode' => in_array($defaultYearMode,
                self::DEFAULT_YEAR_MODES, true)
                ? $defaultYearMode : $defaults['defaultYearMode'],
            'defaultCountry' => $defaultCountry,
            'defaultLanguage' => $defaultLanguage,
            'defaultTemplate' => $defaultTemplate,
            'defaultTitle' => self::sanitizeText($value['defaultTitle'] ?? ''),
            'defaultSubtitle' => self::sanitizeSubtitle($value['defaultSubtitle'] ?? ''),
            'defaultFooter' => self::sanitizeText($value['defaultFooter'] ?? ''),
            'holidayNameMode' => in_array($holidayNameMode,
                self::HOLIDAY_NAME_MODES, true)
                ? $holidayNameMode : $defaults['holidayNameMode'],
            'landingAdCode' => self::sanitizeCode($value['landingAdCode'] ?? ''),
            'popupAdCode' => self::sanitizeCode($value['popupAdCode'] ?? ''),
        ];
    }

    /*
     * Saving is stricter than reading: stored code must survive
     * sanitize() for visitors, but only a user who may post
     * unfiltered HTML can replace it. Other admins keep the code
     * already stored when they save the remaining settings.
     *
     * @param mixed $value
     * @return array<string, mixed>
     */
    public static function sanitizeSetting($value): array
    {
        $clean = self::sanitize($value);
        if (!current_user_can('unfiltered_html')) {
            $existing = self::sanitize(
                get_option(self::OPTION, self::defaults()));
            $clean['landingAdCode'] = $existing['landingAdCode'];
            $clean['popupAdCode'] = $existing['popupAdCode'];
        }
        return $clean;
    }

    /** @param mixed $value */
    private static function sanitizeCode($value): string
    {
        $code = trim(is_scalar($value) ? (string) $value : '');
        return function_exists('mb_substr')
            ? mb_substr($code, 0, self::AD_CODE_MAX)
            : substr($code, 0, self::AD_CODE_MAX);
    }

    /** @param mixed $value */
    private static function sanitizeText($value): string
    {
        $text = sanitize_text_field(is_scalar($value) ? (string) $value : '');
        return function_exists('mb_substr') ? mb_substr($text, 0, 160) : substr($text, 0, 160);
    }

    /*
     * The default subtitle is blank: decree wording saved by an
     * older default reads back as empty, never as design text.
     *
     * @param mixed $value
     */
    private static function sanitizeSubtitle($value): string
    {
        $text = self::sanitizeText($value);
        $clean = rtrim(function_exists('mb_strtolower')
            ? mb_strtolower($text) : strtolower($text), '.');
        $legacy = [
            'public holidays and joint leave',
            'public holidays and joint leave, straight from the official decree',
            'hari libur nasional dan cuti bersama',
            'hari libur nasional dan cuti bersama, langsung dari keputusan resmi',
        ];
        return in_array($clean, $legacy, true) ? '' : $text;
    }

    /** @param mixed $value */
    private static function clampInt($value, int $min, int $max): int
    {
        return max($min, min($max, (int) $value));
    }

    /**
     * @param mixed $values
     * @param string[] $allowed
     * @return string[]
     */
    private static function whitelist($values, array $allowed): array
    {
        if (!is_array($values)) {
            return [];
        }
        $picked = array_map(
            static fn ($value): string => strtolower(trim((string) $value)),
            $values
        );
        return array_values(array_intersect($allowed, $picked));
    }

    /**
     * @return array{countries:string[], languages:string[], yearMode:string,
     *     onlyYear:int, yearsAhead:int, yearFrom:int, yearTo:int, defaultYearMode:string,
     *     defaultCountry:string, defaultLanguage:string, defaultTemplate:string,
     *     defaultTitle:string, defaultSubtitle:string, defaultFooter:string,
     *     holidayNameMode:string, landingAdCode:string, popupAdCode:string}
     */
    public static function supported(): array
    {
        return self::sanitize(get_option(self::OPTION, self::defaults()));
    }

    /**
     * Years the tool offers, from the admin year-range mode. "This
     * year" is the site timezone year, so the range rolls forward on
     * its own in this_year and ahead modes.
     *
     * @return int[]
     */
    public static function allowedYears(): array
    {
        return self::allowedYearsFor(self::supported(), (int) current_datetime()->format('Y'));
    }

    /**
     * @param array<string, mixed> $config Sanitized supported settings.
     * @return int[]
     */
    public static function allowedYearsFor(array $config, int $thisYear): array
    {
        $mode = (string) ($config['yearMode'] ?? 'ahead');
        if ($mode === 'only_year') {
            return [self::clampInt($config['onlyYear'] ?? $thisYear + 1, 1900, 2200)];
        }
        if ($mode === 'this_year') {
            return [$thisYear];
        }
        if ($mode === 'custom') {
            $from = self::clampInt($config['yearFrom'] ?? $thisYear, 1900, 2200);
            $to = self::clampInt($config['yearTo'] ?? $thisYear, 1900, 2200);
            if ($from > $to) {
                [$from, $to] = [$to, $from];
            }
            return range($from, min($to, $from + 50));
        }
        return range($thisYear, $thisYear + self::clampInt($config['yearsAhead'] ?? 1, 1, 10));
    }

    public static function isAllowedYear(int $year): bool
    {
        return in_array($year, self::allowedYears(), true);
    }

    public static function clampYear(int $year): int
    {
        $years = self::allowedYears();
        return max(min($years), min(max($years), $year));
    }

    /*
     * Year a new design starts on. Auto rolls to next year once
     * fewer than 31 days remain, which is all of December: a
     * calendar made then is for the coming year. The result is
     * clamped to the supported years, so a this-year-only or
     * ending custom range still starts inside its own range.
     */
    public static function defaultYear(?\DateTimeImmutable $today = null): int
    {
        $today = $today ?? current_datetime();
        $mode = self::supported()['defaultYearMode'];
        $year = (int) $today->format('Y');
        if ($mode === 'next') {
            $year++;
        } elseif ($mode === 'auto') {
            $yearEnd = $today->setDate($year, 12, 31);
            if ((int) $today->diff($yearEnd)->format('%a') < 31) {
                $year++;
            }
        }
        return self::clampYear($year);
    }

    /** @return array<string, string> Supported country code => name. */
    public static function supportedCountries(): array
    {
        return array_intersect_key(
            Holidays::countries(),
            array_flip(self::supported()['countries'])
        );
    }

    public static function isSupportedCountry(string $country): bool
    {
        return in_array(strtolower($country), self::supported()['countries'], true);
    }

    /*
     * The admin default language starts the calendar when supported;
     * otherwise English, then the first supported language. The
     * visitor can switch it on the front page without touching the
     * site language.
     */
    public static function initialLanguage(): string
    {
        $supported = self::supported();
        $languages = $supported['languages'];
        if (in_array($supported['defaultLanguage'], $languages, true)) {
            return $supported['defaultLanguage'];
        }
        return in_array('en', $languages, true) ? 'en' : $languages[0];
    }

    public static function renderPage(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }
        $supported = self::supported();
        $t = 'padangkita-calendar-page';
        echo '<div class="wrap"><h1>' . esc_html__('Calendar Builder', $t) . '</h1>';
        echo '<p>' . esc_html__(
            'Visitors customize the calendar on the landing page itself. Here you choose which countries, languages, and years the tool offers, the default options new designs start with, and optional ad or custom code for the landing page and templates popup.',
            $t
        ) . '</p>';
        echo '<form method="post" action="options.php">';
        settings_fields('pkcal');
        echo '<h2>' . esc_html__('Supported Country', $t) . '</h2>';
        foreach (Holidays::countries() as $code => $name) {
            echo '<label style="display:block;margin:4px 0"><input type="checkbox" name="'
                . esc_attr(self::OPTION) . '[countries][]" value="' . esc_attr($code) . '"'
                . (in_array($code, $supported['countries'], true) ? ' checked' : '')
                . '> ' . esc_html($name) . ' (' . esc_html(strtoupper($code)) . ')</label>';
        }
        echo '<h2>' . esc_html__('Supported Language', $t) . '</h2>';
        foreach (self::LANGUAGES as $code => $name) {
            echo '<label style="display:block;margin:4px 0"><input type="checkbox" name="'
                . esc_attr(self::OPTION) . '[languages][]" value="' . esc_attr($code) . '"'
                . (in_array($code, $supported['languages'], true) ? ' checked' : '')
                . '> ' . esc_html($name) . '</label>';
        }
        echo '<h2>' . esc_html__('Supported Years', $t) . '</h2>';
        $modes = [
            'only_year' => __('Only year', $t),
            'this_year' => __('This year only', $t),
            'ahead' => __('This year and years ahead', $t),
            'custom' => __('Custom range, from year to year', $t),
        ];
        foreach ($modes as $mode => $label) {
            echo '<label style="display:block;margin:4px 0"><input type="radio" name="'
                . esc_attr(self::OPTION) . '[yearMode]" value="' . esc_attr($mode) . '"'
                . ($supported['yearMode'] === $mode ? ' checked' : '')
                . '> ' . esc_html($label) . '</label>';
        }
        echo '<p><label>' . esc_html__('Only year', $t)
            . ' <input type="number" name="' . esc_attr(self::OPTION) . '[onlyYear]"'
            . ' value="' . (int) $supported['onlyYear'] . '" min="1900" max="2200"></label></p>';
        echo '<p><label>' . esc_html__('Years ahead', $t)
            . ' <input type="number" name="' . esc_attr(self::OPTION) . '[yearsAhead]"'
            . ' value="' . (int) $supported['yearsAhead'] . '" min="1" max="10"></label></p>';
        echo '<p><label>' . esc_html__('From year', $t)
            . ' <input type="number" name="' . esc_attr(self::OPTION) . '[yearFrom]"'
            . ' value="' . (int) $supported['yearFrom'] . '" min="1900" max="2200"></label>'
            . ' <label>' . esc_html__('To year', $t)
            . ' <input type="number" name="' . esc_attr(self::OPTION) . '[yearTo]"'
            . ' value="' . (int) $supported['yearTo'] . '" min="1900" max="2200"></label></p>';
        echo '<p>' . esc_html(sprintf(
            /* translators: %s: comma-separated list of years. */
            __('Visitors can currently choose: %s', $t),
            implode(', ', self::allowedYears())
        )) . '</p>';
        echo '<h2>' . esc_html__('Default Year', $t) . '</h2>';
        $defaultYearModes = [
            'auto' => __('Automatic: next year in December', $t),
            'current' => __('Current year', $t),
            'next' => __('Next year', $t),
        ];
        foreach ($defaultYearModes as $mode => $label) {
            echo '<label style="display:block;margin:4px 0"><input type="radio" name="'
                . esc_attr(self::OPTION) . '[defaultYearMode]" value="'
                . esc_attr($mode) . '"'
                . ($supported['defaultYearMode'] === $mode ? ' checked' : '')
                . '> ' . esc_html($label) . '</label>';
        }
        echo '<p class="description">' . esc_html__(
            'Year new designs start on. Automatic switches to next year when fewer than 31 days remain in the year. The year stays inside the supported years above.',
            $t
        ) . '</p>';
        echo '<h2>' . esc_html__('Default Options', $t) . '</h2>';
        echo '<p class="description">' . esc_html__(
            'Active when the landing page first loads and when a visitor creates a new design. A template in the page address overrides the default template; a saved editor design is kept. Visitors can change every option.',
            $t
        ) . '</p>';
        $defaultCountries = [
            'auto' => sprintf(
                /* translators: %s: detected or fallback country name. */
                __('Automatic (%s)', $t),
                self::supportedCountries()[Renderer::autoCountry()]
                    ?? strtoupper(Renderer::autoCountry())
            ),
            'none' => __('No holidays', $t),
        ] + self::supportedCountries();
        echo '<p><label>' . esc_html__('Default Country', $t)
            . ' <select name="' . esc_attr(self::OPTION) . '[defaultCountry]">';
        foreach ($defaultCountries as $code => $name) {
            echo '<option value="' . esc_attr($code) . '"'
                . ($supported['defaultCountry'] === $code ? ' selected' : '')
                . '>' . esc_html($name) . '</option>';
        }
        echo '</select></label></p>';
        echo '<p><label>' . esc_html__('Default Language', $t)
            . ' <select name="' . esc_attr(self::OPTION) . '[defaultLanguage]">';
        foreach (self::LANGUAGES as $code => $name) {
            if (!in_array($code, $supported['languages'], true)) {
                continue;
            }
            echo '<option value="' . esc_attr($code) . '"'
                . ($supported['defaultLanguage'] === $code ? ' selected' : '')
                . '>' . esc_html($name) . '</option>';
        }
        echo '</select></label></p>';
        echo '<p><label>' . esc_html__('Default Template', $t)
            . ' <select name="' . esc_attr(self::OPTION) . '[defaultTemplate]">';
        foreach (Renderer::templates() as $template) {
            echo '<option value="' . esc_attr($template['id']) . '"'
                . ($supported['defaultTemplate'] === $template['id']
                    ? ' selected' : '')
                . '>' . esc_html($template['name']) . '</option>';
        }
        echo '</select></label></p>';
        echo '<p><label>' . esc_html__('Default Title', $t)
            . ' <input type="text" class="regular-text" name="' . esc_attr(self::OPTION)
            . '[defaultTitle]" value="' . esc_attr($supported['defaultTitle']) . '"'
            . ' placeholder="' . esc_attr((string) get_bloginfo('name')) . '" maxlength="160"></label></p>';
        echo '<p class="description">' . esc_html__(
            'Optional override. Leave blank to use the site title.',
            $t
        ) . '</p>';
        echo '<p><label>' . esc_html__('Default Subtitle', $t)
            . ' <input type="text" class="regular-text" name="' . esc_attr(self::OPTION)
            . '[defaultSubtitle]" value="' . esc_attr($supported['defaultSubtitle']) . '"'
            . ' maxlength="160"></label></p>';
        echo '<p class="description">' . esc_html__(
            'Used for new designs and when a template is applied to a design with an empty subtitle. Visitors can edit it in the editor.',
            $t
        ) . '</p>';
        echo '<p><label>' . esc_html__('Default Footer', $t)
            . ' <input type="text" class="regular-text" name="' . esc_attr(self::OPTION)
            . '[defaultFooter]" value="' . esc_attr($supported['defaultFooter']) . '"'
            . ' maxlength="160"></label></p>';
        echo '<h2>' . esc_html__('Holiday Names', $t) . '</h2>';
        $holidayNameModes = [
            'translate' => __('Translate to the calendar language', $t),
            'official' => __('Official name', $t),
            'english' => __('English name', $t),
        ];
        foreach ($holidayNameModes as $mode => $label) {
            echo '<label style="display:block;margin:4px 0"><input type="radio" name="'
                . esc_attr(self::OPTION) . '[holidayNameMode]" value="'
                . esc_attr($mode) . '"'
                . ($supported['holidayNameMode'] === $mode ? ' checked' : '')
                . '> ' . esc_html($label) . '</label>';
        }
        echo '<p class="description">' . esc_html__(
            'How public holiday names are shown. Translation follows the calendar language the visitor picks; official keeps the government wording from the holiday pack.',
            $t
        ) . '</p>';
        echo '<h2>' . esc_html__('Ads and Custom Code', $t) . '</h2>';
        echo '<p class="description">' . esc_html__(
            'Paste trusted HTML or JavaScript, such as a Google AdSense unit. Use a separate ad unit for each slot. Code never runs in the editor.',
            $t
        ) . '</p>';
        $canEditCode = current_user_can('unfiltered_html');
        if (!$canEditCode) {
            echo '<p class="description">' . esc_html__(
                'Only users who can post unfiltered HTML can change this code.',
                $t
            ) . '</p>';
        }
        self::adCodeField(
            'landingAdCode',
            __('Landing Page Ad / Custom Code', $t),
            __('Shown on the calendar landing page below the options panel and before the article content. Leave blank to hide the slot.', $t),
            $supported['landingAdCode'],
            $canEditCode
        );
        self::adCodeField(
            'popupAdCode',
            __('Popup Ad / Custom Code', $t),
            __('Loaded the first time the All templates popup opens from the landing page. Check your ad network policy before placing ads in a popup. Leave blank to hide the slot.', $t),
            $supported['popupAdCode'],
            $canEditCode
        );
        submit_button();
        echo '</form>';
        self::renderHolidayManagement();
        echo '</div>';
    }

    private static function adCodeField(
        string $key,
        string $label,
        string $description,
        string $code,
        bool $canEdit
    ): void {
        $id = 'pkcal-' . $key;
        echo '<p><label for="' . esc_attr($id) . '">'
            . esc_html($label) . '</label><br>'
            . '<textarea id="' . esc_attr($id) . '" class="large-text code"'
            . ' rows="8" spellcheck="false" name="'
            . esc_attr(self::OPTION) . '[' . esc_attr($key) . ']"'
            . ($canEdit ? '' : ' disabled') . '>'
            . esc_textarea($code) . '</textarea></p>';
        echo '<p class="description">' . esc_html($description) . '</p>';
    }

    private static function renderHolidayManagement(): void
    {
        $t = 'padangkita-calendar-page';
        $labels = [
            'fetching' => __('Fetching holidays...', $t),
            'fetched' => __('Holidays fetched. Edit names or translations, then save.', $t),
            'saving' => __('Saving...', $t),
            'saved' => __('Holiday changes saved.', $t),
            'resetDone' => __('Official holidays restored.', $t),
            'failed' => __('Request failed.', $t),
            'discard' => __('Discard unsaved holiday changes?', $t),
            'resetConfirm' => __('Restore official holidays and remove edits for this country, year, and language?', $t),
            'national' => __('National holiday', $t),
            'jointLeave' => __('Joint leave', $t),
            'removed' => __('Removed', $t),
            'custom' => __('Custom', $t),
            'edited' => __('Edited', $t),
            'official' => __('Official', $t),
            'restore' => __('Restore', $t),
            'remove' => __('Remove', $t),
            'empty' => __('No holidays match.', $t),
            'translation' => __('Translation', $t),
            'source' => __('Official source', $t),
            'officialSource' => __('Official source', $t),
            'noPack' => __('No official pack for this year yet. Custom holidays can still be added.', $t),
        ];
        echo '<section class="pkcal-holiday-admin" data-pkcal-holiday-admin'
            . ' data-ajax-url="' . esc_attr(admin_url('admin-ajax.php')) . '"'
            . ' data-nonce="' . esc_attr(wp_create_nonce('pkcal_holidays')) . '"'
            . ' data-labels="' . esc_attr((string) wp_json_encode($labels)) . '">';
        echo '<h2>' . esc_html__('Holiday Management', $t) . '</h2>';
        echo '<p>' . esc_html__(
            'Fetch the official holiday pack for a country and year, then edit holiday names and their translation for each calendar language. Add or remove holidays when needed. Edits are stored as overrides; the official pack stays untouched and can be restored.',
            $t
        ) . '</p>';
        echo '<div class="pkcal-holiday-admin__controls">';
        echo '<label>' . esc_html__('Country', $t)
            . '<select data-holiday-country>';
        foreach (Holidays::countries() as $code => $name) {
            echo '<option value="' . esc_attr($code) . '"'
                . ($code === 'id' ? ' selected' : '') . '>'
                . esc_html($name) . ' (' . esc_html(strtoupper($code)) . ')</option>';
        }
        echo '</select></label>';
        echo '<label>' . esc_html__('Year', $t) . '<select data-holiday-year>';
        foreach (self::holidayYears('id') as $year) {
            echo '<option value="' . $year . '"'
                . ($year === self::defaultYear() ? ' selected' : '') . '>'
                . $year . '</option>';
        }
        echo '</select></label>';
        echo '<label>' . esc_html__('Translation language', $t)
            . '<select data-holiday-language>';
        foreach (self::LANGUAGES as $code => $name) {
            echo '<option value="' . esc_attr($code) . '"'
                . ($code === self::initialLanguage() ? ' selected' : '') . '>'
                . esc_html($name) . '</option>';
        }
        echo '</select></label>';
        echo '<button type="button" class="button" data-holiday-fetch>'
            . esc_html__('Fetch holidays', $t) . '</button>';
        echo '<label class="pkcal-holiday-admin__search">'
            . esc_html__('Search holidays', $t)
            . '<input type="search" data-holiday-search></label>';
        echo '</div>';
        echo '<p class="description" data-holiday-source></p>';
        echo '<div class="pkcal-holiday-admin__table-wrap">'
            . '<table class="widefat striped"><thead><tr>'
            . '<th>' . esc_html__('Date', $t) . '</th>'
            . '<th>' . esc_html__('Holiday name', $t) . '</th>'
            . '<th>' . esc_html__('Type', $t) . '</th>'
            . '<th data-holiday-translation-head>'
            . esc_html__('Translation', $t) . '</th>'
            . '<th>' . esc_html__('Status', $t) . '</th>'
            . '<th>' . esc_html__('Action', $t) . '</th>'
            . '</tr></thead><tbody data-holiday-rows></tbody></table></div>';
        echo '<div class="pkcal-holiday-admin__actions">'
            . '<button type="button" class="button" data-holiday-add>'
            . esc_html__('Add holiday', $t) . '</button>'
            . '<button type="button" class="button button-primary" data-holiday-save>'
            . esc_html__('Save holiday changes', $t) . '</button>'
            . '<button type="button" class="button" data-holiday-reset>'
            . esc_html__('Restore official holidays', $t) . '</button></div>';
        echo '<p class="pkcal-holiday-admin__status" data-holiday-status'
            . ' aria-live="polite"></p>';
        echo '</section>';
    }

    /** @return int[] */
    private static function holidayYears(string $country): array
    {
        $years = array_values(array_unique(array_merge(
            self::allowedYears(),
            array_keys(Holidays::years($country))
        )));
        sort($years);
        return $years;
    }

    public static function ajaxFetch(): void
    {
        [$country, $year, $language] = self::holidayRequest();
        wp_send_json_success(self::holidayPayload($country, $year, $language));
    }

    public static function ajaxSave(): void
    {
        [$country, $year, $language] = self::holidayRequest();
        $raw = isset($_POST['rows'])
            ? wp_unslash($_POST['rows']) : '[]';
        $rows = is_string($raw) ? json_decode($raw, true) : null;
        $error = HolidayOverrides::save($country, $year, $language, $rows);
        if ($error !== '') {
            wp_send_json_error([
                'code' => $error,
                'message' => __('Check the holiday rows: every holiday needs a valid date in the selected year and a name, and dates cannot repeat.', 'padangkita-calendar-page'),
            ], 400);
        }
        wp_send_json_success(self::holidayPayload($country, $year, $language));
    }

    public static function ajaxReset(): void
    {
        [$country, $year, $language] = self::holidayRequest();
        HolidayOverrides::reset($country, $year, $language);
        wp_send_json_success(self::holidayPayload($country, $year, $language));
    }

    /** @return array{string, int, string} */
    private static function holidayRequest(): array
    {
        if (!current_user_can('manage_options')) {
            wp_send_json_error([
                'message' => __('You are not allowed to manage holidays.', 'padangkita-calendar-page'),
            ], 403);
        }
        check_ajax_referer('pkcal_holidays');
        $country = isset($_POST['country'])
            ? strtolower(sanitize_text_field(wp_unslash($_POST['country']))) : 'id';
        $language = isset($_POST['language'])
            ? strtolower(sanitize_text_field(wp_unslash($_POST['language']))) : 'en';
        $year = isset($_POST['year']) ? (int) $_POST['year'] : self::defaultYear();
        if (!Holidays::hasCountry($country)) {
            $country = 'id';
        }
        if (!isset(self::LANGUAGES[$language])) {
            $language = 'en';
        }
        $years = self::holidayYears($country);
        if (!in_array($year, $years, true)) {
            $year = in_array(self::defaultYear(), $years, true)
                ? self::defaultYear() : $years[0];
        }
        return [$country, $year, $language];
    }

    /** @return array<string, mixed> */
    private static function holidayPayload(
        string $country,
        int $year,
        string $language
    ): array {
        $pack = Holidays::years($country)[$year] ?? null;
        return [
            'country' => $country,
            'year' => $year,
            'years' => self::holidayYears($country),
            'language' => $language,
            'languageName' => self::LANGUAGES[$language],
            'decree' => $pack !== null ? (string) $pack['decree'] : '',
            'source' => $pack !== null ? (string) $pack['source'] : '',
            'rows' => HolidayOverrides::rows($country, $year, $language),
        ];
    }
}
