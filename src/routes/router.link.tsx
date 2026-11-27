import { Navigate, Route } from "react-router";
import { all_routes } from "./all_routes";
import { lazy, Suspense } from "react";
const AdminDashboard = lazy(() => import("../pages/dashboard"));
const AdminLogin = lazy(() => import("../pages/login"));
const AdminBusinesses = lazy(() => import("../pages/businesses"));
const AdminPolicyTypes = lazy(() => import("../pages/policy-types"));
const AdminAgents = lazy(() => import("../pages/agents"));
const AdminClients = lazy(() => import("../pages/clients"));
const AdminSettings = lazy(() => import("../pages/settings"));
const AdminProfile = lazy(() => import("../pages/profile/Profile"));
const AdminRegister = lazy(() => import("../pages/register"));
const AdminForgotPassword = lazy(() => import("../pages/forgotpassword"));
const AdminLockscreen = lazy(() => import("../pages/lockscreen"));
const AdminOutlook = lazy(() => import('../pages/outlook'));
const SearchResults = lazy(() => import('../pages/search'));
const AdminMmf = lazy(() => import('../pages/mmf/AdminMmf'));
const OmPolicies = lazy(() => import('../pages/om-policies'));
const GiPolicies = lazy(() => import('../pages/gi-policies'));

const AdminOTP = lazy(() => import("../pages/otp"));
const AdminWhitelist = lazy(() => import("../pages/whitelist"));
const AdminResetPassword = lazy(() => import("../pages/reset-password"));
// const NewApplication = lazy(() => import("../pages/newapplication"));
const ApplicationDocuments = lazy(() => import("../pages/newapplication/ApplicationDocument"));
const ApplicationPreview = lazy(() => import("../pages/newapplication/ApplicationPreview"));
const ApplicationSuccess = lazy(() => import("../pages/newapplication/ApplicationSuccess"));
const ApplicationsList = lazy(() => import("../pages/applications"));
const OmApplicationsList = lazy(() => import("../pages/applications/OmApplicationsList"));
const ViewApplication = lazy(() => import("../pages/applications/ViewApplication"));
const VerifyPage = lazy(() => import("../pages/verify"));

const ProviderChooser = lazy(() => import("../pages/newapplication/ProviderChooser"));
const AbsaNewApplication = lazy(() => import("../pages/newapplication/AbsaNewApplication"));
const OmNewApplication = lazy(() => import("../pages/newapplication/OmNewApplication"));

const route = all_routes;

const suspenseFallback = <div></div>;

export const publicRoutes = [
  {
    path: "/",
    name: "Root",
    element: <Navigate to={route.adminDashboard} />,
    route: Route,
  },
  {
    id: "1",
    path: route.adminDashboard,
    element: (
      <Suspense fallback={suspenseFallback}>
        <AdminDashboard />
      </Suspense>
    ),
    route: Route,
  },
  {
  path: "/businesses",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AdminBusinesses />
    </Suspense>
  ),
  route: Route,
  meta_title: "businesses",
},

{
  path: "/policy-types",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AdminPolicyTypes />
    </Suspense>
  ),
  route: Route,
  meta_title: "Policy Types",
},
  {
  path: "/agents",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AdminAgents />
    </Suspense>
  ),
  route: Route,
  meta_title: "Agents",
},
  {
  path: "/clients",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AdminClients />
    </Suspense>
  ),
  route: Route,
  meta_title: "clients",
},
  {
    id: "8",
    path: route.adminSettings,
    element: (
      <Suspense fallback={suspenseFallback}>
        <AdminSettings />
      </Suspense>
    ),
    route: Route,
  },
  {
    id: "10",
    path: route.adminProfile,
    element: (
      <Suspense fallback={suspenseFallback}>
        <AdminProfile />
      </Suspense>
    ),
    route: Route,
  },
  {
  id: "whitelist",
  path: "/whitelist",
  element: (
    <Suspense fallback={suspenseFallback}>
      <AdminWhitelist />
    </Suspense>
  ),
  route: Route,
  meta_title: "Whitelist Management",
},
];

