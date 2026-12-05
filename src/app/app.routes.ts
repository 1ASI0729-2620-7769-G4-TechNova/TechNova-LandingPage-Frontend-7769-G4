import {Routes} from '@angular/router';
import {Home} from './shared/presentation/views/home/home';
import {adminGuard, authGuard} from './iam/application/iam.guards';
import {iamAccountRoutes, iamAdminRoutes, iamPublicRoutes} from './iam/presentation/iam.routes';
import {billingRoutes} from './billing/presentation/billing.routes';
import {deliveryRoutes} from './delivery/presentation/delivery.routes';
import {trackingRoutes} from './tracking/presentation/tracking.routes';
import {customerLaundryRoutes} from './customer-laundry/presentation/customer-laundry.routes';
import {laundryOperationsRoutes} from './laundry-operations/presentation/laundry-operations.routes';
import {orderManagementRoutes} from './order-management/presentation/order-management-routes';

const about = () => import('./shared/presentation/views/about/about')
  .then(m => m.About);
const pageNotFound = () => import('./shared/presentation/views/page-not-found/page-not-found')
  .then(m => m.PageNotFound);
const baseTitle = 'WashTrack';

/**
 * Root route configuration. Each bounded context will add its own lazy-loaded routes here.
 */
export const routes: Routes = [
  ...iamPublicRoutes,
  ...iamAccountRoutes,
  {path: 'home',  component: Home,         canActivate: [authGuard], title: `${baseTitle} - Home`},
  {path: 'about', loadComponent: about,    canActivate: [authGuard], title: `${baseTitle} - About`},
  {path: 'iam',   canActivate: [adminGuard], children: iamAdminRoutes},
  {path: 'orders', canActivate: [authGuard], children: orderManagementRoutes},
  {path: 'billing', canActivate: [authGuard], children: billingRoutes},
  {path: 'operations/deliveries', canActivate: [authGuard], children: deliveryRoutes},
  {path: 'operations', canActivate: [authGuard], children: laundryOperationsRoutes},
  {path: 'tracking', canActivate: [authGuard], children: trackingRoutes},
  {path: 'management', canActivate: [authGuard], children: customerLaundryRoutes},
  {path: '',      redirectTo: '/home',     pathMatch: 'full'},
  {path: '**',    loadComponent: pageNotFound, title: `${baseTitle} - Page Not Found`},
];
