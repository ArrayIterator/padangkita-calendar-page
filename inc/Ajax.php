<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

/*
 * Public read-only holiday endpoint: admin-ajax.php?action=pdkt-calendar-ajax
 * with country and year parameters. Holiday packs are public data, so no
 * nonce or login is required; responses carry cache headers so browsers
 * and Cloudflare can cache them.
 */
final class Ajax
{
    public const ACTION = 'pdkt-calendar-ajax';

    public static function register(): void
    {
        add_action('wp_ajax_' . self::ACTION, [self::class, 'handle']);
        add_action('wp_ajax_nopriv_' . self::ACTION, [self::class, 'handle']);
    }

    public static function handle(): void
    {
        $country = isset($_REQUEST['country'])
            ? strtolower(sanitize_text_field(wp_unslash($_REQUEST['country']))) : '';
        $year = isset($_REQUEST['year']) ? (int) $_REQUEST['year'] : 0;

        if (!headers_sent()) {
            header('Cache-Control: public, max-age=86400');
        }

        $payload = self::payload($country, $year);
        wp_send_json($payload, isset($payload['error']) ? 400 : 200);
    }

    /**
     * @return array<string, mixed>
     */
    public static function payload(string $country, int $year): array
    {
        $country = strtolower(trim($country));
        if (!Holidays::hasCountry($country) || !Admin::isSupportedCountry($country)) {
            return [
                'error' => 'unknown_country',
                'country' => $country,
                'holidays' => [],
            ];
        }

        $requested = $year;
        if ($year <= 0) {
            $year = Admin::clampYear((int) current_datetime()->format('Y'));
        }
        if (!Admin::isAllowedYear($year)) {
            return [
                'error' => 'year_not_supported',
                'country' => $country,
                'year' => $year,
                'years' => Admin::allowedYears(),
                'holidays' => [],
            ];
        }

        // An allowed year without an official pack returns no marks
        // and no decree, so the tool shows its not-issued note instead
        // of another year's holidays.
        $pack = Holidays::years($country)[$year] ?? null;
        $holidays = [];
        if ($pack !== null) {
            foreach (Holidays::all($country) as $date => $holiday) {
                if ((int) substr($date, 0, 4) === $year) {
                    $holidays[] = [
                        'date' => $date,
                        'name' => $holiday['name'],
                        'type' => $holiday['type'],
                    ];
                }
            }
        }

        return [
            'country' => $country,
            'country_name' => (string) (Admin::supportedCountries()[$country] ?? strtoupper($country)),
            'year' => $year,
            'requested_year' => $requested,
            'decree' => $pack !== null ? (string) $pack['decree'] : '',
            'source' => $pack !== null ? (string) $pack['source'] : '',
            'holidays' => $holidays,
            'holidayNames' => HolidayNames::translationsFor(
                array_map(static fn (array $holiday): string => $holiday['name'],
                    $holidays),
                Admin::supported()['languages']
            ),
        ];
    }
}
