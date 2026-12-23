<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

/*
 * Admin holiday edits stored as overrides. Bundled official packs stay
 * untouched, so resetting a country and year restores the government
 * wording and dates exactly as shipped.
 */
final class HolidayOverrides
{
    public const OPTION = 'pkcal_holiday_overrides';

    /**
     * @return array{entries:array<string, array<string, array{name:string, type:string, deleted:bool}>>,
     *     translations:array<string, array<string, array<string, string>>>}
     */
    public static function all(): array
    {
        return self::sanitize(get_option(self::OPTION, []));
    }

    /**
     * @param mixed $value
     * @return array{entries:array<string, array<string, array{name:string, type:string, deleted:bool}>>,
     *     translations:array<string, array<string, array<string, string>>>}
     */
    public static function sanitize($value): array
    {
        $clean = ['entries' => [], 'translations' => []];
        if (!is_array($value)) {
            return $clean;
        }
        $countries = array_keys(Holidays::countries());
        $languages = array_keys(Admin::LANGUAGES);
        foreach ((array) ($value['entries'] ?? []) as $country => $dates) {
            $country = strtolower(trim((string) $country));
            if (!in_array($country, $countries, true) || !is_array($dates)) {
                continue;
            }
            foreach ($dates as $date => $entry) {
                $date = trim((string) $date);
                if (!self::validDate($date) || !is_array($entry)) {
                    continue;
                }
                $name = self::text($entry['name'] ?? '');
                if ($name === '') {
                    continue;
                }
                $clean['entries'][$country][$date] = [
                    'name' => $name,
                    'type' => self::type($entry['type'] ?? ''),
                    'deleted' => !empty($entry['deleted']),
                ];
            }
            if (isset($clean['entries'][$country])) {
                ksort($clean['entries'][$country]);
            }
        }
        foreach ((array) ($value['translations'] ?? []) as $country => $names) {
            $country = strtolower(trim((string) $country));
            if (!in_array($country, $countries, true) || !is_array($names)) {
                continue;
            }
            foreach ($names as $name => $row) {
                $name = self::text($name);
                if ($name === '' || !is_array($row)) {
                    continue;
                }
                foreach ($row as $language => $text) {
                    $language = strtolower(trim((string) $language));
                    $text = self::text($text);
                    if (in_array($language, $languages, true) && $text !== '') {
                        $clean['translations'][$country][$name][$language] = $text;
                    }
                }
            }
        }
        return $clean;
    }

    /** @return array<string, array{name:string, type:string, deleted:bool}> */
    public static function entries(string $country): array
    {
        return self::all()['entries'][strtolower($country)] ?? [];
    }

    public static function translation(
        string $country,
        string $name,
        string $language
    ): ?string {
        return self::all()['translations'][strtolower($country)][$name][$language]
            ?? null;
    }

    /**
     * Editable rows for one country, year, and display language.
     *
     * @return array<int, array{date:string, name:string, type:string,
     *     translation:string, builtInTranslation:string, custom:bool,
     *     deleted:bool, overridden:bool, originalDate:string,
     *     originalName:string, originalType:string}>
     */
    public static function rows(string $country, int $year, string $language): array
    {
        $country = strtolower($country);
        $base = self::baseRows($country, $year);
        $entries = array_filter(
            self::entries($country),
            static fn (string $date): bool => (int) substr($date, 0, 4) === $year,
            ARRAY_FILTER_USE_KEY
        );
        $rows = [];
        foreach ($base as $date => $holiday) {
            $entry = $entries[$date] ?? null;
            unset($entries[$date]);
            $name = $entry['name'] ?? $holiday['name'];
            $rows[] = self::row(
                $country,
                $language,
                $date,
                $name,
                $entry['type'] ?? $holiday['type'],
                false,
                !empty($entry['deleted']),
                $entry !== null,
                $date,
                $holiday['name'],
                $holiday['type']
            );
        }
        foreach ($entries as $date => $entry) {
            if (!empty($entry['deleted']) && !isset($base[$date])) {
                continue;
            }
            $rows[] = self::row(
                $country,
                $language,
                $date,
                $entry['name'],
                $entry['type'],
                true,
                !empty($entry['deleted']),
                true,
                $date,
                $entry['name'],
                $entry['type']
            );
        }
        usort($rows, static fn (array $a, array $b): int =>
            [$a['date'], $a['name']] <=> [$b['date'], $b['name']]);
        return $rows;
    }

