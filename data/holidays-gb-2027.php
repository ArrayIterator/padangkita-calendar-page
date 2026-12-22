<?php
declare(strict_types=1);
/*
 * Official United Kingdom bank holidays for 2027.
 * Source: https://www.gov.uk/bank-holidays
 * England and Wales only; Scotland and Northern Ireland days are excluded.
 * Observed days: GOV.UK lists substitute weekdays when bank holidays fall on
 * a weekend (Christmas Day on Monday 27 December, Boxing Day on Tuesday
 * 28 December); the weekend dates are not listed separately.
 */
return [
    'country' => 'gb',
    'country_name' => 'United Kingdom (England and Wales)',
    'year' => 2027,
    'decree' => 'Bank holidays in England and Wales, GOV.UK',
    'source' => 'https://www.gov.uk/bank-holidays',
    'national' => [
        '2027-01-01' => 'New Year\'s Day',
        '2027-03-26' => 'Good Friday',
        '2027-03-29' => 'Easter Monday',
        '2027-05-03' => 'Early May bank holiday',
        '2027-05-31' => 'Spring bank holiday',
        '2027-08-30' => 'Summer bank holiday',
        '2027-12-27' => 'Christmas Day (substitute day)',
        '2027-12-28' => 'Boxing Day (substitute day)',
    ],
    'joint_leave' => [],
];