export const authRoutes = [

  {
    id: "verify",
    path: "/verify/:token",
    element: (
      <Suspense fallback={<div></div>}>
        <VerifyPage />
      </Suspense>
    ),
    route: Route,
    meta_title: "Verify Application",
  },
  
  {
    id: "1",
    path: route.adminLogin,
    element: (
      <Suspense fallback={suspenseFallback}>
        <AdminLogin />
      </Suspense>
    ),
    route: Route,
  },
  
  {
    id: "2",
    path: route.adminRegister,
    element: (
      <Suspense fallback={suspenseFallback}>
        <AdminRegister />
      </Suspense>
    ),
    route: Route,
  },
  {
    id: "3",
    path: route.adminForgotPassword,
    element: (
      <Suspense fallback={suspenseFallback}>
        <AdminForgotPassword />
      </Suspense>
    ),
    route: Route,
  },
  {
    id: "5",
    path: route.adminLockscreen,
    element: (
      <Suspense fallback={suspenseFallback}>
        <AdminLockscreen />
      </Suspense>
    ),
    route: Route,
  },
  {
    id: "otp",
    path: "/otp",
    element: (
      <Suspense fallback={<div>Loading...</div>}>
        <AdminOTP />
      </Suspense>
    ),
    route: Route,
  },

  {
  id: "reset-password",
  path: "/reset-password",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AdminResetPassword />
    </Suspense>
  ),
  route: Route,
},

{
  path: "/outlook",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AdminOutlook />
    </Suspense>
  ),
  route: Route,
  meta_title: "Outlook",
},
{
  path: "/mmf",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AdminMmf />
    </Suspense>
  ),
  route: Route,
  meta_title: "MMF Management",
},
{
  path: "/om-policies",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <OmPolicies />
    </Suspense>
  ),
  route: Route,
  meta_title: "Old Mutual Policies",
},
{
  path: "/gi-policies",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <GiPolicies />
    </Suspense>
  ),
  route: Route,
  meta_title: "GI & Medical Policies",
},
{
  path: "/search",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <SearchResults />
    </Suspense>
  ),
  route: Route,
  meta_title: "Search Results",
},

{
  path: "/new-application",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ProviderChooser />
    </Suspense>
  ),
  route: Route,
  meta_title: "New Application",
},
{
  path: "/applications/absa/new",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <AbsaNewApplication />
    </Suspense>
  ),
  route: Route,
  meta_title: "New Absa Application",
},
{
  path: "/om-applications/new",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <OmNewApplication />
    </Suspense>
  ),
  route: Route,
  meta_title: "New Old Mutual Application",
},

{
  path: "/applications",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ApplicationsList />
    </Suspense>
  ),
  route: Route,
  meta_title: "Applications",
},

{
  path: "/om-applications",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <OmApplicationsList />
    </Suspense>
  ),
  route: Route,
  meta_title: "Old Mutual Applications",
},

{
  path: "/applications/:id/documents",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ApplicationDocuments />
    </Suspense>
  ),
  route: Route,
  meta_title: "Application Documents",
},
{
  path: "/applications/:id/preview",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ApplicationPreview />
    </Suspense>
  ),
  route: Route,
  meta_title: "Application Preview",
},
{
  path: "/applications/:id/success",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ApplicationSuccess />
    </Suspense>
  ),
  route: Route,
  meta_title: "Application Submitted",
},

{
  path: "/applications/:id",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ViewApplication />
    </Suspense>
  ),
  route: Route,
  meta_title: "View Application",
},

{
  path: "/om-applications/:id/documents",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ApplicationDocuments />
    </Suspense>
  ),
  route: Route,
  meta_title: "Old Mutual Application Documents",
},
{
  path: "/om-applications/:id/preview",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ApplicationPreview />
    </Suspense>
  ),
  route: Route,
  meta_title: "Old Mutual Application Preview",
},
{
  path: "/om-applications/:id/success",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ApplicationSuccess />
    </Suspense>
  ),
  route: Route,
  meta_title: "Old Mutual Application Submitted",
},
{
  path: "/om-applications/:id",
  element: (
    <Suspense fallback={<div>Loading...</div>}>
      <ViewApplication />
    </Suspense>
  ),
  route: Route,
  meta_title: "View Old Mutual Application",
},

];
