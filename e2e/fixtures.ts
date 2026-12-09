import { test as base, expect } from '@playwright/test';

/**
 * Elke test: geen verzoeken naar Wikimedia (tests moeten zonder internet slagen) en geen overtredingen van de
 * Content-Security-Policy. Die laatste zouden betekenen dat een deel van de app in productie stil niet werkt.
 */
export const test = base.extend<{ cspViolations: string[] }>({
  cspViolations: [
    async ({ page }, use) => {
      const violations: string[] = [];
      page.on('console', (m) => {
        if (/Content Security Policy/i.test(m.text())) violations.push(m.text());
      });
      await page.route(/wikimedia\.org|wikipedia\.org/, (route) => route.abort());
      await use(violations);
      expect(violations, 'overtredingen van de Content-Security-Policy').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
