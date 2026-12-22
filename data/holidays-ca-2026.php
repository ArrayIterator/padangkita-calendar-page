<?php
declare(strict_types=1);
/*
 * Official Canada federal public holidays for 2026.
 * Source: https://www.canada.ca/en/services/jobs/workplace/federal-labour-standards/vacations-holidays.html
 * Dates: https://www.canada.ca/en/public-services-procurement/services/pay-pension/public-service-pension-plan/contact/statutory-holiday-closures.html
 * Federal general holidays under the Canada Labour Code only; provincial and
 * territorial holidays are excluded, as are Easter Monday and the Civic
 * Holiday, which are not general holidays under the Code. Observed days:
 * when Boxing Day falls on a Saturday that is not a scheduled work day, the
 * holiday with pay is on the scheduled work day immediately before or after
 * it; in 2026 it is listed on Monday 28 December, the federal closure date,
 * and Saturday 26 December is not listed separately.
 */
return [
    'country' => 'ca',
    'country_name' => 'Canada (federal)',
    'year' => 2026,
    'decree' => 'General holidays under the Canada Labour Code, Government of Canada; provincial and territorial holidays excluded',
    'source' => 'https://www.canada.ca/en/services/jobs/workplace/federal-labour-standards/vacations-holidays.html',
    'national' => [
        '2026-01-01' => 'New Year\'s Day',
        '2026-04-03' => 'Good Friday',
        '2026-05-18' => 'Victoria Day',
        '2026-07-01' => 'Canada Day',
        '2026-09-07' => 'Labour Day',
        '2026-09-30' => 'National Day for Truth and Reconciliation',
        '2026-10-12' => 'Thanksgiving Day',
        '2026-11-11' => 'Remembrance Day',
        '2026-12-25' => 'Christmas Day',
        '2026-12-28' => 'Boxing Day',
    ],
    'joint_leave' => [],
];
