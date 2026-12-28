/** An invented job in the shape of the Himalayas API. */
export function himalayasJob(overrides: Record<string, unknown> = {}) {
  return {
    guid: 'https://himalayas.app/companies/example/jobs/frontend-developer',
    title: 'Frontend Developer',
    companyName: 'Example',
    description: '<p>Build our web app with <b>React</b> and TypeScript.</p>',
    locationRestrictions: ['Spain'],
    minSalary: 40_000,
    maxSalary: 50_000,
    currency: 'EUR',
    salaryPeriod: 'annual',
    applicationLink: 'https://himalayas.app/companies/example/jobs/frontend-developer?from=api',
    pubDate: 1_798_000_000,
    expiryDate: 4_000_000_000,
    ...overrides,
  };
}

export const jobsPage = (...jobs: unknown[]) => Response.json({ jobs });