    /**
     * @param mixed $rows Submitted editable rows.
     * @return string Error code, or an empty string when saved.
     */
    public static function save(
        string $country,
        int $year,
        string $language,
        $rows
    ): string {
        $country = strtolower(trim($country));
        $language = strtolower(trim($language));
        if (!Holidays::hasCountry($country)
            || !isset(Admin::LANGUAGES[$language])
            || $year < 1900 || $year > 2200
            || !is_array($rows) || count($rows) > 366) {
            return 'invalid_request';
        }
        $base = self::baseRows($country, $year);
        $entries = [];
        $translations = [];
        $seenDates = [];
        foreach ($rows as $row) {
            if (!is_array($row)) {
                return 'invalid_row';
            }
            $date = trim((string) ($row['date'] ?? ''));
            $name = self::text($row['name'] ?? '');
            $type = self::type($row['type'] ?? '');
            $deleted = !empty($row['deleted']);
            $custom = !empty($row['custom']);
            $originalDate = trim((string) ($row['originalDate'] ?? $date));
            if (!self::validDate($date)
                || (int) substr($date, 0, 4) !== $year
                || $name === '') {
                return 'invalid_row';
            }
            if (isset($seenDates[$date]) && !$deleted) {
                return 'duplicate_date';
            }
            $seenDates[$date] = true;
            if ($deleted && $custom && !isset($base[$date])) {
                continue;
            }
            $baseRow = $base[$date] ?? null;
            $movedFrom = !$custom && $originalDate !== $date
                && isset($base[$originalDate]);
            if ($movedFrom) {
                $entries[$originalDate] = $base[$originalDate] + ['deleted' => true];
            }
            if ($deleted || $baseRow === null || $movedFrom
                || $baseRow['name'] !== $name || $baseRow['type'] !== $type) {
                $entries[$date] = [
                    'name' => $name,
                    'type' => $type,
                    'deleted' => $deleted,
                ];
            }
            if (!$deleted) {
                $translation = self::text($row['translation'] ?? '');
                if ($translation !== ''
                    && $translation !== HolidayNames::builtIn($name, $language)) {
                    $translations[$name] = $translation;
                }
            }
        }

        $stored = self::all();
        foreach (array_keys($stored['entries'][$country] ?? []) as $date) {
            if ((int) substr($date, 0, 4) === $year) {
                unset($stored['entries'][$country][$date]);
            }
        }
        foreach ($entries as $date => $entry) {
            $stored['entries'][$country][$date] = $entry;
        }
        foreach (array_keys($stored['translations'][$country] ?? []) as $name) {
            unset($stored['translations'][$country][$name][$language]);
            if (($stored['translations'][$country][$name] ?? []) === []) {
                unset($stored['translations'][$country][$name]);
            }
        }
        foreach ($translations as $name => $translation) {
            $stored['translations'][$country][$name][$language] = $translation;
        }
        update_option(self::OPTION, self::prune($stored), false);
        return '';
    }

    public static function reset(string $country, int $year, string $language): void
    {
        $country = strtolower(trim($country));
        $stored = self::all();
        foreach (array_keys($stored['entries'][$country] ?? []) as $date) {
            if ((int) substr($date, 0, 4) === $year) {
                unset($stored['entries'][$country][$date]);
            }
        }
        foreach (array_keys($stored['translations'][$country] ?? []) as $name) {
            unset($stored['translations'][$country][$name][$language]);
            if (($stored['translations'][$country][$name] ?? []) === []) {
                unset($stored['translations'][$country][$name]);
            }
        }
        update_option(self::OPTION, self::prune($stored), false);
    }

    /** @return array<string, array{name:string, type:string}> */
    private static function baseRows(string $country, int $year): array
    {
        $pack = Holidays::years($country)[$year] ?? null;
        if ($pack === null) {
            return [];
        }
        $rows = [];
        foreach ($pack['national'] as $date => $name) {
            $rows[$date] = ['name' => (string) $name, 'type' => 'national'];
        }
        foreach ($pack['joint_leave'] as $date => $name) {
            $rows[$date] = ['name' => (string) $name, 'type' => 'joint_leave'];
        }
        ksort($rows);
        return $rows;
    }

    /**
     * @return array{date:string, name:string, type:string, translation:string,
     *     builtInTranslation:string, custom:bool, deleted:bool,
     *     overridden:bool, originalDate:string, originalName:string,
     *     originalType:string}
     */
    private static function row(
        string $country,
        string $language,
        string $date,
        string $name,
        string $type,
        bool $custom,
        bool $deleted,
        bool $overridden,
        string $originalDate,
        string $originalName,
        string $originalType
    ): array {
        $builtIn = HolidayNames::builtIn($name, $language);
        $override = self::translation($country, $name, $language);
        return [
            'date' => $date,
            'name' => $name,
            'type' => $type,
            'translation' => $override ?? $builtIn,
            'builtInTranslation' => $builtIn,
            'custom' => $custom,
            'deleted' => $deleted,
            'overridden' => $overridden || $override !== null,
            'originalDate' => $originalDate,
            'originalName' => $originalName,
            'originalType' => $originalType,
        ];
    }

    /**
     * @param array{entries:array<string, mixed>, translations:array<string, mixed>} $stored
     * @return array{entries:array<string, mixed>, translations:array<string, mixed>}
     */
    private static function prune(array $stored): array
    {
        foreach (['entries', 'translations'] as $key) {
            foreach ($stored[$key] as $country => $value) {
                if ($value === []) {
                    unset($stored[$key][$country]);
                }
            }
        }
        return $stored;
    }

    /** @param mixed $value */
    private static function text($value): string
    {
        $text = sanitize_text_field(is_scalar($value) ? (string) $value : '');
        return function_exists('mb_substr')
            ? mb_substr($text, 0, 200) : substr($text, 0, 200);
    }

    /** @param mixed $value */
    private static function type($value): string
    {
        return $value === 'joint_leave' ? 'joint_leave' : 'national';
    }

    private static function validDate(string $date): bool
    {
        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        return $parsed !== false && $parsed->format('Y-m-d') === $date;
    }
}
