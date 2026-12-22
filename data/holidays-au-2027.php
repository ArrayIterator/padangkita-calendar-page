<?php
declare(strict_types=1);
/*
 * Official Australia national public holidays for 2027.
 * Source: https://www.fairwork.gov.au/employment-conditions/public-holidays/2027-public-holidays
 * National holidays only; state and territory only days are excluded. The
 * King's Birthday is excluded because its date is set by each state and
 * territory (Queensland and Western Australia differ from the other states
 * and territories), so it has no single national date. Observed days: the
 * Fair Work Ombudsman lists Christmas Day and Boxing Day on Saturday
 * 25 December and Sunday 26 December (26 December is called Proclamation
 * Day in South Australia, and is not a holiday that day in Tasmania), plus
 * additional public holidays on Monday 27 December and Tuesday 28 December
 * in every state and territory, so all four dates are listed. Anzac Day
 * substitute and additional days on Monday 26 April apply in only some
 * jurisdictions and are excluded; Anzac Day itself is listed on Sunday
 * 25 April.
 */
return [
    'country' => 'au',
    'country_name' => 'Australia (national)',
    'year' => 2027,
    'decree' => 'National public holidays, Fair Work Act 2009 section 115, Fair Work Ombudsman; state and territory only days excluded',
    'source' => 'https://www.fairwork.gov.au/employment-conditions/public-holidays/2027-public-holidays',
    'national' => [
        '2027-01-01' => 'New Year\'s Day',
        '2027-01-26' => 'Australia Day',
        '2027-03-26' => 'Good Friday',
        '2027-03-29' => 'Easter Monday',
        '2027-04-25' => 'Anzac Day',
        '2027-12-25' => 'Christmas Day',
        '2027-12-26' => 'Boxing Day',
        '2027-12-27' => 'Additional public holiday for Christmas Day',
        '2027-12-28' => 'Additional public holiday for Boxing Day',
    ],
    'joint_leave' => [],
];
