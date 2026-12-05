/**
 * Environment configuration of the end-to-end tests (`npm run e2e`): the app talks to the
 * backend that Playwright starts locally instead of the one deployed on Render.
 */
export const environment = {
  /**
   * Base URL of the local backend started by `playwright.config.ts`.
   */
  apiBaseUrl: 'http://localhost:8080/api/v1',

  /**
   * Laundry whose orders the dashboard lists (single-laundry demo).
   */
  laundryId: 1,

  /**
   * Path of the orders collection of the order management bounded context.
   */
  ordersEndpointPath: '/orders',

  /**
   * Fee, in soles, charged when an order is delivered at the customer's home.
   */
  deliveryFee: 5,

  /**
   * ISO code of the currency used by every amount of the platform.
   */
  currencyCode: 'PEN',

  /**
   * Symbol shown before every amount.
   */
  currencySymbol: 'S/ '
};
