<?php
declare(strict_types=1);
/*
 * Official United Kingdom bank holidays for 2026.
 * Source: https://www.gov.uk/bank-holidays
 * England and Wales only; Scotland and Northern Ireland days are excluded.
 * Observed days: GOV.UK lists a substitute weekday when a bank holiday falls
 * on a weekend (Boxing Day on Monday 28 December); the weekend date itself
 * is not listed separately.
 */
return [
    'country' => 'gb',
    'country_name' => 'United Kingdom (England and Wales)',
    'year' => 2026,
    'decree' => 'Bank holidays in England and Wales, GOV.UK',
    'source' => 'https://www.gov.uk/bank-holidays',
    'national' => [
        '2026-01-01' => 'New Year\'s Day',
        '2026-04-03' => 'Good Friday',
        '2026-04-06' => 'Easter Monday',
        '2026-05-04' => 'Early May bank holiday',
        '2026-05-25' => 'Spring bank holiday',
        '2026-08-31' => 'Summer bank holiday',
        '2026-12-25' => 'Christmas Day',
        '2026-12-28' => 'Boxing Day (substitute day)',
    ],
    'joint_leave' => [],
];
