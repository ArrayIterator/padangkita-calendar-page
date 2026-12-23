<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

/*
 * Admin settings: which countries, calendar languages, and years the
 * front-page tool offers, plus optional default title and subtitle for
 * new designs. Everything else is customized by the visitor on the
 * landing page itself and never stored.
 */
final class Admin
{
    public const OPTION = 'pkcal_supported';
    public const PAGE = 'pkcal-settings';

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
    public const YEAR_MODES = ['this_year', 'ahead', 'custom'];

    /** @var string[] */
    public const DEFAULT_YEAR_MODES = ['auto', 'current', 'next'];

    /** @var string[] */
    public const HOLIDAY_NAME_MODES = ['translate', 'official', 'english'];

    public static function register(): void
    {
        add_action('admin_init', [self::class, 'registerSetting']);
        add_action('admin_menu', [self::class, 'menu']);
    }

    public static function registerSetting(): void
    {
        register_setting('pkcal', self::OPTION, [
            'type' => 'array',
            'sanitize_callback' => [self::class, 'sanitize'],
            'default' => self::defaults(),
        ]);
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
     *     yearsAhead:int, yearFrom:int, yearTo:int, defaultYearMode:string,
     *     defaultTitle:string, defaultSubtitle:string, holidayNameMode:string}
     */
    public static function defaults(): array
    {
        $thisYear = (int) current_datetime()->format('Y');
        return [
            'countries' => array_keys(Holidays::countries()),
            'languages' => array_keys(self::LANGUAGES),
            'yearMode' => 'ahead',
            'yearsAhead' => 1,
            'yearFrom' => $thisYear,
            'yearTo' => $thisYear + 1,
            'defaultYearMode' => 'auto',
            'defaultTitle' => '',
            'defaultSubtitle' => '',
            'holidayNameMode' => 'translate',
        ];
    }

    /**
     * @param mixed $value
     * @return array{countries:string[], languages:string[], yearMode:string,
     *     yearsAhead:int, yearFrom:int, yearTo:int, defaultYearMode:string,
     *     defaultTitle:string, defaultSubtitle:string, holidayNameMode:string}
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
        return [
            'countries' => $countries !== [] ? $countries : $defaults['countries'],
            'languages' => $languages !== [] ? $languages : $defaults['languages'],
            'yearMode' => in_array($mode, self::YEAR_MODES, true) ? $mode : $defaults['yearMode'],
            'yearsAhead' => self::clampInt($value['yearsAhead'] ?? $defaults['yearsAhead'], 1, 10),
            'yearFrom' => $from,
            'yearTo' => min($to, $from + 50),
            'defaultYearMode' => in_array($defaultYearMode,
                self::DEFAULT_YEAR_MODES, true)
                ? $defaultYearMode : $defaults['defaultYearMode'],
            'defaultTitle' => self::sanitizeText($value['defaultTitle'] ?? ''),
            'defaultSubtitle' => self::sanitizeText($value['defaultSubtitle'] ?? ''),
            'holidayNameMode' => in_array($holidayNameMode,
                self::HOLIDAY_NAME_MODES, true)
                ? $holidayNameMode : $defaults['holidayNameMode'],
        ];
    }

    /** @param mixed $value */
    private static function sanitizeText($value): string
    {
        $text = sanitize_text_field(is_scalar($value) ? (string) $value : '');
        return function_exists('mb_substr') ? mb_substr($text, 0, 160) : substr($text, 0, 160);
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
     *     yearsAhead:int, yearFrom:int, yearTo:int, defaultYearMode:string,
     *     defaultTitle:string, defaultSubtitle:string, holidayNameMode:string}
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
     * English is the default calendar language when the admin supports
     * it; otherwise the first supported language. The visitor can
     * switch the calendar language on the front page without touching
     * the site language.
     */
    public static function initialLanguage(): string
    {
        $languages = self::supported()['languages'];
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
            'Visitors customize the calendar on the landing page itself. Here you choose which countries, languages, and years the tool offers, plus optional default title and subtitle text for new designs.',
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
        echo '<h2>' . esc_html__('Default Text', $t) . '</h2>';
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
        submit_button();
        echo '</form></div>';
    }
}
