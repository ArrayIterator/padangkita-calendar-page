<?php
declare(strict_types=1);
/*
 * Official Australia national public holidays for 2026.
 * Source: https://www.fairwork.gov.au/employment-conditions/public-holidays/2026-public-holidays
 * National holidays only; state and territory only days are excluded. The
 * King's Birthday is excluded because its date is set by each state and
 * territory (Queensland and Western Australia differ from the other states
 * and territories), so it has no single national date. Observed days: the
 * Fair Work Ombudsman lists both Boxing Day on Saturday 26 December (called
 * Proclamation Day in South Australia, and not a holiday that day in
 * Tasmania) and an additional public holiday on Monday 28 December in every
 * state and territory, so both dates are listed. The additional Anzac Day
 * holiday on Monday 27 April applies in only some jurisdictions and is
 * excluded.
 */
return [
    'country' => 'au',
    'country_name' => 'Australia (national)',
    'year' => 2026,
    'decree' => 'National public holidays, Fair Work Act 2009 section 115, Fair Work Ombudsman; state and territory only days excluded',
    'source' => 'https://www.fairwork.gov.au/employment-conditions/public-holidays/2026-public-holidays',
    'national' => [
        '2026-01-01' => 'New Year\'s Day',
        '2026-01-26' => 'Australia Day',
        '2026-04-03' => 'Good Friday',
        '2026-04-06' => 'Easter Monday',
        '2026-04-25' => 'Anzac Day',
        '2026-12-25' => 'Christmas Day',
        '2026-12-26' => 'Boxing Day',
        '2026-12-28' => 'Additional public holiday for Boxing Day',
    ],
    'joint_leave' => [],
];
