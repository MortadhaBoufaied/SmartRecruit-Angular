import {Routes} from '@angular/router';import {authGuard,roleGuard} from './core/guards';import {ShellComponent} from './layout/shell.component';import {AuthComponent} from './pages/auth/auth.component';import {JobsComponent} from './pages/jobs/jobs.component';import {DashboardComponent} from './pages/dashboard/dashboard.component';import {ProfileComponent} from './pages/profile/profile.component';import {CvsComponent} from './pages/cvs/cvs.component';import {ApplicationsComponent} from './pages/applications/applications.component';import {RecruiterComponent} from './pages/recruiter/recruiter.component';import {AdminComponent} from './pages/admin/admin.component';import {NotificationsComponent} from './pages/notifications/notifications.component';import {InterviewsComponent} from './pages/interviews/interviews.component';import {SubscriptionsComponent} from './pages/subscriptions/subscriptions.component';import {AnalyticsComponent} from './pages/analytics/analytics.component';import {JobDetailComponent} from './pages/job-detail/job-detail.component';import {NotFoundComponent} from './pages/not-found/not-found.component';
export const routes:Routes=[
  {path:'login',component:AuthComponent,title:'Sign in · SmartRecruit'},
  {path:'',component:ShellComponent,children:[
    {path:'jobs',component:JobsComponent,title:'Find opportunities · SmartRecruit'},
    {path:'jobs/:id',component:JobDetailComponent,title:'Role details · SmartRecruit'},
    {path:'dashboard',component:DashboardComponent,title:'Overview · SmartRecruit',canActivate:[authGuard]},
    {path:'profile',component:ProfileComponent,title:'Profile · SmartRecruit',canActivate:[authGuard]},
    {path:'cvs',component:CvsComponent,title:'CV Studio · SmartRecruit',canActivate:[authGuard,roleGuard(['CANDIDATE'])]},
    {path:'applications',component:ApplicationsComponent,title:'My applications · SmartRecruit',canActivate:[authGuard,roleGuard(['CANDIDATE'])]},
    {path:'recruiter',component:RecruiterComponent,title:'Recruiter workspace · SmartRecruit',canActivate:[authGuard,roleGuard(['RECRUITER'])]},
    {path:'interviews',component:InterviewsComponent,title:'Interviews · SmartRecruit',canActivate:[authGuard,roleGuard(['CANDIDATE','RECRUITER'])]},
    {path:'subscriptions',component:SubscriptionsComponent,title:'Plans & billing · SmartRecruit',canActivate:[authGuard]},
    {path:'analytics',component:AnalyticsComponent,title:'Analytics · SmartRecruit',canActivate:[authGuard,roleGuard(['RECRUITER'])]},
    {path:'admin',component:AdminComponent,title:'Admin console · SmartRecruit',canActivate:[authGuard,roleGuard(['PLATFORM_ADMINISTRATOR'])]},
    {path:'notifications',component:NotificationsComponent,title:'Notifications · SmartRecruit',canActivate:[authGuard]},
    {path:'',pathMatch:'full',redirectTo:'dashboard'}
  ]},
  {path:'**',component:NotFoundComponent,title:'Page not found · SmartRecruit'}
];
