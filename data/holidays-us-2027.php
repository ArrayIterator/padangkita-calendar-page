<?php
declare(strict_types=1);
/*
 * Official United States federal public holidays for 2027.
 * Source: https://www.opm.gov/policy-data-oversight/pay-leave/Federal-holidays/
 * Federal holidays only. Observed days: OPM lists the observed weekday when a
 * holiday falls on a weekend (Juneteenth on Friday 18 June, Independence Day
 * on Monday 5 July, Christmas Day on Friday 24 December); the weekend dates
 * are not listed separately. New Year's Day 2028 is observed on Friday
 * 31 December 2027 and is listed by OPM in its 2028 schedule, not here.
 */
return [
    'country' => 'us',
    'country_name' => 'United States (federal)',
    'year' => 2027,
    'decree' => 'Federal holidays schedule, U.S. Office of Personnel Management (5 U.S.C. 6103)',
    'source' => 'https://www.opm.gov/policy-data-oversight/pay-leave/Federal-holidays/',
    'national' => [
        '2027-01-01' => 'New Year\'s Day',
        '2027-01-18' => 'Birthday of Martin Luther King, Jr.',
        '2027-02-15' => 'Washington\'s Birthday',
        '2027-05-31' => 'Memorial Day',
        '2027-06-18' => 'Juneteenth National Independence Day',
        '2027-07-05' => 'Independence Day',
        '2027-09-06' => 'Labor Day',
        '2027-10-11' => 'Columbus Day',
        '2027-11-11' => 'Veterans Day',
        '2027-11-25' => 'Thanksgiving Day',
        '2027-12-24' => 'Christmas Day',
    ],
    'joint_leave' => [],
];
