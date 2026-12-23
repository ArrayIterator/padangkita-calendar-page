<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

/*
 * Holiday packs: one data file per country and year in data/, named
 * holidays-<country>-<year>.php. A pack ships only when its dates were
 * verified against the official government source recorded in the file.
 * Countries without a shipped pack never appear in selectors.
 */
final class Holidays
{
    /**
     * @var array<string, array<int, array{
     *     country:string, country_name:string, year:int, decree:string,
     *     source:string, national:array<string,string>,
     *     joint_leave:array<string,string>
     * }>>|null
     */
    private static ?array $packs = null;

    /**
     * @return array<string, array<int, array<string, mixed>>>
     */
    public static function packs(): array
    {
        if (self::$packs !== null) {
            return self::$packs;
        }

        self::$packs = [];
        foreach (glob(PKCAL_DIR . 'data/holidays-*.php') ?: [] as $file) {
            $data = require $file;
            if (!is_array($data) || !isset($data['country'], $data['year'])) {
                continue;
            }
            $data += ['country_name' => strtoupper((string) $data['country']),
                'decree' => '', 'source' => '', 'national' => [], 'joint_leave' => []];
            self::$packs[(string) $data['country']][(int) $data['year']] = $data;
        }
        foreach (self::$packs as &$years) {
            ksort($years);
        }
        unset($years);
        ksort(self::$packs);

        return self::$packs;
    }

    /**
     * Shipped countries as code => display name, Indonesia first.
     *
     * @return array<string, string>
     */
    public static function countries(): array
    {
        $countries = [];
        foreach (self::packs() as $code => $years) {
            $first = reset($years);
            $countries[$code] = (string) ($first['country_name'] ?? strtoupper($code));
        }
        if (isset($countries['id'])) {
            $countries = ['id' => $countries['id']] + $countries;
        }

        return $countries;
    }

    public static function hasCountry(string $country): bool
    {
        return isset(self::packs()[$country]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function years(string $country = 'id'): array
    {
        return self::packs()[$country] ?? [];
    }

    /**
     * Flat map of ISO date to entry for one country, across its packs.
     *
     * @return array<string, array{name:string, type:string}>
     */
    public static function all(string $country = 'id'): array
    {
        $map = [];
        foreach (self::years($country) as $year) {
            foreach ($year['national'] as $date => $name) {
                $map[$date] = ['name' => $name, 'type' => 'national'];
            }
            foreach ($year['joint_leave'] as $date => $name) {
                $map[$date] = ['name' => $name, 'type' => 'joint_leave'];
            }
        }
        foreach (HolidayOverrides::entries($country) as $date => $entry) {
            if (!empty($entry['deleted'])) {
                unset($map[$date]);
            } else {
                $map[$date] = ['name' => $entry['name'], 'type' => $entry['type']];
            }
        }
        ksort($map);

        return $map;
    }

    /**
     * @return array{name:string, type:string}|null
     */
    public static function on(string $isoDate, string $country = 'id'): ?array
    {
        return self::all($country)[$isoDate] ?? null;
    }

    /**
     * @return array{decree:string, source:string}|null
     */
    public static function decree(string $country, int $year): ?array
    {
        $pack = self::years($country)[$year] ?? null;
        if ($pack === null) {
            return null;
        }

        return ['decree' => (string) $pack['decree'], 'source' => (string) $pack['source']];
    }
}
