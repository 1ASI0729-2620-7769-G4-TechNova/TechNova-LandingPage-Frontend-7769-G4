import {defineConfig, devices} from '@playwright/test';
import {resolve} from 'node:path';

/** Folder of the backend repository; by default it sits next to this one. */
const backendDir = resolve(process.env['BACKEND_DIR'] ?? '../TechNova-Backend-7769-G4');
const mavenWrapper = resolve(backendDir, process.platform === 'win32' ? 'mvnw.cmd' : 'mvnw');
const reuseExistingServer = !process.env['CI'];
/** Set E2E_BASE_URL (and E2E_API_URL) to check a deployed site instead of starting local servers. */
const deployedUrl = process.env['E2E_BASE_URL'];

/**
 * End-to-end tests: starts the real backend and the Angular app, then drives the app in Chromium.
 * Run with `npm run e2e`.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  // Every spec writes to the same backend database, so they run one after another.
  workers: 1,
  reporter: [['list'], ['html', {open: 'never'}]],
  use: {
    baseURL: deployedUrl ?? 'http://localhost:4300',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [{name: 'chromium', use: {...devices['Desktop Chrome']}}],
  webServer: deployedUrl ? undefined : [
    {
      // In-memory H2 in PostgreSQL mode (as the backend's own tests do): no database server needed.
      command: `"${mavenWrapper}" -q spring-boot:run -Dspring-boot.run.useTestClasspath=true`,
      cwd: backendDir,
      url: 'http://localhost:8080/api/v1/roles',
      env: {
        SPRING_DATASOURCE_URL: 'jdbc:h2:mem:e2e;MODE=PostgreSQL;DB_CLOSE_DELAY=-1',
        SPRING_DATASOURCE_USERNAME: 'sa',
        SPRING_DATASOURCE_PASSWORD: 'e2e',
        SPRING_DATASOURCE_DRIVER_CLASS_NAME: 'org.h2.Driver',
        SPRING_JPA_HIBERNATE_DDL_AUTO: 'create-drop'
      },
      timeout: 300_000,
      reuseExistingServer
    },
    {
      command: 'npx ng serve --configuration e2e --port 4300',
      url: 'http://localhost:4300',
      timeout: 180_000,
      reuseExistingServer
    }
  ]
});
