import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { authGuard, guestGuard, roleGuard } from './core/guards';
import { AuthService } from './core/auth.service';

export const routes: Routes = [
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
  { path: 'reset-password', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then(m => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: () => inject(AuthService).landing() },
      {
        path: 'notifications', title: 'Notifications',
        loadComponent: () => import('./features/notifications/notifications.component').then(m => m.NotificationsComponent)
      },
      {
        path: 'my-requests', title: 'My requests',
        loadComponent: () => import('./features/requests/request-list.component').then(m => m.RequestListComponent),
        data: { scope: 'my', heading: 'My requests', sub: 'Everything you have asked HR for, and where it stands.' }
      },
      {
        path: 'new', title: 'New request', canActivate: [roleGuard], data: { roles: ['Requester', 'Admin', 'Manager'] },
        loadComponent: () => import('./features/requests/new-request.component').then(m => m.NewRequestComponent)
      },
      {
        path: 'assigned', title: 'Assigned to me', canActivate: [roleGuard],
        loadComponent: () => import('./features/requests/request-list.component').then(m => m.RequestListComponent),
        data: { roles: ['Assignee', 'Admin'], scope: 'assigned', heading: 'Assigned to me', sub: 'Your queue, with overdue and urgent work first.' }
      },
      {
        path: 'approvals', title: 'Pending approvals', canActivate: [roleGuard], data: { roles: ['Manager', 'Admin'] },
        loadComponent: () => import('./features/approvals/approvals.component').then(m => m.ApprovalsComponent)
      },
      {
        path: 'requests/:id', title: 'Request',
        loadComponent: () => import('./features/requests/request-detail.component').then(m => m.RequestDetailComponent)
      },
      {
        path: 'admin', canActivate: [roleGuard], data: { roles: ['Admin'] },
        children: [
          { path: 'dashboard', title: 'Dashboard', loadComponent: () => import('./features/admin/dashboard.component').then(m => m.DashboardComponent) },
          {
            path: 'requests', title: 'All requests',
            loadComponent: () => import('./features/requests/request-list.component').then(m => m.RequestListComponent),
            data: { scope: 'accessible', heading: 'All requests', sub: 'Monitor every HR request across the team.' }
          },
          { path: 'users', title: 'Users', loadComponent: () => import('./features/admin/users.component').then(m => m.UsersComponent) },
          { path: 'subcategories', title: 'Request types', loadComponent: () => import('./features/admin/subcategories.component').then(m => m.SubCategoriesComponent) },
          { path: 'activity', title: 'Activity log', loadComponent: () => import('./features/admin/activity.component').then(m => m.ActivityComponent) },
          { path: '', pathMatch: 'full', redirectTo: 'dashboard' }
        ]
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
