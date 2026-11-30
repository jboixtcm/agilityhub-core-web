import {
  apiWritesInFlight,
  type components,
  isApiError,
  isServiceUnavailable,
} from "@agilityhub/api-client";
import {
  type AuthClient,
  createAuthenticatedApiClient,
  HANDOFF_SESSION_CONFLICT,
  keepReturnPath,
  OnboardingExperience,
  RecentLoginDialog,
  RequireModule,
  RequirePlatformRole,
  RequireRole,
  takeReturnPath,
  useAccountLocale,
  useSession,
} from "@agilityhub/auth";
import type { PlatformRole, Role } from "@agilityhub/auth";
import { FollowUpPage } from "@agilityhub/club-staff/followup";
import {
  FollowUpReadFailureNotice,
  UnreadFollowUpContext,
  useUnreadFollowUp,
} from "@agilityhub/club-staff/unread";
import {
  AppearanceSelector,
  ListPreferencesProvider,
  Button,
  Card,
  EmptyState,
  FormField,
  Icon,
  Input,
  PasswordInput,
  isModuleUiItemEnabled,
  NewVersionNotice,
  requiredModulesForUiItem,
  Sidebar,
  type SidebarEntry,
  type SidebarGroup,
  useBranding,
  useBrandingLogo,
} from "@agilityhub/ui";
import {
  lazy,
  type ReactNode,
  Suspense,
  type SyntheticEvent,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { I18nContext, useTranslation } from "react-i18next";

import { ActivitiesPage } from "./activities/ActivitiesPage";
import { ActivityRegistrantsPage } from "./activities/ActivityRegistrantsPage";
import { AuditPage, MemberAuditPage } from "./audit/AuditPage";
import { ExportJobsProvider, useExportsDrawer } from "./audit/ExportsDrawer";
import { BillingPage } from "./billing/BillingPage";
import { RemittancesPage } from "./billing/RemittancesPage";
import { StripeEventsPage } from "./billing/StripeEventsPage";
import { RUNNING_BUILD } from "./build-version";
import { PlansPage } from "./catalogs/PlansPage";
import { RingsPage } from "./catalogs/RingsPage";
import { SettingsPage } from "./catalogs/SettingsPage";
import { TeamPage } from "./catalogs/TeamPage";
import { DogsPage, MembersPage } from "./census/CensusListPage";
import { DogRecordPage, MemberRecordPage } from "./census/CensusRecordPage";
import { InactivityLeavePage } from "./census/InactivityLeavePage";
import { ChunkBoundary } from "./ChunkBoundary";
import { ClubMark } from "./ClubMark";
import { ConsoleForbidden } from "./console/ConsoleForbidden";
import { ClassNoticesPage } from "./dashboard/ClassNoticesPage";
import { CountersRefreshContext } from "./dashboard/counters";
import { DashboardPage } from "./dashboard/DashboardPage";
import { SignupReviewPage } from "./dashboard/SignupReviewPage";
import { StudentRecordPage } from "./instructor/StudentRecordPage";
import { StudentsPage } from "./instructor/StudentsPage";
import { WeekAgendaPage } from "./instructor/WeekAgendaPage";
import { AnnouncementsPage } from "./messaging/AnnouncementsPage";
import { NotificationLogPage } from "./messaging/NotificationLogPage";
import { isIsoDate } from "./planning/calendar-shared";
import { CalendarDayPage } from "./planning/CalendarDayPage";
import { CalendarPage } from "./planning/CalendarPage";
import { ClassBookingRegister } from "./planning/ClassBookingRegister";
import { parseDay } from "./planning/shared";
import { TemplateDayPage } from "./planning/TemplateDayPage";
import { TemplatesPage } from "./planning/TemplatesPage";
import CompetitionImportsPage from "./statistics/CompetitionImportsPage";
import { SUPPORT_PATH } from "./support/support-access";
import { SupportBanner, SupportEndedPage, SupportEntryPage } from "./support/SupportPages";
import { TrainingRegisterPage } from "./training/TrainingRegisterPage";
import { UserMenu } from "./UserMenu";

// D19 (S17): the platform console is its own chunk; club admins never download it.
const ConsolePage = lazy(() => import("./console/ConsolePage"));
// D18 and D16 «Geometria» (S16, E9-W03): the course planner's chunk.
const CoursesRoute = lazy(() => import("./courses/CoursesRoute"));
// The UI gallery exists in development only: loaded on demand, so neither it nor its mock branding
// fixture reaches a production build (FE-05).
const Gallery = import.meta.env.DEV
  ? lazy(() => import("./dev/gallery").then((module) => ({ default: module.Gallery })))
  : undefined;

interface AdminRouteDefinition {
  path: string;
  platformOnly?: boolean;
  roles?: readonly Role[];
}

export const ADMIN_ROUTES: readonly AdminRouteDefinition[] = [
  // Screen D1.
  { path: "/tauler", roles: ["ADMIN"] },
  { path: "/avisos-classes", roles: ["ADMIN"] },
  // Screen D2.
  { path: "/preinscripcions/:id", roles: ["ADMIN"] },
  // Screens D3 and D3b (INSTRUCTOR reads them without actions, S06 §13-10).
  { path: "/plantilles", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/plantilles/:templateId/dia/:dayOfWeek", roles: ["INSTRUCTOR", "ADMIN"] },
  // Screens D4, D4b and D4c + the D4 day view (INSTRUCTOR reads them without actions, A22 c).
  { path: "/reserves-classes", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/calendari", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/calendari/dia/:date", roles: ["INSTRUCTOR", "ADMIN"] },
  // Screens D5 and D10.
  { path: "/abonats", roles: ["ADMIN"] },
  { path: "/abonats/:id", roles: ["ADMIN"] },
  { path: "/abonats/:id/auditoria", roles: ["ADMIN"] },
  // Screen D15.
  { path: "/gossos", roles: ["ADMIN"] },
  { path: "/gossos/:id", roles: ["ADMIN"] },
  // Screen D6.
  { path: "/facturacio", roles: ["ADMIN"] },
  { path: "/facturacio/remeses", roles: ["ADMIN"] },
  // PAY-02: the failed Stripe events (S12 §2, no mockup), reached from D6.
  { path: "/facturacio/esdeveniments-stripe", roles: ["ADMIN"] },
  // Screen D7 + registrants (INSTRUCTOR reads them without actions nor internal notes, S07 §2).
  { path: "/activitats", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/activitats/:id", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/activitats/:id/inscrits", roles: ["INSTRUCTOR", "ADMIN"] },
  // Screen D8.
  { path: "/modalitats", roles: ["ADMIN"] },
  // Screen D9.
  { path: "/comunicats", roles: ["ADMIN"] },
  // «Avisos enviats», the notification log (S11 §2, no mockup): reached from D9 and D10, with no
  // sidebar entry of its own (it keeps «Comunicats» lit).
  { path: "/notificacions", roles: ["ADMIN"] },
  // Screen D11.
  { path: "/parametres", roles: ["ADMIN"] },
  // Screen D12.
  { path: "/agenda", roles: ["INSTRUCTOR", "ADMIN"] },
  // «Entrenaments» (menú Camp): the ring-usage register, no mockup (S09 §2 writes `/admin/training`;
  // the admin app's paths are Catalan and unprefixed). Gated by FREE_TRAINING through `modules.ts`.
  { path: "/entrenaments", roles: ["INSTRUCTOR", "ADMIN"] },
  // «Alumnes» of the D12/D13/D14 sidebar (no mockup, S10 §13-9) and screen D13 (E6-W02).
  { path: "/alumnes", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/alumnes/:id", roles: ["INSTRUCTOR", "ADMIN"] },
  // Screen D14 (S10 §2: INSTRUCTOR and ADMIN).
  { path: "/estadistiques", roles: ["ADMIN"] },
  { path: "/seguiment", roles: ["INSTRUCTOR", "ADMIN"] },
  // Screen D16, and its «Geometria» block (S16 §2, module COURSES through `modules.ts`).
  { path: "/pistes", roles: ["ADMIN"] },
  { path: "/pistes/:id/geometria", roles: ["ADMIN"] },
  // Screen D17.
  { path: "/equip", roles: ["ADMIN"] },
  // Screen D18: the library, a course and its placement editor (S16 §2, E9-W03).
  { path: "/recorreguts", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/recorreguts/:id", roles: ["INSTRUCTOR", "ADMIN"] },
  { path: "/recorreguts/:id/col-locacio", roles: ["INSTRUCTOR", "ADMIN"] },
  // New inactivity page from S13.
  { path: "/inactivitats", roles: ["ADMIN"] },
  // Role-gated entry without a mockup.
  { path: "/auditoria", roles: ["ADMIN"] },
  // Screen D19 (S17 §2): `/consola/clubs`, `/consola/clubs/nou`, `/consola/clubs/:id/{tab}`.
  { path: "/consola/*", platformOnly: true },
];

function matchesPath(pathname: string, pattern: string): boolean {
  if (pattern.endsWith("/*") && pathname === pattern.slice(0, -2)) {
    return true;
  }
  const expression = pattern
    .split("/")
    .map((segment) => (segment === "*" ? ".*" : segment.startsWith(":") ? "[^/]+" : segment))
    .join("/");
  return new RegExp(`^${expression}/?$`).test(pathname);
}

function currentRoute(pathname: string): AdminRouteDefinition | undefined {
  const exact = ADMIN_ROUTES.find(
    (route) => !route.path.includes("*") && matchesPath(pathname, route.path),
  );
  return exact ?? ADMIN_ROUTES.find((route) => matchesPath(pathname, route.path));
}

function Placeholder() {
  const { t } = useTranslation("shell");
  return (
    <EmptyState
      description={t("shell:placeholder.description")}
      title={t("shell:placeholder.title")}
    />
  );
}

interface GatedSidebarEntry extends SidebarEntry {
  id: string;
  platformOnly?: boolean;
  roles?: readonly Role[];
}

interface GatedSidebarGroup {
  entries: GatedSidebarEntry[];
  label: string;
  roles?: readonly Role[];
}

/** The S10 entries an impersonated session never reaches (the api answers IMPERSONATION_DENIED). */
const INSTRUCTOR_ONLY_ENTRIES: readonly string[] = ["weekly-agenda", "student-follow-up"];

export function AdminNavigation({
  counters,
  followUpUnread,
  instructorEntriesDenied = false,
  modules,
  pathname,
  platformRoles = [],
  roles,
}: {
  counters?: components["schemas"]["DashboardCounters"];
  /** `GET /followup/unread-count` (E6-W03 step 6); it supersedes `counters.followUpUnread`. */
  followUpUnread?: number | undefined;
  /** `403 IMPERSONATION_DENIED` on the S10 routes: their entries are hidden (step 7). */
  instructorEntriesDenied?: boolean;
  modules: readonly string[];
  pathname: string;
  /** The account's global roles (S17 §2): `AGILITYHUB_ADMIN` adds «Consola», whatever the club. */
  platformRoles?: readonly PlatformRole[];
  roles: readonly Role[];
}) {
  const { t } = useTranslation("shell");
  const hasPlatformRole = platformRoles.includes("AGILITYHUB_ADMIN");
  const unreadFollowUp = followUpUnread ?? counters?.followUpUnread;
  // S14 R-14-08 (E8-T13): the menu counts the pending inactivity and leave requests.
  const lifecycleRequests =
    counters === undefined
      ? undefined
      : counters.pendingInactivityRequests + counters.pendingLeaveRequests;
  const definitions: GatedSidebarGroup[] = [
    {
      label: t("shell:nav.dashboard"),
      entries: [
        {
          href: "/tauler",
          icon: "grid",
          id: "dashboard",
          label: t("shell:nav.dashboard"),
          roles: ["ADMIN"],
        },
      ],
    },
    {
      // Mockups D12 and D13 (organizer 30-09): the instructor's own group. «Grups del dia» is
      // screen 20 of the member app, with no back-office route: it has no entry here.
      label: t("shell:nav.instructor"),
      roles: ["INSTRUCTOR", "ADMIN"],
      entries: [
        {
          // Screen D12 (S10 §2); E5-W03 moved the old `training` entry to `/entrenaments`.
          href: "/agenda",
          icon: "clock",
          id: "weekly-agenda",
          label: t("shell:nav.weeklyAgenda"),
        },
        {
          ...(unreadFollowUp === undefined || unreadFollowUp === 0
            ? {}
            : { count: unreadFollowUp }),
          href: "/seguiment",
          icon: "clipboard",
          id: "student-follow-up",
          label: t("shell:nav.studentFollowUp"),
        },
        {
          // «Alumnes», the student search that opens D13.
          href: "/alumnes",
          icon: "graduate",
          id: "students",
          label: t("shell:nav.students"),
        },
      ],
    },
    {
      label: t("shell:nav.people"),
      roles: ["ADMIN"],
      entries: [
        {
          ...(counters?.pendingSignups === undefined || counters.pendingSignups === 0
            ? {}
            : { count: counters.pendingSignups }),
          href: "/tauler",
          icon: "user-plus",
          id: "pre-registrations",
          label: t("shell:nav.preRegistrations"),
        },
        { href: "/abonats", icon: "user", id: "members", label: t("shell:nav.members") },
        { href: "/gossos", icon: "paw", id: "dogs", label: t("shell:nav.dogs") },
        {
          href: "/estadistiques",
          icon: "clipboard",
          id: "competition-statistics",
          label: t("shell:nav.competitionStatistics"),
          roles: ["ADMIN"],
        },
        {
          ...(lifecycleRequests === undefined || lifecycleRequests === 0
            ? {}
            : { count: lifecycleRequests }),
          href: "/inactivitats",
          icon: "palm",
          id: "inactivity",
          label: t("shell:nav.inactivity"),
        },
      ],
    },
    {
      label: t("shell:nav.field"),
      entries: [
        {
          href: "/plantilles",
          icon: "layers",
          id: "weekly-template",
          label: t("shell:nav.weeklyTemplate"),
          roles: ["INSTRUCTOR", "ADMIN"],
        },
        {
          href: "/calendari",
          icon: "day",
          id: "class-calendar",
          label: t("shell:nav.classCalendar"),
          roles: ["INSTRUCTOR", "ADMIN"],
        },
        {
          href: "/reserves-classes",
          icon: "list",
          id: "class-bookings",
          label: t("shell:nav.classBookings"),
          roles: ["INSTRUCTOR", "ADMIN"],
        },
        {
          href: "/entrenaments",
          icon: "cone",
          id: "training",
          label: t("shell:nav.training"),
          roles: ["INSTRUCTOR", "ADMIN"],
        },
        {
          href: "/activitats",
          icon: "flag",
          id: "activities",
          label: t("shell:nav.activities"),
          roles: ["INSTRUCTOR", "ADMIN"],
        },
        {
          href: "/recorreguts",
          icon: "route",
          id: "courses",
          label: t("shell:nav.courses"),
          roles: ["INSTRUCTOR", "ADMIN"],
        },
      ],
    },
    {
      label: t("shell:nav.management"),
      roles: ["ADMIN"],
      entries: [
        {
          href: "/facturacio",
          icon: "doc",
          id: "billing",
          label: t("shell:nav.billing"),
        },
        {
          href: "/modalitats",
          icon: "tag",
          id: "modalities",
          label: t("shell:nav.modalities"),
        },
        {
          href: "/comunicats",
          icon: "send",
          id: "announcements",
          label: t("shell:nav.announcements"),
        },
        {
          href: "/notificacions",
          icon: "bell",
          id: "delivery-log",
          label: t("shell:nav.deliveryLog"),
        },
      ],
    },
    {
      label: t("shell:nav.configuration"),
      roles: ["ADMIN"],
      entries: [
        { href: "/pistes", icon: "pin", id: "rings", label: t("shell:nav.rings") },
        { href: "/equip", icon: "users", id: "team", label: t("shell:nav.team") },
        {
          href: "/parametres",
          icon: "edit",
          id: "settings",
          label: t("shell:nav.settings"),
        },
        {
          href: "/auditoria",
          icon: "search",
          id: "audit",
          label: t("shell:nav.audit"),
          roles: ["ADMIN"],
        },
      ],
    },
    {
      // D19 (S17 §2): the platform's own group, by the account's global role and no club role (a
      // platform admin may have no membership in any club, R-01-17).
      label: t("shell:nav.platform"),
      entries: [
        {
          href: "/consola/clubs",
          icon: "globe",
          id: "console",
          label: t("shell:nav.console"),
          platformOnly: true,
        },
      ],
    },
  ];

  // A group's roles are its entries' default; an entry with its own roles overrides them,
  // and a group shows when at least one of its entries does.
  const groups: SidebarGroup[] = definitions
    .map((group) => ({
      label: group.label,
      entries: group.entries
        .filter((entry) => isModuleUiItemEnabled(modules, "menuEntries", entry.id))
        .filter((entry) => !instructorEntriesDenied || !INSTRUCTOR_ONLY_ENTRIES.includes(entry.id))
        .filter((entry) => {
          if (entry.platformOnly === true) return hasPlatformRole;
          const required = entry.roles ?? group.roles;
          return required === undefined || required.some((role) => roles.includes(role));
        })
        .map((entry) => ({
          active:
            matchesPath(pathname, entry.href) ||
            // Mockup D13: «Alumnes» stays lit on a student's record.
            (entry.id === "students" && matchesPath(pathname, "/alumnes/:id")) ||
            // The notification log belongs to «Comunicats» (S11 §2).
            // The remittances page belongs to «Facturació» (S12 §2).
            (entry.id === "billing" &&
              (matchesPath(pathname, "/facturacio/remeses") ||
                matchesPath(pathname, "/facturacio/esdeveniments-stripe"))) ||
            // A course and its placement editor belong to «Recorreguts»; a ring's geometry to
            // «Pistes» (S16 §2).
            (entry.id === "courses" &&
              (matchesPath(pathname, "/recorreguts/:id") ||
                matchesPath(pathname, "/recorreguts/:id/col-locacio"))) ||
            (entry.id === "rings" && matchesPath(pathname, "/pistes/:id/geometria")) ||
            // Every D19 page (list, record, wizard) keeps «Consola» lit.
            (entry.id === "console" && matchesPath(pathname, "/consola/*")),
          ...(entry.count === undefined ? {} : { count: entry.count }),
          href: entry.href,
          icon: entry.icon,
          label: entry.label,
        })),
    }))
    .filter((group) => group.entries.length > 0);

  return <Sidebar groups={groups} label={t("shell:nav.admin")} />;
}

function PlanningTemplatesRoute({
  client,
  onNavigate,
}: {
  client: ReturnType<typeof createAuthenticatedApiClient>;
  onNavigate: (path: string) => void;
}) {
  const session = useSession();
  return (
    <TemplatesPage
      client={client}
      onNavigate={onNavigate}
      readOnly={!session.roles.includes("ADMIN")}
    />
  );
}

/** D10 (S03 §2): a support access (S17 R-17-10) gets the record without the personal-data export. */
function MemberRecordRoute({
  client,
}: {
  client: ReturnType<typeof createAuthenticatedApiClient>;
}) {
  const session = useSession();
  return <MemberRecordPage client={client} supportAccess={session.me?.support !== undefined} />;
}

function CalendarRoute({
  client,
  onNavigate,
}: {
  client: ReturnType<typeof createAuthenticatedApiClient>;
  onNavigate: (path: string) => void;
}) {
  const session = useSession();
  return (
    <CalendarPage
      client={client}
      onNavigate={onNavigate}
      readOnly={!session.roles.includes("ADMIN")}
    />
  );
}

function ActivitiesRoute({
  client,
  onNavigate,
  pathname,
  route,
}: {
  client: ReturnType<typeof createAuthenticatedApiClient>;
  onNavigate: (path: string) => void;
  pathname: string;
  route: AdminRouteDefinition;
}) {
  const session = useSession();
  const readOnly = !session.roles.includes("ADMIN");
  const id = decodeURIComponent(pathname.split("/")[2] ?? "");
  if (route.path === "/activitats/:id/inscrits") {
    return (
      <ActivityRegistrantsPage
        activityId={id}
        client={client}
        key={pathname}
        onNavigate={onNavigate}
        readOnly={readOnly}
      />
    );
  }
  return (
    <ActivitiesPage
      client={client}
      onNavigate={onNavigate}
      readOnly={readOnly}
      {...(route.path === "/activitats/:id" ? { selectedId: id } : {})}
    />
  );
}

function TemplateDayRoute(props: React.ComponentProps<typeof TemplateDayPage>) {
  const session = useSession();
  return <TemplateDayPage {...props} readOnly={!session.roles.includes("ADMIN")} />;
}

function StudentRecordRoute(props: React.ComponentProps<typeof StudentRecordPage>) {
  const session = useSession();
  return <StudentRecordPage {...props} canOpenMember={session.roles.includes("ADMIN")} />;
}

function routeContent(
  route: AdminRouteDefinition,
  client: ReturnType<typeof createAuthenticatedApiClient>,
  onNavigate: (path: string) => void,
  pathname: string,
  search = "",
) {
  if (route.path === "/consola/*") {
    // D19 (S17 §2): the platform console, without a club context; its own chunk. A failure
    // belongs to the address it was drawn for: the console's next address draws again (E154).
    return (
      <ChunkBoundary key="console" resetKey={pathname}>
        <ConsolePage client={client} onNavigate={onNavigate} pathname={pathname} search={search} />
      </ChunkBoundary>
    );
  }
  if (route.path.startsWith("/activitats")) {
    return (
      <ActivitiesRoute client={client} onNavigate={onNavigate} pathname={pathname} route={route} />
    );
  }
  if (route.path === "/plantilles") {
    return <PlanningTemplatesRoute client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/plantilles/:templateId/dia/:dayOfWeek") {
    const [, , templateId = "", , day] = pathname.split("/");
    return (
      <TemplateDayRoute
        client={client}
        dayOfWeek={parseDay(day)}
        key={pathname}
        onNavigate={onNavigate}
        templateId={decodeURIComponent(templateId)}
      />
    );
  }
  if (route.path === "/reserves-classes") {
    return <ClassBookingRegister client={client} />;
  }
  if (route.path === "/calendari") {
    return <CalendarRoute client={client} key={pathname} onNavigate={onNavigate} />;
  }
  if (route.path === "/calendari/dia/:date") {
    const date = pathname.split("/")[3] ?? "";
    return isIsoDate(date) ? (
      <CalendarDayPage client={client} date={date} key={pathname} onNavigate={onNavigate} />
    ) : (
      <Placeholder />
    );
  }
  if (route.path === "/agenda") {
    // D12 (S10 §2): the week, the attendance panel and E5-W02's ring card (S09 §2 row D12).
    return <WeekAgendaPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/estadistiques") return <CompetitionImportsPage client={client} />;
  if (route.path === "/seguiment") {
    // D14 (S10 §2), module TASKS through `modules.ts`.
    return <FollowUpPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/entrenaments") {
    return <TrainingRegisterPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/alumnes") {
    return <StudentsPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/alumnes/:id") {
    // D13 (S10 §2): INSTRUCTOR and ADMIN, never an impersonation (an admin session never is one).
    const dogId = decodeURIComponent(pathname.split("/")[2] ?? "");
    return <StudentRecordRoute client={client} dogId={dogId} key={pathname} />;
  }
  if (route.path === "/avisos-classes") {
    return <ClassNoticesPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/tauler") {
    return <DashboardPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/preinscripcions/:id") {
    return <SignupReviewPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/abonats") {
    return <MembersPage client={client} />;
  }
  if (route.path === "/gossos") {
    return <DogsPage client={client} />;
  }
  if (route.path === "/abonats/:id") {
    return <MemberRecordRoute client={client} />;
  }
  if (route.path === "/abonats/:id/auditoria") {
    return <MemberAuditPage client={client} />;
  }
  if (route.path === "/inactivitats") {
    return <InactivityLeavePage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/gossos/:id") {
    return <DogRecordPage client={client} />;
  }
  if (route.path === "/pistes") {
    return <RingsPage client={client} />;
  }
  if (route.path.startsWith("/recorreguts") || route.path === "/pistes/:id/geometria") {
    // D18 and D16 «Geometria» (S16): their own chunk, with course-core and course-ui.
    return (
      <ChunkBoundary key="courses" resetKey={pathname}>
        <CoursesRoute client={client} onNavigate={onNavigate} pathname={pathname} search={search} />
      </ChunkBoundary>
    );
  }
  if (route.path === "/equip") {
    return <TeamPage client={client} />;
  }
  if (route.path === "/parametres") {
    return <SettingsPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/modalitats") {
    return <PlansPage client={client} />;
  }
  if (route.path === "/facturacio") {
    // D6 (S12 §2): ADMIN, module BILLING through `modules.ts` (INSTRUCTOR: no route, no entry).
    return <BillingPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/facturacio/remeses") {
    return <RemittancesPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/facturacio/esdeveniments-stripe") {
    return <StripeEventsPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/auditoria") {
    return <AuditPage client={client} />;
  }
  if (route.path === "/comunicats") {
    // D9 (S11 §2): templates, their preview and «Enviar comunicat».
    return <AnnouncementsPage client={client} onNavigate={onNavigate} />;
  }
  if (route.path === "/notificacions") {
    return <NotificationLogPage client={client} key={pathname} />;
  }
  return <Placeholder />;
}

function gatedRoute(route: AdminRouteDefinition, content: ReactNode): ReactNode {
  requiredModulesForUiItem("routes", route.path).forEach((module) => {
    content = <RequireModule module={module}>{content}</RequireModule>;
  });
  if (route.platformOnly === true) {
    // S17 §2: the account's global role; any other account gets the console's refusal.
    return (
      <RequirePlatformRole denied={<ConsoleForbidden />} platformRole="AGILITYHUB_ADMIN">
        {content}
      </RequirePlatformRole>
    );
  }
  return <RequireRole roles={route.roles ?? ["ADMIN"]}>{content}</RequireRole>;
}

function AdminShell({
  authClient,
  children,
  client,
  onNavigate,
  pathname,
}: {
  authClient: AuthClient;
  children: ReactNode;
  client: ReturnType<typeof createAuthenticatedApiClient>;
  onNavigate: (path: string) => void;
  pathname: string;
}) {
  const branding = useBranding();
  const session = useSession();
  const { t } = useTranslation(["shell", "admin-audit"]);
  const { openExports } = useExportsDrawer();
  const navigationToggle = useRef<HTMLButtonElement>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("admin-sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [navigation, setNavigation] = useState({ pathname, expanded: false });
  // A route change closes the disclosure before the new page paints, including browser history.
  if (navigation.pathname !== pathname) setNavigation({ pathname, expanded: false });
  const navigationOpen = navigation.pathname === pathname && navigation.expanded;
  useEffect(() => {
    if (!navigationOpen) return undefined;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setNavigation({ pathname, expanded: false });
      navigationToggle.current?.focus();
    };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
    };
  }, [navigationOpen, pathname]);
  const [counters, setCounters] = useState<components["schemas"]["DashboardCounters"]>();
  const [countersRequest, setCountersRequest] = useState(0);
  const refreshCounters = useCallback(() => {
    setCountersRequest((value) => value + 1);
  }, []);
  const countersAllowed = session.roles.includes("ADMIN");
  // S10 §2 row D14 (step 6): the «Seguiment alumnes» counter of an INSTRUCTOR or ADMIN of a club
  // with TASKS, read on load, on focus and every 60 s. The dashboard's `followUpUnread` is only
  // the first paint of an ADMIN until this answers.
  const unreadFollowUp = useUnreadFollowUp(
    client,
    branding.modules.includes("TASKS") &&
      (session.roles.includes("INSTRUCTOR") || session.roles.includes("ADMIN")),
  );

  // R-14-08: ADMIN only (an INSTRUCTOR would get 403); on load, on focus and after the commands
  // that change them (`refreshCounters`), never on every navigation.
  useEffect(() => {
    if (!countersAllowed) return undefined;
    let active = true;
    const load = () => {
      client.GET("/dashboard/counters").then(
        (result) => {
          if (active && result.data !== undefined) setCounters(result.data);
        },
        () => undefined,
      );
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [client, countersAllowed, countersRequest]);

  return (
    <div className={`admin-shell${sidebarCollapsed ? " admin-shell--collapsed" : ""}`}>
      <header className="admin-shell__header">
        <div className="admin-shell__brand">
          <button
            aria-controls="admin-navigation"
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? t("shell:nav.expand") : t("shell:nav.collapse")}
            title={sidebarCollapsed ? t("shell:nav.expand") : t("shell:nav.collapse")}
            className="admin-shell__desktop-toggle"
            type="button"
            onClick={() => {
              const next = !sidebarCollapsed;
              setSidebarCollapsed(next);
              try {
                localStorage.setItem("admin-sidebar-collapsed", String(next));
              } catch {
                /* Storage is optional. */
              }
            }}
          >
            <Icon aria-hidden="true" name="chev" />
          </button>
          <button
            aria-controls="admin-navigation"
            aria-expanded={navigationOpen}
            aria-label={t("shell:nav.admin")}
            className="admin-shell__navigation-toggle"
            onClick={() => {
              setNavigation({ pathname, expanded: !navigationOpen });
            }}
            ref={navigationToggle}
            type="button"
          >
            <Icon aria-hidden="true" name={navigationOpen ? "x" : "list"} />
          </button>
          <ClubMark />
          <strong>{branding.club.name}</strong>
        </div>
        <div className="admin-shell__actions">
          <AppearanceSelector
            labels={{
              label: t("shell:appearance.label"),
              club: t("shell:appearance.club"),
              light: t("shell:appearance.light"),
              dark: t("shell:appearance.dark"),
              auto: t("shell:appearance.auto"),
            }}
          />
          {/* The exports are a club's (S14): a platform account without a club role has none, and
              a support access never reaches them (R-17-10: `403 SUPPORT_RESTRICTED`). */}
          {session.roles.includes("ADMIN") && session.me?.support === undefined ? (
            <button
              aria-label={t("admin-audit:exports.open")}
              onClick={() => {
                openExports();
              }}
              type="button"
            >
              <Icon aria-hidden="true" name="export" />
            </button>
          ) : null}
          <UserMenu authClient={authClient} />
        </div>
      </header>
      <div
        className={`admin-shell__navigation${navigationOpen ? " admin-shell__navigation--open" : ""}`}
        id="admin-navigation"
      >
        <AdminNavigation
          {...(counters === undefined ? {} : { counters })}
          followUpUnread={unreadFollowUp.count}
          instructorEntriesDenied={unreadFollowUp.denied}
          modules={branding.modules}
          pathname={pathname}
          platformRoles={session.platformRoles}
          roles={session.roles}
        />
      </div>
      <main className="admin-shell__content">
        <SupportBanner onNavigate={onNavigate} />
        {/* A D14 row read that failed (R-10-13): said here, on whatever page the user went to. */}
        <FollowUpReadFailureNotice unread={unreadFollowUp} />
        <CountersRefreshContext.Provider value={refreshCounters}>
          <UnreadFollowUpContext.Provider value={unreadFollowUp}>
            <ListPreferencesProvider
              key={JSON.stringify([
                session.me?.account.id,
                session.me?.membership?.clubId ?? branding.club.slug,
              ])}
              scope={
                session.me == null
                  ? undefined
                  : JSON.stringify([
                      session.me.account.id,
                      session.me.membership?.clubId ?? branding.club.slug,
                    ])
              }
            >
              {children}
            </ListPreferencesProvider>
          </UnreadFollowUpContext.Provider>
        </CountersRefreshContext.Provider>
      </main>
    </div>
  );
}

/**
 * The club screen an account lands on (E11-W02 round 2, INC-41): D1 for an ADMIN; an INSTRUCTOR
 * without ADMIN cannot open D1, so it lands on D12, its week (S10 §2).
 */
function clubLandingPath(roles: readonly string[]): string {
  return roles.includes("ADMIN") || !roles.includes("INSTRUCTOR") ? "/tauler" : "/agenda";
}

/**
 * Where a signed-in account lands: its club landing, or D19 for a platform account without a club
 * role (S17 §2 row «Entrada»: the console has no club context).
 */
function landingPath(authClient: AuthClient): string {
  const me = authClient.getMe();
  const clubRoles = me?.membership?.roles ?? [];
  return clubRoles.length === 0 && me?.account.platformRoles.includes("AGILITYHUB_ADMIN") === true
    ? "/consola/clubs"
    : clubLandingPath(clubRoles);
}

/**
 * S01 R-01-02 (ruling E157): on the console's product host the api signs `clubs-admin` in only for
 * an AGILITYHUB_ADMIN; anyone else is `403 PLATFORM_ONLY`, told as the console's own refusal (S17
 * §2 «Entrada»). Undefined for any other failure.
 */
function usePlatformOnlyMessage() {
  const { i18n, t } = useTranslation("auth");
  return useCallback(
    async (cause: unknown): Promise<string | undefined> => {
      if (!isApiError(cause, "PLATFORM_ONLY")) return undefined;
      await i18n.loadNamespaces("console");
      return t("console:access.description");
    },
    [i18n, t],
  );
}

/**
 * The back office's magic link (S01 R-01-04: `https://{host}/activacio?t=…`; on the console's
 * product host only an AGILITYHUB_ADMIN gets one, S17 §2 «Entrada»): the one-time token leaves the
 * address, is redeemed with `client_id = clubs-admin`, and the account lands where it belongs.
 */
function ActivationPage({ authClient }: { authClient: AuthClient }) {
  const { t } = useTranslation("auth");
  const platformOnlyMessage = usePlatformOnlyMessage();
  const [token] = useState(() => {
    const parameters = new URLSearchParams(window.location.search);
    return parameters.get("t") ?? parameters.get("token");
  });
  const started = useRef(false);
  const [failure, setFailure] = useState<
    { kind: "invalid" } | { kind: "refused"; message: string } | { kind: "unanswered" }
  >();
  const [pending, setPending] = useState(false);
  // AUTH-06 (pre-production audit): the link is redeemed when the person presses «Entra», never
  // when the page loads (a mail scanner that opens the link no longer spends it).
  const [requested, setRequested] = useState(false);

  const exchange = useCallback(
    (code: string) => {
      setRequested(true);
      setPending(true);
      setFailure(undefined);
      authClient.exchangeMagicLink(code).then(
        () => {
          window.location.assign(takeReturnPath() ?? landingPath(authClient));
        },
        async (cause: unknown) => {
          const refused = await platformOnlyMessage(cause);
          // A link the api never answered (offline, 5xx) may still be good: a retry, never «no és
          // vàlid».
          const unanswered = isApiError(cause) && (cause.status === 0 || cause.status >= 500);
          setFailure(
            refused !== undefined
              ? { kind: "refused", message: refused }
              : unanswered
                ? { kind: "unanswered" }
                : { kind: "invalid" },
          );
          setPending(false);
        },
      );
    },
    [authClient, platformOnlyMessage],
  );

  // The one-time token leaves the address before anything else; it is kept in memory only.
  useEffect(() => {
    if (started.current || token === null || token === "") return;
    started.current = true;
    window.history.replaceState(null, "", "/activacio");
  }, [token]);

  if (token === null || token === "" || failure?.kind === "invalid") {
    return (
      <main className="access-page">
        <Card className="access-card">
          <h1>{t("auth:activation.invalidTitle")}</h1>
          <p>{t("auth:activation.invalidDescription")}</p>
          <a className="ah-button ah-button--primary" href="/entrar">
            {t("auth:activation.resend")}
          </a>
        </Card>
      </main>
    );
  }
  return (
    <main className="access-page">
      <Card className="access-card">
        <h1>{t("auth:admin.title")}</h1>
        {requested ? null : (
          <>
            <p>{t("auth:activation.confirmDescription")}</p>
            <Button
              onClick={() => {
                exchange(token);
              }}
              type="button"
            >
              {t("auth:access.enter")}
            </Button>
          </>
        )}
        {pending ? <p role="status">{t("auth:activation.loading")}</p> : null}
        {failure?.kind === "refused" ? <p role="alert">{failure.message}</p> : null}
        {failure?.kind === "unanswered" ? (
          <>
            <p role="alert">{t("auth:access.serviceUnavailable")}</p>
            <Button
              disabled={pending}
              onClick={() => {
                exchange(token);
              }}
              type="button"
            >
              {t("auth:activation.retry")}
            </Button>
          </>
        ) : null}
      </Card>
    </main>
  );
}

function AccessPage({ authClient }: { authClient: AuthClient }) {
  const branding = useBranding();
  const logo = useBrandingLogo("full");
  const emailLoginEnabled = import.meta.env.VITE_EMAIL_LOGIN_ENABLED !== "false";
  const { t } = useTranslation("auth");
  const platformOnlyMessage = usePlatformOnlyMessage();
  // R-01-13: the one-time code of 03b («Obre el backoffice»), read once.
  const [handoff] = useState(() => new URLSearchParams(window.location.search).get("handoff"));
  const handoffStarted = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(() => !emailLoginEnabled);
  const [pending, setPending] = useState<"handoff" | "login" | "magic" | null>(
    handoff === null || handoff === "" ? null : "handoff",
  );
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  // E4-W18 step 2: the code or its `/me` went unanswered (5xx, offline): a retry, never «no és
  // vàlid o ha caducat».
  const [handoffUnanswered, setHandoffUnanswered] = useState(false);
  // FE-03 (pre-production audit, decision of 13 Nov 2026): the api refused the code because this
  // device already holds another account's session here, which stays; the page says why.
  const [handoffRefused, setHandoffRefused] = useState(false);

  // E11-W06 W1 (S11 R-11-11): 01 opened with `?next=` keeps it for a sign-in that leaves this
  // address (the magic link, 03b's handoff from the members' app).
  useEffect(() => {
    keepReturnPath();
  }, []);

  const enterHandoff = useCallback(() => {
    window.location.assign(takeReturnPath() ?? landingPath(authClient));
  }, [authClient]);
  const failHandoff = useCallback(
    async (cause: unknown) => {
      if (isApiError(cause, HANDOFF_SESSION_CONFLICT)) {
        setHandoffUnanswered(false);
        setHandoffRefused(true);
        setPending(null);
        return;
      }
      const transient =
        authClient.hasPendingHandoff() ||
        (isApiError(cause) && (cause.status === 0 || cause.status >= 500));
      const refused = transient ? undefined : await platformOnlyMessage(cause);
      setHandoffUnanswered(transient);
      setError(transient ? undefined : (refused ?? t("auth:admin.handoffError")));
      setPending(null);
    },
    [authClient, platformOnlyMessage, t],
  );

  useEffect(() => {
    if (handoff === null || handoff === "" || handoffStarted.current) {
      return;
    }
    handoffStarted.current = true;
    // The code is single-use: it leaves the address (and the history) before it is redeemed.
    const address = new URL(window.location.href);
    address.searchParams.delete("handoff");
    window.history.replaceState(null, "", `${address.pathname}${address.search}${address.hash}`);
    void authClient.exchangeHandoff(handoff).then(enterHandoff, failHandoff);
  }, [authClient, enterHandoff, failHandoff, handoff]);

  // The session's own restore keeps trying in the background: its answer enters as well.
  useEffect(() => {
    if (!handoffUnanswered) {
      return;
    }
    const signedIn = () => {
      if (authClient.getMe() === null) return;
      setHandoffUnanswered(false);
      setPending("handoff");
      enterHandoff();
    };
    authClient.addEventListener("signedIn", signedIn);
    // E4-W18 round 2 (review #2): a recovery that signed in before this listener was attached is
    // entered as well, so the retry card never stays over a session that is already there.
    signedIn();
    return () => {
      authClient.removeEventListener("signedIn", signedIn);
    };
  }, [authClient, enterHandoff, handoffUnanswered]);

  if (handoffRefused) {
    return (
      <main className="access-page">
        <Card className="access-card">
          <h1>{t("auth:admin.title")}</h1>
          <p role="alert">{t("auth:access.handoffOtherSession")}</p>
          <Button
            disabled={pending !== null}
            onClick={() => {
              setPending("handoff");
              // The session this device kept (its cookie, read by the usual restore).
              void authClient.restoreSession().then(
                (kept) => {
                  if (kept === null) {
                    // It ended meanwhile: 01 as usual.
                    setHandoffRefused(false);
                    setPending(null);
                    return;
                  }
                  enterHandoff();
                },
                () => {
                  setHandoffRefused(false);
                  setPending(null);
                },
              );
            }}
            type="button"
          >
            {t("auth:activation.continue")}
          </Button>
        </Card>
      </main>
    );
  }

  if (handoffUnanswered) {
    return (
      <main className="access-page">
        <Card className="access-card">
          <h1>{t("auth:admin.title")}</h1>
          <p role="alert">{t("auth:access.serviceUnavailable")}</p>
          <Button
            disabled={pending !== null}
            onClick={() => {
              setPending("handoff");
              // `/me` of a redeemed code, or the code itself when the token endpoint went unanswered.
              const retry =
                authClient.hasPendingHandoff() || handoff === null || handoff === ""
                  ? authClient.retryHandoff()
                  : authClient.exchangeHandoff(handoff);
              void retry.then(enterHandoff, failHandoff);
            }}
            type="button"
          >
            {pending === "handoff" ? t("auth:admin.handoffLoading") : t("auth:activation.retry")}
          </Button>
        </Card>
      </main>
    );
  }

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(undefined);
    setPending("login");
    try {
      await authClient.login(email, password);
      window.location.assign(takeReturnPath() ?? landingPath(authClient));
    } catch (cause) {
      setError(
        (await platformOnlyMessage(cause)) ??
          (isServiceUnavailable(cause)
            ? t("auth:access.serviceUnavailable")
            : isApiError(cause, "INVALID_CREDENTIALS")
              ? t("auth:access.invalidCredentials")
              : t("auth:access.genericError")),
      );
      setPending(null);
    }
  };

  const requestMagicLink = async () => {
    if (email.trim() === "") {
      setError(t("auth:access.emailRequired"));
      document.querySelector<HTMLInputElement>("#access-email")?.focus();
      return;
    }
    setError(undefined);
    setMessage(undefined);
    setPending("magic");
    try {
      await authClient.requestMagicLink(email, "LOGIN");
      setMessage(t("auth:access.neutralSuccess"));
    } catch (cause) {
      setError(
        t(
          isServiceUnavailable(cause)
            ? "auth:access.serviceUnavailable"
            : "auth:access.genericError",
        ),
      );
    } finally {
      setPending(null);
    }
  };

  return (
    <main className="access-page">
      <Card className="access-card">
        <div className="access-brand">
          {logo.kind === "initial" ? (
            <span aria-hidden="true" className="access-brand__initial">
              {branding.club.name.charAt(0)}
            </span>
          ) : (
            <img alt={logo.kind === "full" ? branding.club.name : ""} src={logo.src} />
          )}
          {logo.showName ? <strong>{branding.club.name}</strong> : null}
        </div>
        <h1>{t("auth:admin.title")}</h1>
        {pending === "handoff" ? <p role="status">{t("auth:admin.handoffLoading")}</p> : null}
        <form onSubmit={(event) => void submit(event)}>
          <FormField id="access-email" label={t("auth:access.emailLabel")}>
            <Input
              autoComplete="email"
              id="access-email"
              onChange={(event) => {
                setEmail(event.currentTarget.value);
              }}
              type="email"
              value={email}
            />
          </FormField>
          {emailLoginEnabled ? (
            <Button
              disabled={pending !== null}
              onClick={() => void requestMagicLink()}
              type="button"
            >
              <Icon aria-hidden="true" name="mail" />
              {t("auth:access.magicLink")}
            </Button>
          ) : null}
          {passwordVisible ? (
            <>
              <FormField id="access-password" label={t("auth:access.passwordLabel")}>
                <PasswordInput
                  autoComplete="current-password"
                  id="access-password"
                  onChange={(event) => {
                    setPassword(event.currentTarget.value);
                  }}
                  required
                  showLabel={t("common:password.show")}
                  hideLabel={t("common:password.hide")}
                  value={password}
                />
              </FormField>
              <Button disabled={pending !== null} type="submit">
                {pending === "login" ? t("auth:access.entering") : t("auth:access.enter")}
              </Button>
            </>
          ) : (
            <Button
              onClick={() => {
                setPasswordVisible(true);
              }}
              type="button"
              variant="secondary"
            >
              <Icon aria-hidden="true" name="lock" />
              {t("auth:access.passwordReveal")}
            </Button>
          )}
          {!emailLoginEnabled ? (
            <p className="auth-support">{t("auth:access.manualSupport")}</p>
          ) : null}
          {error === undefined ? null : <p role="alert">{error}</p>}
          {message === undefined ? null : <p role="status">{message}</p>}
        </form>
      </Card>
    </main>
  );
}

/**
 * The back office and the console, with AUTH-01's «Confirma que ets tu» (S01 R-01-18): the dialog
 * an export, a remittance file, a bank account or a payment provider opens when the api asks the
 * staff for a recent sign-in.
 */
export function App({ authClient }: { authClient: AuthClient }) {
  return (
    <>
      <AppRoutes authClient={authClient} />
      <RecentLoginDialog client={authClient} />
      <NewVersionOffer />
    </>
  );
}

/**
 * FE-07: «Hi ha una versió nova · Recarrega» when the host serves another build, at a safe moment
 * (no dialog or drawer open, no field being typed in, no write in flight). It never suspends the
 * back office while `common` loads: until then it shows nothing.
 */
function NewVersionOffer() {
  const { ready, t } = useTranslation("common", { useSuspense: false });
  if (!ready) return null;
  return (
    <NewVersionNotice
      busy={() => apiWritesInFlight() > 0}
      message={t("common:newVersion.message")}
      reloadLabel={t("common:newVersion.reload")}
      running={RUNNING_BUILD}
    />
  );
}

function AppRoutes({ authClient }: { authClient: AuthClient }) {
  const { i18n } = useContext(I18nContext);
  // E11-W06 W5 (CONVENCIONS_I18N §1): the signed-in account's language.
  useAccountLocale();
  // `Accept-Language` = the language the admin reads, not the browser's: the api resolves
  // texts such as `displayDescription` («D i sup.» / «D y sup.» / «D and up») from it.
  const client = useMemo(
    () =>
      createAuthenticatedApiClient(authClient, {
        baseUrl: `${window.location.origin}/api/v1`,
        getLocale: () => i18n.resolvedLanguage ?? i18n.language,
      }),
    [authClient, i18n],
  );
  const [location, setLocation] = useState(
    () => `${window.location.pathname}${window.location.search}`,
  );
  const navigate = useCallback((path: string) => {
    window.history.pushState(null, "", path);
    setLocation(path);
  }, []);
  useEffect(() => {
    const handlePopState = () => {
      setLocation(`${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);
  const requested = new URL(location, window.location.origin);
  const session = useSession();
  const platformOnly =
    session.roles.length === 0 && session.platformRoles.includes("AGILITYHUB_ADMIN");
  // A platform-only account on an unknown path is shown D19's list and the address is replaced
  // by it, so the address, the lit «Consola» entry and a reload agree (E10-W01 round 2 #6).
  const ownPath = ["/_gallery", "/acces", "/activacio", "/login", "/entrar", SUPPORT_PATH].includes(
    requested.pathname,
  );
  const strayPlatformPath =
    platformOnly && currentRoute(requested.pathname) === undefined && !ownPath;
  // E11-W02 round 2 (INC-41): a club account on an unknown path, or on a club screen its roles
  // cannot open (an INSTRUCTOR on D1), is shown its own landing instead of an empty page, and the
  // address is replaced by it, as for a platform-only account.
  const requestedRoute = currentRoute(requested.pathname);
  const strayClubPath =
    session.status === "signedIn" &&
    session.roles.length > 0 &&
    !ownPath &&
    (requestedRoute === undefined ||
      (requestedRoute.platformOnly !== true &&
        !(requestedRoute.roles ?? ["ADMIN"]).some((role) => session.roles.includes(role))));
  const strayTarget = strayPlatformPath
    ? "/consola/clubs"
    : strayClubPath
      ? clubLandingPath(session.roles)
      : undefined;
  const url = strayTarget === undefined ? requested : new URL(strayTarget, window.location.origin);
  const pathname = url.pathname;
  useEffect(() => {
    if (strayTarget !== undefined) window.history.replaceState(null, "", strayTarget);
  }, [strayTarget]);

  if (import.meta.env.DEV && Gallery !== undefined && pathname === "/_gallery") {
    return (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    );
  }
  if (pathname === "/acces") {
    window.location.replace("/entrar");
    return null;
  }
  if (pathname === "/login" || pathname === "/entrar") {
    return <AccessPage authClient={authClient} />;
  }
  if (pathname === "/activacio") {
    return <ActivationPage authClient={authClient} />;
  }
  // S17 R-17-10: the tab «Entra com a administrador del club» opened, before any session.
  if (pathname === SUPPORT_PATH) {
    return <SupportEntryPage authClient={authClient} />;
  }
  // The back office holds no member impersonation (`handoffSessions: "account"`): a tab session
  // that ended is a support access that expired or that the club's ADMIN ended.
  if (session.status === "impersonationExpired") {
    return <SupportEndedPage />;
  }

  // An unknown path lands where the account belongs: D1, or D19 for a platform-only account.
  const route = currentRoute(pathname) ?? currentRoute(platformOnly ? "/consola" : "/tauler");
  return route === undefined ? null : (
    <OnboardingExperience authClient={authClient} presentation="modal">
      <ExportJobsProvider client={client}>
        <AdminShell
          authClient={authClient}
          client={client}
          onNavigate={navigate}
          pathname={pathname}
        >
          {/* E11-W05 step 5 (a): a screen that fails to draw shows the UI kit's error state
              inside the shell, never a blank app, as in the members' app; the next address
              draws its screen (`resetKey`, no remount of a healthy screen). */}
          <ChunkBoundary resetKey={pathname}>
            {gatedRoute(route, routeContent(route, client, navigate, pathname, url.search))}
          </ChunkBoundary>
        </AdminShell>
      </ExportJobsProvider>
    </OnboardingExperience>
  );
}
