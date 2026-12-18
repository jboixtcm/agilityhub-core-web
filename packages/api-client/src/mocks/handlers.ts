import { delay, http, HttpResponse } from "msw";

import type { components } from "../generated/schema";
import type { ListItemWith } from "../list-fields";

import { activityExportRows, activityHandlers, registrationExportRows } from "./activity-handlers";
import { adminMemberActionHandlers, familyGroupHandlers } from "./admin-member-actions";
import { attendanceHandlers, resetAttendanceMockState } from "./attendance-handlers";
import {
  backofficeHandlers,
  JOBS_MOCK_NOW,
  refuse,
  resetBackofficeMockState,
  trainingBookingExportRows,
} from "./backoffice-handlers";
import {
  accountingRows,
  billingExportRefusal,
  billingHandlers,
  invoiceExportRows,
  resetBillingMockState,
} from "./billing-handlers";
import { bookingHandlers, bookingState, resetBookingMockState } from "./booking-handlers";
import { calendarHandlers } from "./calendar-handlers";
import { competitionHandlers } from "./competition-handlers";
import {
  consoleHandlers,
  isSupportToken,
  resetConsoleMockState,
  supportAuditEntries,
  supportExpiry,
} from "./console-handlers";
import { courseHandlers, resetCourseKeys } from "./course-handlers";
import { dayGridHandlers } from "./day-grid-handlers";
import { activityState, resetActivityState } from "./fixtures/activities";
import { AGENDA_MOCK_NOW, AGENDA_SELECTED_CLASS_ID } from "./fixtures/agenda";
import { ATTENDANCE_MOCK_NOW } from "./fixtures/attendance";
import auditEntriesFixture from "./fixtures/audit-entries.json";
import { BILLING_MOCK_NOW, billingState, isPeriod } from "./fixtures/billing";
import {
  catalogState,
  type Administrator,
  type ClubPage,
  type FaqEntry,
  type Instructor,
  type Level,
  type Plan,
  type Price,
  type Ring,
  resetCatalogState,
} from "./fixtures/catalogs";
import {
  censusRecordState,
  censusDogs,
  censusLevels,
  censusMemberFirstNames,
  censusMembers,
  ERASED_MEMBER_ID,
  erasedMemberOverview,
  initialSavedViews,
  resetCensusRecordState,
  type DogListItem,
  type DogDetail,
  type MemberListItem,
  type SavedView,
} from "./fixtures/census";
import { CONSOLE_CLUB_IDS, consoleState } from "./fixtures/console";
import {
  COURSE_IDS,
  courseState,
  dismantleForInactiveRing,
  PLACEMENT_IDS,
  resetCourseState,
  SETUP_IDS,
} from "./fixtures/courses";
import dashboardFixture from "./fixtures/dashboard.json";
import exportJobsFixture from "./fixtures/export-jobs.json";
import { INBOX_ALL_READ_AT } from "./fixtures/followup";
import {
  dogDocumentTypesCatalog,
  meDogDocumentTypes,
  meDogsFixture,
  meProfileFixture,
  postalTownFixtures,
  type MeDog,
  type MeDogs,
  type MeProfile,
} from "./fixtures/member-self-service";
import { findTemplate, messagingState } from "./fixtures/messaging";
import { NOTIFICATIONS_MOCK_NOW, UNSUBSCRIBE_TOKENS } from "./fixtures/notifications";
import {
  billingDayState,
  findParameter,
  replaceParameter,
  resetSettingsState,
  settingsState,
} from "./fixtures/settings";
import {
  SIGNUP_MOCK_TODAY,
  signupConfig,
  signupMemberFixture,
  signupPaymentLabel,
  signupResultUpfront,
  signupTownFixtures,
  type MemberDogSignupRequest,
  type SignupRequest,
} from "./fixtures/signup";
import {
  addDogPendingSignup,
  addDogSignupReview,
  derivedSignupReview,
  documentKeys,
  dogReadmissionChanges,
  patchSignupDogDocuments,
  readmissionChanges,
  readmissionValues,
  type SignupReviewVariant,
  signupReviewBaseline,
  signupReviewDryRun,
  signupReviewHasCollectedPayment,
  signupReviewNeedsInvoiceDate,
  signupReviewPaymentMethods,
  signupDogDocuments,
  signupReviewVariant,
  signupViewWarnings,
  storeSignupDogDocuments,
  withReadmissionValues,
} from "./fixtures/signup-review";
import {
  cancelRingTrainings,
  liveRingTrainings,
  TRAINING_MOCK_NOW,
  trainingState,
} from "./fixtures/training";
import {
  followupHandlers,
  resetFollowupMockState,
  updateFollowupNoteMock,
} from "./followup-handlers";
import {
  exportFileName,
  exportFileResponse,
  exportFormat,
  exportQueued,
  mockExportBody,
} from "./list-exports";
import {
  AUDIT_LIST_FIELDS,
  DOG_LIST_FIELDS,
  fieldsProjection,
  MEMBER_LIST_FIELDS,
} from "./list-fields";
import {
  lifecycleMemberOverview,
  memberBillingHandlers,
  resetMemberBillingState,
} from "./member-billing-handlers";
import {
  messagingHandlers,
  notificationExportRows,
  resetMessagingMockState,
} from "./messaging-handlers";
import {
  notificationHandlers,
  reminderOptions,
  resetNotificationMockState,
} from "./notification-handlers";
import { planningHandlers, planningState, resetPlanningState } from "./planning-handlers";
import { readmissionPendingRefusal } from "./readmission-pending";
import {
  callerClubOwnsTheWorld,
  currentMockScenario,
  currentMockScenarioName,
  mockScenario,
  type MockScenario,
  type MockScenarioDefinition,
  supportMe,
} from "./scenarios";
import { resetTrainingMockState, trainingHandlers } from "./training-handlers";

type ApiErrorResponse = components["schemas"]["ApiError"];
type MagicLinkRequest = components["schemas"]["MagicLinkRequest"];
type UpdateMeRequest = components["schemas"]["AccountPatchRequest"];
type UpdatePasswordRequest = components["schemas"]["PasswordRequest"];
type UpdateProfileRequest = components["schemas"]["ProfileRequest"];
type OnboardingRequest = components["schemas"]["OnboardingRequest"];
type OnboardingState = components["schemas"]["OnboardingState"];
type ListFilter = components["schemas"]["Filter"] & { value: string };
type SavedViewCreate = components["schemas"]["SavedViewCreate"];
type SavedViewUpdate = components["schemas"]["SavedViewUpdate"];
type MemberPatchRequest = components["schemas"]["MemberPatch"];
type PaymentMethodRequest = components["schemas"]["PaymentMethodPatch"];
type BookingBlockRequest = components["schemas"]["BookingBlockRequest"];
type RolesRequest = components["schemas"]["RolesRequest"];
type NotificationPreferences = components["schemas"]["NotificationPreferences"];
type NotificationPreferencesPatch = components["schemas"]["NotificationPreferencesRequest"];
type DogPatchRequest = components["schemas"]["DogPatch"];
type DogLevelRequest = components["schemas"]["DogLevelRequest"];
type FreeTrainingRequest = components["schemas"]["FreeTrainingRequest"];
type DogTransferRequest = components["schemas"]["DogTransferRequest"];
type PhotoRequest = components["schemas"]["FileKeyRequest"];
type DogDocumentUploadRequest = components["schemas"]["DogDocumentRequest"];
type DogDocumentReminderRequest = components["schemas"]["DocumentReminderRequest"];
type AttachmentUploadRequest = components["schemas"]["UploadRequest"];
type InstructorNoteRequest = components["schemas"]["InstructorNoteRequest"];
type MeProfilePatch = components["schemas"]["MeProfilePatch"];
type ClubSettings = components["schemas"]["ClubSettings"];
type Parameter = components["schemas"]["Parameter"];
type ParameterUpdate = components["schemas"]["ParameterUpdate"];
type OpeningHoursUpdate = components["schemas"]["OpeningHoursUpdate"];
type HolidaysUpdate = components["schemas"]["HolidaysUpdate"];
type ModuleUpdate = components["schemas"]["ModuleUpdate"];
type AdministratorCreate = components["schemas"]["AdministratorCreate"];
type AdministratorPatch = components["schemas"]["AdministratorPatch"];
type ClubPageCreate = components["schemas"]["ClubPageCreate"];
type ClubPagePatch = components["schemas"]["ClubPagePatch"];
type FaqCreate = components["schemas"]["FaqCreate"];
type FaqOrder = components["schemas"]["FaqOrder"];
type FaqPatch = components["schemas"]["FaqPatch"];
type InstructorCreate = components["schemas"]["InstructorCreate"];
type InstructorPatch = components["schemas"]["InstructorPatch"];
type LevelCreate = components["schemas"]["LevelCreate"];
type LevelOrder = components["schemas"]["LevelOrder"];
type LevelPatch = components["schemas"]["LevelPatch"];
type PlanCreate = components["schemas"]["PlanCreate"];
type PlanPatch = components["schemas"]["PlanPatch"];
type PriceCreate = components["schemas"]["PriceCreate"];
type RingCreate = components["schemas"]["RingCreate"];
type RingOrder = components["schemas"]["RingOrder"];
type RingPatch = components["schemas"]["RingPatch"];
type AuditEntry = components["schemas"]["AuditEntry"];
/** An audit row as the mock stores it: the whole item the api sends without `fields`. */
type AuditEntryListItem = ListItemWith<
  components["schemas"]["AuditEntryListItem"],
  "action" | "actorRole" | "at" | "changes" | "entityId" | "entityType" | "origin"
>;
type AuditListResponse = components["schemas"]["ListPageAuditEntryListItem"];
type ExportJob = components["schemas"]["ExportJob"];
type ErasureInput = components["schemas"]["ErasureInput"];
type ErasureRequest = components["schemas"]["ErasureRequest"];
type SignupIdentityCheckRequest = components["schemas"]["IdentityCheckRequest"];
type SignupUploadRequest = components["schemas"]["UploadUrlRequest"];
type SignupFamilyLookupRequest = components["schemas"]["FamilyGroupLookupRequest"];
type CheckoutSessionRequest = components["schemas"]["CheckoutSessionRequest"];
type Dashboard = components["schemas"]["Dashboard"];
type DashboardCounters = components["schemas"]["DashboardCounters"];
type MemberSignupView = components["schemas"]["MemberSignupView"];
type RejectionRequest = components["schemas"]["RejectionRequest"];
type ValidationRequest = components["schemas"]["ValidationRequest"];

type NullableDashboard = Omit<
  Dashboard,
  "dogsByLevel" | "kpis" | "pendingSignups" | "riskReview"
> & {
  dogsByLevel: Dashboard["dogsByLevel"] | null;
  kpis: Omit<
    Dashboard["kpis"],
    "activeMembers" | "classOccupancy" | "pendingSignups" | "trainingBookings"
  > & {
    activeMembers: Dashboard["kpis"]["activeMembers"] | null;
    classOccupancy: Dashboard["kpis"]["classOccupancy"] | null;
    pendingSignups: Dashboard["kpis"]["pendingSignups"] | null;
    trainingBookings: Dashboard["kpis"]["trainingBookings"] | null;
  };
  pendingSignups: Dashboard["pendingSignups"] | null;
  riskReview: Dashboard["riskReview"] | null;
};

const initialDashboard = dashboardFixture as NullableDashboard;
let dashboardState = structuredClone(initialDashboard);
let signupReviewWorld:
  { variant: SignupReviewVariant | undefined; view: MemberSignupView } | undefined;
// Members whose signup was validated or rejected: `GET /members/{id}/signup` answers NOT_PENDING.
const resolvedSignups = new Set<string>();
// Signup file keys removed through `DELETE /dogs/{id}/documents/{docId}/files/{fileId}`: a D2
// `PATCH /dogs/{id}` that sends one back answers 400 FILE_NOT_FOUND (api E5-T19/E5-T21).
const removedSignupFileKeys = new Set<string>();
type SignupDogView = MemberSignupView["dogs"][number];
function signupDogBirthDate(dog: SignupDogView): string {
  return dog.birthDate ?? `${dog.birthMonth}-01`;
}

/** The D2 view of the Marta Roca signup for the current scenario's variant, with its edits. */
function currentSignupReview(): MemberSignupView {
  const variant = currentMockScenario().signupReview;
  const world = signupReviewWorld;
  if (world !== undefined && world.variant === variant) return world.view;
  const view =
    variant === "addDog"
      ? addDogSignupReview(signupReviewBaseline)
      : signupReviewVariant(signupReviewBaseline, variant);
  signupReviewWorld = { variant, view };
  return view;
}

function resetDashboardMockState(): void {
  dashboardState = structuredClone(initialDashboard);
  signupReviewWorld = undefined;
  resolvedSignups.clear();
  removedSignupFileKeys.clear();
}

/**
 * The reused dog of a pending readmission (R-04-06, E38): its record is frozen until the
 * validation or the rejection, so the routes that would write it answer 409 INVALID_STATE with
 * `details.reason = READMISSION_PENDING`. `undefined` for any other dog.
 */
function frozenReadmissionDog(dogId: string): Response | undefined {
  const dog = currentSignupReview().dogs.find((candidate) => candidate.id === dogId);
  if (dog?.readmission == null) return undefined;
  return HttpResponse.json<ApiErrorResponse>(
    {
      code: "INVALID_STATE",
      details: { reason: "READMISSION_PENDING" },
      message: "Invalid state",
      traceId: "mock-trace-id",
    },
    { status: 409 },
  );
}

/** A decided signup leaves D1 and the menu count at once (R-14-01; api E3-T08). */
function resolveSignup(memberId: string): void {
  resolvedSignups.add(memberId);
  const pendingSignups = dashboardState.pendingSignups;
  if (pendingSignups === null) return;
  pendingSignups.items = pendingSignups.items.filter((item) => item.memberId !== memberId);
  pendingSignups.count = pendingSignups.items.length;
  if (dashboardState.kpis.pendingSignups !== null) {
    dashboardState.kpis.pendingSignups.value = pendingSignups.count;
  }
}

/** The api's `409 INVALID_STATE` with its `details.reason` (S04 §6). */
function invalidState(reason: string) {
  return HttpResponse.json<ApiErrorResponse>(
    {
      code: "INVALID_STATE",
      details: { reason },
      message: "Invalid state",
      traceId: "mock-trace-id",
    },
    { status: 409 },
  );
}

function pageText(source: Record<string, string>, locale: string): string {
  const normalized = locale.split("-")[0] ?? locale;
  return source[normalized] ?? source.ca ?? Object.values(source)[0] ?? "";
}

function invalidClubPageBody(body: Record<string, string> | undefined) {
  if (body === undefined) return undefined;
  const entry = Object.entries(body).find(
    ([, value]) => value.length > 20_000 || /<[^>]+>|!\[[^\]]*\]\([^)]+\)/u.test(value),
  );
  return entry === undefined ? undefined : `body.${entry[0]}`;
}

const savedViews: SavedView[] = initialSavedViews.map((view) => ({
  ...view,
  columns: [...view.columns],
  filters: view.filters.map((filter) => ({ ...filter })),
  sort: [...view.sort],
}));
const auditEntries = structuredClone(auditEntriesFixture) as AuditEntryListItem[];
const initialExportJobs = structuredClone(exportJobsFixture) as ExportJob[];
let exportJobsState = structuredClone(initialExportJobs);
let exportPolls = 0;
const exportDetailPolls = new Map<string, number>();
// Rows of each queued list export, reported once the worker marks it READY.
const queuedExportRows = new Map<string, number>();
const requestedMemberDataExports = new Set<string>();
// The account that asked for each member-data package: only that caller reads it (S14 §6).
const exportJobOwners = new Map<string, string>();
const memberErasureRequests = new Map<string, ErasureRequest>();

let memberDogsState: MeDogs = structuredClone(meDogsFixture);
let memberProfileState: MeProfile = structuredClone(meProfileFixture);
let activeOnboardingScenario: MockScenarioDefinition | undefined;
let activeOnboardingScenarioName: MockScenario | undefined;
const completedOnboardingState: OnboardingState = {
  fields: [],
  pending: false,
  postponeRemaining: 0,
  requiredConsent: null,
};
let onboardingState: OnboardingState = completedOnboardingState;
let outdatedConsentReturned = false;

function onboardingStorageKey(name: MockScenario): string {
  return `agilityhub.mockOnboarding:${name}`;
}

function mockStorage(): Storage | undefined {
  const storage: unknown = Reflect.get(globalThis, "localStorage");
  return typeof storage === "object" && storage !== null ? (storage as Storage) : undefined;
}

function readStoredOnboarding(name: MockScenario): OnboardingState | undefined {
  try {
    const serialized = mockStorage()?.getItem(onboardingStorageKey(name));
    return serialized === null || serialized === undefined
      ? undefined
      : (JSON.parse(serialized) as OnboardingState);
  } catch {
    return undefined;
  }
}

function persistOnboarding(state: OnboardingState): void {
  if (activeOnboardingScenarioName === undefined) {
    return;
  }
  try {
    mockStorage()?.setItem(
      onboardingStorageKey(activeOnboardingScenarioName),
      JSON.stringify(state),
    );
  } catch {
    // Node tests and privacy-restricted browsers can run without persistent mock state.
  }
}

function currentOnboardingState(): OnboardingState {
  const scenario = currentMockScenario();
  if (scenario !== activeOnboardingScenario) {
    const scenarioName = currentMockScenarioName();
    activeOnboardingScenario = scenario;
    activeOnboardingScenarioName = scenarioName;
    onboardingState =
      readStoredOnboarding(scenarioName) ??
      structuredClone(scenario.onboarding ?? completedOnboardingState);
    outdatedConsentReturned = onboardingState.requiredConsent?.version === "2026-09-02";
  }
  return onboardingState;
}

function resetOnboardingMockState(): void {
  for (const scenario of [
    "onboarding",
    "onboardingAdmin",
    "policyReconsent",
    "policyReconsentOutdated",
  ] as const satisfies readonly MockScenario[]) {
    try {
      mockStorage()?.removeItem(onboardingStorageKey(scenario));
    } catch {
      // Node tests can run without local storage.
    }
  }
  activeOnboardingScenario = undefined;
  activeOnboardingScenarioName = undefined;
  onboardingState = completedOnboardingState;
  outdatedConsentReturned = false;
}

function resetMemberSelfServiceState(): void {
  memberDogsState = structuredClone(meDogsFixture);
  memberProfileState = structuredClone(meProfileFixture);
}

function resetAuditMockState(): void {
  exportJobsState = structuredClone(initialExportJobs);
  exportPolls = 0;
  exportDetailPolls.clear();
  queuedExportRows.clear();
  requestedMemberDataExports.clear();
  exportJobOwners.clear();
  memberErasureRequests.clear();
}

function changedParameter(current: Parameter, value: unknown, reason?: string): Parameter {
  const changedAt = "2026-09-09T17:00:00Z";
  return {
    ...current,
    history: [
      ...current.history,
      {
        changedAt,
        changedByAccountId: "00000000-0000-4000-8000-000000000001",
        ...(reason === undefined || reason === "" ? {} : { reason }),
        value: structuredClone(value),
      },
    ],
    isOverride: true,
    lastChange: { action: current.key, actorName: "Jordi", at: changedAt },
    value: structuredClone(value),
    version: current.version + 1,
  };
}

function visibleParameters(): components["schemas"]["Parameters"] {
  const modules = currentMockScenario().branding.modules;
  return {
    ...settingsState.parameters,
    blocks: settingsState.parameters.blocks
      .map((block) => ({
        ...block,
        rows: block.rows.filter(
          (item) => item.module === undefined || modules.includes(item.module),
        ),
      }))
      .filter((block) => block.rows.length > 0),
  };
}

const memberFilterLabels: Readonly<Record<string, string>> = {
  birthDate: "Data de naixement",
  bookingBlocked: "Reserves bloquejades",
  city: "Població",
  displayStatus: "Estat",
  dogLevelId: "Nivell del gos",
  dogName: "Gos",
  familyGroupId: "Grup familiar",
  freeTrainingAllowed: "Entrenament lliure",
  fullName: "Abonat",
  gender: "Gènere",
  hasPendingDocuments: "Documents pendents",
  hasPendingRequest: "Sol·licitud pendent",
  id: "Abonat",
  imageRightsGranted: "Drets d'imatge",
  joinedAt: "Data d'alta",
  lastName: "Cognoms",
  leaveDate: "Data de baixa",
  leaveSource: "Origen de la baixa",
  inactivityUntil: "Inactiva fins",
  memberNumber: "Número",
  nextInvoiceDate: "Proper rebut",
  paymentMethodType: "Pagament",
  planId: "Modalitat",
  postalCode: "CP",
  priceId: "Tarifa",
  roles: "Rols",
  status: "Estat",
};

const dogFilterLabels: Readonly<Record<string, string>> = {
  birthDate: "Data de naixement",
  breed: "Raça",
  chip: "Xip",
  freeTrainingAllowed: "Entrenament lliure",
  handlerName: "Guia",
  hasLicense: "Llicència",
  hasPendingDocuments: "Documents pendents",
  id: "Gos",
  levelAssignedAt: "Al nivell des de",
  levelId: "Nivell",
  licenseOrganisation: "Organisme de llicència",
  memberId: "Abonat",
  name: "Gos",
  ownerName: "Abonat",
  registeredAt: "Data d'alta",
  sex: "Sexe",
  status: "Estat",
};

const auditFilterLabels: Readonly<Record<string, string>> = {
  action: "Acció",
  actorAccountId: "Actor",
  actorRole: "Rol de l'actor",
  at: "Data",
  entityId: "Identificador de l'entitat",
  entityType: "Tipus d'entitat",
  impersonatedMemberId: "Abonat suplantat",
  memberId: "Abonat",
  origin: "Origen",
};

function parseFilters(url: URL): ListFilter[] | undefined {
  const filters: ListFilter[] = [];
  for (const serialized of url.searchParams.getAll("filter")) {
    const first = serialized.indexOf(":");
    const second = serialized.indexOf(":", first + 1);
    const op = serialized.slice(first + 1, second);
    if (
      first <= 0 ||
      second <= first + 1 ||
      ![
        "between",
        "contains",
        "eq",
        "exists",
        "gt",
        "gte",
        "in",
        "lt",
        "lte",
        "ne",
        "nin",
        "startsWith",
      ].includes(op)
    ) {
      return undefined;
    }
    filters.push({
      field: serialized.slice(0, first),
      op: op as ListFilter["op"],
      value: serialized.slice(second + 1),
    });
  }
  return filters;
}

function normalized(value: string): string {
  return value
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase();
}

/** An ISO instant, with or without milliseconds (`2026-10-02T21:59:59.999Z`). */
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/u;

function compareValue(left: string, right: string): number {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber;
  }
  // Instants compare as instants, as the api does: «…59Z» is after «…58.999Z» (E11-W05 step 5 (e)).
  if (INSTANT.test(left) && INSTANT.test(right)) return Date.parse(left) - Date.parse(right);
  return left.localeCompare(right);
}

function matchesValues(values: readonly string[], filter: ListFilter): boolean {
  const target = filter.value;
  const targets = target.split(",");
  switch (filter.op) {
    case "eq":
      return values.some((value) => value === target);
    case "ne":
      return values.every((value) => value !== target);
    case "in":
      return values.some((value) => targets.includes(value));
    case "nin":
      return values.every((value) => !targets.includes(value));
    case "contains":
      return values.some((value) => normalized(value).includes(normalized(target)));
    case "startsWith":
      return values.some((value) => normalized(value).startsWith(normalized(target)));
    case "exists":
      return target === "true" ? values.some((value) => value !== "") : values.length === 0;
    case "lt":
      return values.some((value) => compareValue(value, target) < 0);
    case "lte":
      return values.some((value) => compareValue(value, target) <= 0);
    case "gt":
      return values.some((value) => compareValue(value, target) > 0);
    case "gte":
      return values.some((value) => compareValue(value, target) >= 0);
    case "between": {
      const [start, end] = targets;
      return (
        start !== undefined &&
        end !== undefined &&
        values.some((value) => compareValue(value, start) >= 0 && compareValue(value, end) <= 0)
      );
    }
  }
  return false;
}

function memberValues(item: MemberListItem, field: string): string[] | undefined {
  switch (field) {
    case "birthDate":
      return item.birthDate === undefined ? [] : [item.birthDate];
    case "bookingBlocked":
      return [String(item.bookingBlocked)];
    case "city":
      return item.city === undefined ? [] : [item.city];
    case "displayStatus":
      return [item.displayStatus.kind];
    case "dogLevelId":
      return item.dogs.flatMap((dog) => (dog.level === undefined ? [] : [dog.level.id]));
    case "dogName":
      return item.dogs.map((dog) => dog.name);
    case "familyGroupId":
      return item.familyGroup === undefined ? [] : [item.familyGroup.id];
    case "freeTrainingAllowed":
      return [String(item.freeTraining)];
    case "fullName":
      return [item.fullName];
    case "gender":
      return item.gender === undefined ? [] : [item.gender];
    case "hasPendingDocuments":
      return [String((item.pendingDocuments?.length ?? 0) > 0)];
    case "hasPendingRequest":
      return [String(item.id === "member-laura" || item.id === "member-montse")];
    case "id":
      return [item.id];
    case "imageRightsGranted":
      return [String(item.imageRights?.granted ?? false)];
    case "joinedAt":
      return item.joinedAt === undefined ? [] : [item.joinedAt];
    case "lastName":
      return [item.fullName.split(" ").slice(1).join(" ")];
    case "leaveDate":
      return item.leaveDate === undefined ? [] : [item.leaveDate];
    case "leaveSource":
      return item.leaveSource == null ? [] : [item.leaveSource];
    case "inactivityUntil":
      return item.inactivityUntil == null ? [] : [item.inactivityUntil];
    case "memberNumber":
      return item.memberNumber === undefined ? [] : [String(item.memberNumber)];
    case "nextInvoiceDate":
      return item.nextInvoiceDate === undefined ? [] : [item.nextInvoiceDate];
    case "paymentMethodType":
      return item.paymentMethod === undefined ? [] : [item.paymentMethod.type];
    case "planId":
      return item.plan === undefined ? [] : [item.plan.id];
    case "postalCode":
      return item.postalCode === undefined ? [] : [item.postalCode];
    case "priceId":
      return [];
    case "roles":
      return item.roles ?? [];
    case "status":
      return [item.displayStatus.kind === "LEFT" ? "LEFT" : "ACTIVE"];
    default:
      return undefined;
  }
}

function dogValues(item: DogListItem, field: string): string[] | undefined {
  switch (field) {
    case "birthDate":
      return [];
    case "breed":
      return [item.breed];
    case "chip":
      return item.chip === undefined ? [] : [item.chip];
    case "freeTrainingAllowed":
      return [String(item.freeTraining?.allowed ?? false)];
    case "handlerName":
      return item.handlerName === undefined ? [] : [item.handlerName];
    case "hasLicense":
      return [String(item.licenses.length > 0)];
    case "hasPendingDocuments":
      return [String(item.pendingDocuments.length > 0)];
    case "id":
      return [item.id];
    case "levelAssignedAt":
      return item.levelAssignedAt === undefined ? [] : [item.levelAssignedAt];
    case "levelId":
      return item.level === undefined ? [] : [item.level.id];
    case "licenseOrganisation":
      return item.licenses.map((license) => license.organisation);
    case "memberId":
      return [item.owner.id];
    case "name":
      return [item.name];
    case "ownerName":
      return [item.owner.fullName];
    case "registeredAt":
      return [item.registeredAt];
    case "sex":
      return [item.sex];
    case "status":
      return [item.displayStatus.kind === "INACTIVE" ? "INACTIVE" : "ACTIVE"];
    default:
      return undefined;
  }
}

function auditValues(item: AuditEntryListItem, field: string): string[] | undefined {
  switch (field) {
    case "action":
      return [item.action];
    case "actorAccountId":
      return item.actorAccountId === undefined ? [] : [item.actorAccountId];
    case "actorRole":
      return [item.actorRole];
    case "at":
      return [item.at];
    case "entityId":
      return [item.entityId];
    case "entityType":
      return [item.entityType];
    case "impersonatedMemberId":
      return item.impersonatedMemberId === undefined ? [] : [item.impersonatedMemberId];
    case "memberId":
      return item.memberId === undefined ? [] : [item.memberId];
    case "origin":
      return [item.origin];
    default:
      return undefined;
  }
}

function auditPage(
  request: Request,
  source: readonly AuditEntryListItem[],
): AuditListResponse | undefined {
  const url = new URL(request.url);
  const filters = parseFilters(url);
  const projection = fieldsProjection<AuditEntryListItem>(url, AUDIT_LIST_FIELDS, ["id"]);
  if (
    filters === undefined ||
    projection === undefined ||
    filters.some((filter) => auditFilterLabels[filter.field] === undefined)
  ) {
    return undefined;
  }
  const query = normalized(url.searchParams.get("q") ?? "");
  const searched =
    query === ""
      ? [...source]
      : source.filter((entry) =>
          [entry.action, entry.actorName ?? "", entry.entityLabel ?? "", entry.entityType].some(
            (value) => normalized(value).includes(query),
          ),
        );
  const filtered = filterItems(searched, filters, auditValues);
  if (filtered === undefined) return undefined;
  const direction = url.searchParams.getAll("sort")[0]?.endsWith(",asc") === true ? 1 : -1;
  const sorted = [...filtered].sort((left, right) => left.at.localeCompare(right.at) * direction);
  const { page, size } = pagination(url);
  const items = sorted.slice(page * size, (page + 1) * size);
  return {
    appliedFilters: filters,
    items: projection === null ? items : items.map(projection),
    page,
    size,
    totalItems: sorted.length,
    totalPages: Math.ceil(sorted.length / size),
  };
}

function filterItems<Item>(
  items: readonly Item[],
  filters: readonly ListFilter[],
  values: (item: Item, field: string) => string[] | undefined,
): Item[] | undefined {
  const first = items[0];
  if (first !== undefined && filters.some((filter) => values(first, filter.field) === undefined)) {
    return undefined;
  }
  return items.filter((item) =>
    filters.every((filter) => matchesValues(values(item, filter.field) ?? [], filter)),
  );
}

/**
 * The members an announcement reaches (S11 R-11-13): the selection's existing members, or the
 * members `GET /members` lists for the same filters and `q` (any status the list shows); `undefined`
 * for a filter the list does not take (400 INVALID_FILTER).
 */
function announcementRecipients(
  recipients: components["schemas"]["AnnouncementRecipients"],
): string[] | undefined {
  if (recipients.memberIds != null) {
    const ids = new Set(recipients.memberIds);
    return censusMembers.filter((member) => ids.has(member.id)).map((member) => member.id);
  }
  const url = new URL("https://mock.example.test/api/v1/members");
  for (const filter of recipients.filters ?? []) url.searchParams.append("filter", filter);
  const filters = parseFilters(url);
  if (
    filters === undefined ||
    filters.some((filter) => memberFilterLabels[filter.field] === undefined)
  ) {
    return undefined;
  }
  const searched = filterMembersBySearch(censusMembers, recipients.q ?? "");
  return filterItems(searched, filters, memberValues)?.map((member) => member.id);
}

function filterMembersBySearch(items: readonly MemberListItem[], query: string): MemberListItem[] {
  const target = normalized(query);
  if (target === "") {
    return [...items];
  }
  return items.filter((item) =>
    [
      item.fullName,
      item.idDocument ?? "",
      ...(item.contact?.emails.map((entry) => entry.email) ?? []),
      ...(item.contact?.phones.map((entry) => `${entry.prefix}${entry.number}`) ?? []),
      ...item.dogs.map((dog) => dog.name),
    ].some((value) => normalized(value).includes(target)),
  );
}

function filterDogsBySearch(items: readonly DogListItem[], query: string): DogListItem[] {
  const target = normalized(query);
  if (target === "") {
    return [...items];
  }
  return items.filter((item) =>
    [item.name, item.owner.fullName, item.handlerName ?? "", item.chip ?? ""].some((value) =>
      normalized(value).includes(target),
    ),
  );
}

function labelForValue<Item>(
  items: readonly Item[],
  field: string,
  value: string,
  values: (item: Item, field: string) => string[] | undefined,
): string {
  if (value === "true") {
    return "Sí";
  }
  if (value === "false") {
    return "No";
  }
  const member = items.find((item) => values(item, field)?.includes(value));
  if (member !== undefined && field === "planId") {
    return (member as unknown as MemberListItem).plan?.name ?? value;
  }
  if (member !== undefined && field === "levelId") {
    return (member as unknown as DogListItem).level?.name ?? value;
  }
  return value;
}

function facetValues<Item>(
  items: readonly Item[],
  field: string,
  values: (item: Item, field: string) => string[] | undefined,
) {
  const counts = new Map<string, number>();
  items.forEach((item) => {
    values(item, field)?.forEach((value) => {
      if (value !== "") {
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    });
  });
  return [...counts.entries()]
    .map(([value, count]) => ({ count, label: labelForValue(items, field, value, values), value }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

function sortMembers(items: MemberListItem[], values: readonly string[]): MemberListItem[] {
  const sort = values[0]?.split(",");
  const field = sort?.[0] ?? "";
  const direction = sort?.[1] === "desc" ? -1 : 1;
  const getters: Readonly<Record<string, (item: MemberListItem) => string | number>> = {
    city: (item) => item.city ?? "",
    firstName: (item) => item.fullName.split(" ")[0] ?? "",
    joinedAt: (item) => item.joinedAt ?? "",
    lastName: (item) => item.fullName.split(" ").slice(1).join(" "),
    leaveDate: (item) => item.leaveDate ?? "",
    memberNumber: (item) => item.memberNumber ?? 0,
    nextInvoiceDate: (item) => item.nextInvoiceDate ?? "",
  };
  const getter = getters[field];
  return getter === undefined
    ? items
    : [...items].sort(
        (left, right) =>
          String(getter(left)).localeCompare(String(getter(right)), undefined, { numeric: true }) *
          direction,
      );
}

function sortDogs(items: DogListItem[], values: readonly string[]): DogListItem[] {
  const sort = values[0]?.split(",");
  const field = sort?.[0] ?? "";
  const direction = sort?.[1] === "desc" ? -1 : 1;
  const getters: Readonly<Record<string, (item: DogListItem) => string | number>> = {
    breed: (item) => item.breed,
    levelAssignedAt: (item) => item.levelAssignedAt ?? "",
    levelOrder: (item) => item.level?.code ?? "",
    name: (item) => item.name,
    ownerLastName: (item) => item.owner.fullName.split(" ").slice(1).join(" "),
    registeredAt: (item) => item.registeredAt,
  };
  const getter = getters[field];
  return getter === undefined
    ? items
    : [...items].sort(
        (left, right) =>
          String(getter(left)).localeCompare(String(getter(right)), undefined, { numeric: true }) *
          direction,
      );
}

function appliedFilters(
  filters: readonly ListFilter[],
  labels: Readonly<Record<string, string>>,
  valueLabel: (filter: ListFilter) => string,
) {
  return filters.map((filter) => ({
    ...filter,
    label: labels[filter.field] ?? filter.field,
    valueLabel: valueLabel(filter),
  }));
}

function pagination(url: URL) {
  const requestedSize = Number(url.searchParams.get("size") ?? 50);
  const size = [20, 50, 200, 1000].includes(requestedSize) ? requestedSize : 50;
  const requestedPage = Number(url.searchParams.get("page") ?? 0);
  const page = Number.isInteger(requestedPage) && requestedPage >= 0 ? requestedPage : 0;
  return { page, size };
}

/** `clubPagesUnavailable` (E11-W06 W8): the browser's mark that the api answers again. */
const MOCK_CLUB_PAGES_BACK_KEY = "agilityhub.mockClubPagesBack";

/**
 * `signedOutUntilLogin` (E11-W06 W1): the browser's mark of a sign-in, which survives the full
 * loads the apps make after it (the refresh cookie's stand-in; never a token).
 */
const MOCK_SIGNED_IN_KEY = "agilityhub.mockSignedIn";

function mockBrowserStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/**
 * E11-W06 W5 (CONVENCIONS_I18N §1): the account's saved language in the mock world — what
 * `PATCH /me {locale}` stored, or what a browser test sets as the account's language — so `GET
 * /me` answers it after a full load, as the api does (the apps apply `Account.locale` at sign-in).
 */
const MOCK_ACCOUNT_LOCALE_KEY = "agilityhub.mockAccountLocale";

function withMockAccountLocale<T extends { account: { locale: string } }>(me: T): T {
  const locale = mockBrowserStorage()?.getItem(MOCK_ACCOUNT_LOCALE_KEY);
  return locale === null || locale === undefined || locale === ""
    ? me
    : { ...me, account: { ...me.account, locale } };
}

function apiError(code: string, message: string, status: number, headers?: HeadersInit) {
  return HttpResponse.json<ApiErrorResponse>(
    { code, details: {}, message, traceId: "mock-trace-id" },
    { status, ...(headers === undefined ? {} : { headers }) },
  );
}

function apiErrorWithDetails(
  code: string,
  message: string,
  status: number,
  details: Record<string, unknown>,
) {
  return HttpResponse.json<ApiErrorResponse>(
    { code, details, message, traceId: "mock-trace-id" },
    { status },
  );
}

function memberDataExport(subjectMemberId: string, self: boolean) {
  if (requestedMemberDataExports.has(subjectMemberId)) {
    return apiError("DATA_EXPORT_TOO_SOON", "Data export requested too soon", 422);
  }
  const jobId = self
    ? "71000000-0000-4000-8000-000000000001"
    : "71000000-0000-4000-8000-000000000002";
  const job: ExportJob = {
    createdAt: "2026-10-18T09:00:00Z",
    format: "ZIP",
    id: jobId,
    kind: "MEMBER_DATA",
    progressPct: 0,
    status: "QUEUED",
  };
  requestedMemberDataExports.add(subjectMemberId);
  exportJobOwners.set(jobId, currentMockScenario().me.account.id);
  exportDetailPolls.set(jobId, 0);
  exportJobsState = [job, ...exportJobsState.filter((item) => item.id !== jobId)];
  return HttpResponse.json({ jobId, statusUrl: `/api/v1/exports/${jobId}` }, { status: 202 });
}

/** S14 §6, T-14-17: the jobs are caller-owned, so another account's job is `404` («Pau → 404»). */
function exportOwnedByAnother(jobId: string): boolean {
  const owner = exportJobOwners.get(jobId);
  return owner !== undefined && owner !== currentMockScenario().me.account.id;
}

function privacyMemberRefusal(memberId: string) {
  const refused = adminRouteRefusal();
  if (refused !== undefined) return refused;
  if (!callerClubOwnsTheWorld()) return apiError("NOT_FOUND", "Member not found", 404);
  return lifecycleMemberOverview(memberId) === undefined && memberId !== ERASED_MEMBER_ID
    ? apiError("NOT_FOUND", "Member not found", 404)
    : undefined;
}

/**
 * `GET /{resource}/export` like the api (R-14-12, CONVENCIONS_API §4): `200` with the file up to
 * `SYNC_MAX_ROWS`; above it, or under the `exportsQueued` scenario switch, a queued job and
 * `202 {jobId, statusUrl}` followed in the exports drawer.
 */
function listExport(request: Request, listKey: string, rows: number, jobId: string) {
  const format = exportFormat(request);
  if (!exportQueued(rows)) return exportFileResponse(listKey, format, new Date());
  const job: ExportJob = {
    createdAt: "2026-08-03T10:25:00Z",
    format: format === "pdf" ? "PDF" : "XLSX",
    id: jobId,
    kind: "LIST",
    listKey,
    progressPct: 0,
    status: "QUEUED",
  };
  exportPolls = 0;
  queuedExportRows.set(jobId, rows);
  exportJobsState = [job, ...exportJobsState.filter((item) => item.id !== job.id)];
  return HttpResponse.json({ jobId, statusUrl: `/api/v1/exports/${jobId}` }, { status: 202 });
}

/** A READY file expires seven days after it is built (R-14-12); the signed route carries it. */
const EXPORT_DOWNLOAD_EXPIRES_AT = "2026-08-10T10:25:00Z";
const EXPORT_DOWNLOAD_EXPIRES = Date.parse(EXPORT_DOWNLOAD_EXPIRES_AT) / 1000;

function exportDownloadSignature(jobId: string): string {
  return `mock-signature-${jobId.slice(-4)}`;
}

function exportJobFileName(job: ExportJob): string {
  if (job.format === "ZIP") return "dades-personals_20261018-1100.zip";
  return exportFileName(
    job.listKey ?? "export",
    job.format === "PDF" ? "pdf" : "xlsx",
    new Date(job.createdAt),
  );
}

function validationError(fieldErrors: { code: string; field: string }[]) {
  return HttpResponse.json<ApiErrorResponse>(
    {
      code: "VALIDATION_ERROR",
      details: { fieldErrors },
      message: "Validation failed",
      traceId: "mock-trace-id",
    },
    { status: 400 },
  );
}

/**
 * MATRIU_PERMISOS: `/parameters/*` is ADMIN only, and the api authorizes by the union of the JWT's
 * roles (the active profile only changes the navigation). An impersonation token acts as the
 * MEMBER it impersonates (rule 3). So a MEMBER, an INSTRUCTOR or an impersonation gets 403.
 */
function parametersForbidden(request: Request) {
  const me = currentMockScenario().me;
  const impersonation =
    request.headers.get("Authorization") === "Bearer mock-impersonation-token" ||
    me.impersonation !== undefined;
  return impersonation || me.membership?.roles.includes("ADMIN") !== true
    ? apiError("FORBIDDEN", "Forbidden", 403)
    : undefined;
}

// The club's date of `GET /signup` (S04 §4: `CLUB.timeZone`); a test sets it to quote another day.
let signupMockToday: string | undefined;

/** Sets the club's «today» the signup quotes are computed for (R-04-15); reset with the signup state. */
function setSignupMockToday(today: string | undefined): void {
  signupMockToday = today;
}

/** A member migrated without a modality (S05 B34): `GET /signup.member` has no `planId`. */
function withoutPlan(member: typeof signupMemberFixture): typeof signupMemberFixture {
  const copy = { ...member };
  delete copy.planId;
  return copy;
}

function signupConfiguration(request: Request) {
  const scenario = currentMockScenario();
  const modules = scenario.branding.modules;
  const config = signupConfig({
    acceptLanguage: request.headers.get("Accept-Language"),
    billing: modules.includes("BILLING"),
    enabled: scenario.branding.signup.enabled && scenario.branding.status === "ACTIVE",
    familyGroup: modules.includes("FAMILY_GROUP"),
    packs: modules.includes("PACKS"),
    privacyPolicyUrl: scenario.branding.legal.privacyPolicyUrl,
    stripe: scenario.signupStripe === true,
    today: signupMockToday ?? scenario.signupToday ?? SIGNUP_MOCK_TODAY,
    ...(scenario.signupPriceTwin === true && signupMemberFixture.planId !== undefined
      ? { priceTwinPlanIds: [signupMemberFixture.planId] }
      : {}),
    ...(request.headers.has("Authorization")
      ? {
          member:
            scenario.signupMemberWithoutPlan === true
              ? withoutPlan(signupMemberFixture)
              : signupMemberFixture,
        }
      : {}),
  });
  config.requireDogDocumentAtSignup = scenario.signupRequireDogDocument === true;
  if (config.allowFamilyGroupPending !== undefined) {
    config.allowFamilyGroupPending = scenario.signupFamilyPendingAllowed !== false;
  }
  return config;
}

/** R-04-08: with `signup.requireDogDocumentAtSignup` a submission needs at least one file. */
function missingRequiredDogDocument(
  request: Request,
  documents: readonly { files: readonly unknown[] }[] | undefined,
) {
  return (
    signupConfiguration(request).requireDogDocumentAtSignup === true &&
    !(documents ?? []).some((document) => document.files.length > 0)
  );
}

/** The quote of the plan a submission requested, as the api computes it for the submission. */
function submittedQuote(request: Request, planId: string | undefined) {
  return signupConfiguration(request).upfront?.planQuotes.find((quote) => quote.planId === planId);
}

/**
 * `CLUB.paymentProviders` of the mock club, in the order the public form offers its methods
 * (R-04-10): SEPA_XML → SEPA_DD, STRIPE → CARD (Stripe scenario only), MANUAL → MANUAL. The offer
 * follows `enabled` (T-04-14, 25-09); cash needs no configuration.
 */
function clubPaymentProviders(): NonNullable<ClubSettings["paymentProviders"]> {
  const scenario = currentMockScenario();
  if (!scenario.branding.modules.includes("BILLING")) return {};
  // S12 R-12-28 (E8-W01): D6's provider variants, a cash-only club and a card club.
  if (scenario.billing === "manualOnly") return { MANUAL: { configured: false, enabled: true } };
  if (scenario.billing === "stripe") {
    return {
      STRIPE: { configured: true, enabled: true },
      MANUAL: { configured: false, enabled: true },
    };
  }
  return {
    SEPA_XML: { configured: true, enabled: true },
    ...(scenario.signupStripe === true ? { STRIPE: { configured: true, enabled: true } } : {}),
    MANUAL: { configured: false, enabled: true },
  };
}

/** `MemberSignupView.paymentMethods` for this request: the methods `GET /signup` offers, in its language. */
function signupReviewMethods(
  request: Request,
  view: MemberSignupView,
): MemberSignupView["paymentMethods"] {
  const acceptLanguage = request.headers.get("Accept-Language");
  return signupReviewPaymentMethods(
    view,
    signupConfiguration(request).paymentMethods ?? [],
    (type) => signupPaymentLabel(type, acceptLanguage),
    currentMockScenario().branding.modules.includes("BILLING"),
  );
}

/**
 * The masked payment method of a pending member after a `PATCH /members/{id}` (R-04-19): a SEPA
 * IBAN is kept as its last four digits only; SEPA without any IBAN is «Compte no informat».
 */
function signupPaymentMethod(
  member: components["schemas"]["Member"],
  patch: components["schemas"]["PaymentMethodPatch"],
): { accountMissing: boolean; paymentMethod: components["schemas"]["PaymentMethodView"] } {
  if (patch.type !== "SEPA_DD") {
    return {
      accountMissing: false,
      paymentMethod: {
        ...(patch.manual === undefined ? {} : { channel: patch.manual.channel }),
        type: patch.type,
      },
    };
  }
  const iban = patch.sepa?.iban;
  const stored =
    member.paymentMethod?.type === "SEPA_DD" ? member.paymentMethod.maskedAccount : undefined;
  // E42: an absent IBAN keeps the stored account, `null` clears it.
  const maskedAccount =
    iban === undefined
      ? stored
      : iban === null
        ? undefined
        : `···· ···· ···· ···· ${iban.slice(-4)}`;
  return {
    accountMissing: maskedAccount === undefined,
    paymentMethod: {
      holderName: patch.sepa?.holderName ?? member.paymentMethod?.holderName ?? member.fullName,
      ...(maskedAccount === undefined ? {} : { maskedAccount }),
      type: "SEPA_DD",
    },
  };
}

// Idempotent signup replays (CONVENCIONS_API §7): a key returns its first 201; the committed
// people and chips make a retry with a fresh key fail like the api does.
const signupReplays = new Map<string, unknown>();
const submittedSignupIdentities = new Set<string>();
const submittedDogChips = new Set<string>();
// PAY-04 (S04 R-04-26): the same key replays its checkout; another key (the retry after leaving
// Stripe) closes the open one, as the api does at the provider first, and opens a new one at once.
const signupCheckouts = new Map<string, { checkoutSessionId: string; checkoutUrl: string }>();

function resetSignupMockState(): void {
  signupReplays.clear();
  signupCheckouts.clear();
  submittedSignupIdentities.clear();
  submittedDogChips.clear();
  signupMockToday = undefined;
}

/** Whole years between a `YYYY-MM` birth month and the club's `YYYY-MM-DD` today. */
function ageYears(birthMonth: string, today: string): number {
  const [birthYear = 0, birthMonthNumber = 1] = birthMonth.split("-").map(Number);
  const [year = 0, month = 1] = today.split("-").map(Number);
  return Math.max(0, year - birthYear - (month < birthMonthNumber ? 1 : 0));
}

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

/**
 * R-04-01 per `CLUB.countryProfile`: the normalised value, or `undefined` when invalid. `ES`: DNI
 * (7 digits get a leading zero), NIE, and a 5–20 passport; `GENERIC`: `PASSPORT` / `OTHER` ≥ 4.
 */
function normalisedIdentityDocument(document: { type: string; value: string }): string | undefined {
  const value = document.value.trim().toUpperCase().replaceAll(/[-\s]/gu, "");
  if (currentMockScenario().branding.countryProfile.code !== "ES") {
    return (document.type === "PASSPORT" || document.type === "OTHER") && value.length >= 4
      ? value
      : undefined;
  }
  if (document.type === "PASSPORT") return /^[A-Z0-9]{5,20}$/u.test(value) ? value : undefined;
  const padded = document.type === "DNI" && /^\d{7}[A-Z]$/u.test(value) ? `0${value}` : value;
  const match =
    document.type === "DNI"
      ? /^(\d{8})([A-Z])$/u.exec(padded)
      : document.type === "NIE"
        ? /^([XYZ]\d{7})([A-Z])$/u.exec(padded)
        : null;
  if (match === null) return undefined;
  const digits = (match[1] ?? "").replace(/^X/u, "0").replace(/^Y/u, "1").replace(/^Z/u, "2");
  return DNI_LETTERS[Number(digits) % 23] === match[2] ? padded : undefined;
}

function validIban(value: string): boolean {
  const iban = value.replaceAll(/\s/gu, "").toUpperCase();
  if (
    !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/u.test(iban) ||
    (iban.startsWith("ES") && iban.length !== 24)
  ) {
    return false;
  }
  const digits = `${iban.slice(4)}${iban.slice(0, 4)}`.replaceAll(/[A-Z]/gu, (letter) =>
    String(letter.charCodeAt(0) - 55),
  );
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
}

/** The member's own ACTIVE dog: a PENDING dog has no actions (R-04-25, E36). */
function currentMemberDog(id: string): MeDog | undefined {
  return memberDogsState.dogs.find((dog): dog is MeDog => dog.id === id && dog.status === "ACTIVE");
}

function currentDog(id: string): DogDetail | undefined {
  return censusRecordState.dogs[id];
}

function replaceDog(dog: DogDetail): DogDetail {
  censusRecordState.dogs[dog.dog.id] = dog;
  censusRecordState.memberOverview.dogs = censusRecordState.memberOverview.dogs.map((summary) =>
    summary.id === dog.dog.id
      ? {
          ...summary,
          breed: dog.dog.breed,
          freeTrainingAllowed: dog.freeTraining?.allowed ?? false,
          ...(dog.level === undefined ? {} : { level: dog.level }),
          name: dog.dog.name,
        }
      : summary,
  );
  return dog;
}

/**
 * S01 R-01-09 and D10 (E47): «Entra com l'abonat» answers `launchUrl` with a one-time code (60 s)
 * on the club app's host, which the app redeems at `/entrar?handoff=` (`grant_type=…:handoff`)
 * for the impersonation token, never refreshed. The mock world of each tab redeems a code once.
 * The e2e servers put the club app on 127.0.0.1:4173 (the back office is on :4174).
 */
const IMPERSONATION_HANDOFF_PREFIX = "mock-impersonation-handoff-";
/**
 * FE-03 (pre-production audit, decision of 13 Nov 2026; S01 R-01-13): a handoff code of another
 * account than the one whose session this host holds. The api refuses it with `409
 * HANDOFF_SESSION_CONFLICT` (no details, the code left unused, no `Set-Cookie`) while the host's
 * refresh cookie holds a live session; with none it is redeemed as usual.
 */
const OTHER_ACCOUNT_HANDOFF_PREFIX = "mock-other-account-handoff-";
const CLUBS_APP_ORIGIN = "http://127.0.0.1:4173";
// The browser mock world restarts on every page load: the redeemed codes and the issuing counter
// outlive it in the origin's storage, so a code stays spent after the app's full-page navigation
// and a code issued before a reload is never issued again, as on the api.
const REDEEMED_HANDOFFS_STORAGE_KEY = "agilityhub.mock.redeemedHandoffs";
const ISSUED_HANDOFFS_STORAGE_KEY = "agilityhub.mock.issuedHandoffs";
let impersonationHandoffs = 0;
const redeemedImpersonationHandoffs = new Set<string>();

function storedRedeemedHandoffs(): string[] {
  try {
    const stored: unknown = JSON.parse(
      mockStorage()?.getItem(REDEEMED_HANDOFFS_STORAGE_KEY) ?? "[]",
    );
    return Array.isArray(stored)
      ? stored.filter((code): code is string => typeof code === "string")
      : [];
  } catch {
    return [];
  }
}

function handoffRedeemed(code: string): boolean {
  return redeemedImpersonationHandoffs.has(code) || storedRedeemedHandoffs().includes(code);
}

function redeemHandoff(code: string): void {
  // The whole history: the codes of earlier page loads and of this one.
  for (const stored of storedRedeemedHandoffs()) redeemedImpersonationHandoffs.add(stored);
  redeemedImpersonationHandoffs.add(code);
  try {
    mockStorage()?.setItem(
      REDEEMED_HANDOFFS_STORAGE_KEY,
      JSON.stringify([...redeemedImpersonationHandoffs]),
    );
  } catch {
    // Node tests can run without local storage.
  }
}

function issueImpersonationHandoff(): string {
  let issued = impersonationHandoffs;
  try {
    const stored = Number(mockStorage()?.getItem(ISSUED_HANDOFFS_STORAGE_KEY) ?? "0");
    if (Number.isInteger(stored) && stored > issued) issued = stored;
  } catch {
    // Node tests can run without local storage.
  }
  impersonationHandoffs = issued + 1;
  try {
    mockStorage()?.setItem(ISSUED_HANDOFFS_STORAGE_KEY, String(impersonationHandoffs));
  } catch {
    // Node tests can run without local storage.
  }
  return `${IMPERSONATION_HANDOFF_PREFIX}${String(impersonationHandoffs)}`;
}

/**
 * R-01-05 (E49): a magic link with `purpose = RESET` lets its session set a new password once
 * without `current` (a one-time mark of 15 minutes); a LOGIN link does not. The mock reads the
 * purpose from the token, as the api does from the link it issued: tokens `reset…` are RESET.
 */
const RESET_PASSWORD_MARK_MS = 15 * 60 * 1000;
let resetPasswordMarkUntil: number | undefined;

function resetAuthMockState(): void {
  impersonationHandoffs = 0;
  redeemedImpersonationHandoffs.clear();
  try {
    mockStorage()?.removeItem(REDEEMED_HANDOFFS_STORAGE_KEY);
    mockStorage()?.removeItem(ISSUED_HANDOFFS_STORAGE_KEY);
  } catch {
    // Node tests can run without local storage.
  }
  resetPasswordMarkUntil = undefined;
}

function consumeResetPasswordMark(): boolean {
  const valid = resetPasswordMarkUntil !== undefined && Date.now() < resetPasswordMarkUntil;
  resetPasswordMarkUntil = undefined;
  return valid;
}

function mockImpersonationTokens(bookingsOnly = false) {
  // R-01-09: the impersonation JWT, `auth.impersonationMinutes` = 60, and no refresh token.
  return {
    access_token: bookingsOnly ? "mock-booking-session" : "mock-impersonation-token",
    expires_in: 3600,
    scope: "openid profile",
    token_type: "Bearer",
  };
}

function mockTokens() {
  // MSW cannot issue the production HttpOnly cookie. Browser mock builds keep this
  // token only in the AuthClient's guarded, memory-only mock store.
  return {
    access_token: "mock-access-token",
    refresh_token: "mock-refresh-token",
    scope: "openid profile",
    token_type: "Bearer",
    expires_in: 900,
  };
}

function orderedCatalog<Item extends { active: boolean; order: number }>(items: readonly Item[]) {
  return [...items].sort(
    (left, right) => Number(right.active) - Number(left.active) || left.order - right.order,
  );
}

function catalogResponse<Item>(items: readonly Item[]) {
  return { items, totalItems: items.length };
}

function localizedDefault(values: Record<string, string> | undefined, fallback: string): string {
  return values?.ca ?? Object.values(values ?? {})[0] ?? fallback;
}

function replaceCatalogItem<Item extends { id: string }>(items: Item[], item: Item): Item {
  const index = items.findIndex((candidate) => candidate.id === item.id);
  if (index >= 0) {
    items[index] = item;
  }
  return item;
}

function orderedIds<Item extends { id: string; order: number }>(
  items: Item[],
  ids: readonly string[],
): Item[] | undefined {
  if (ids.length !== items.length || new Set(ids).size !== items.length) {
    return undefined;
  }
  const existing = new Set(items.map((item) => item.id));
  if (ids.some((id) => !existing.has(id))) {
    return undefined;
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id, index) => {
    const item = byId.get(id);
    return item === undefined ? [] : [{ ...item, order: index * 10 }];
  });
}

/**
 * An ADMIN route's role refusals (S03 T-03-35): an impersonation token → 403 IMPERSONATION_DENIED,
 * a MEMBER or an INSTRUCTOR → 403 FORBIDDEN.
 */
function adminRouteRefusal() {
  const scenario = currentMockScenario();
  if (scenario.me.impersonation !== undefined) {
    return apiError("IMPERSONATION_DENIED", "Impersonation tokens cannot use this route", 403);
  }
  if (!(scenario.me.membership?.roles.includes("ADMIN") ?? false)) {
    return apiError("FORBIDDEN", "Forbidden", 403);
  }
  return undefined;
}

/**
 * S14 §5 (E7-W07 step 3, A8): an erased member takes no change, so every S03 mutation that names it
 * answers `409 MEMBER_ERASED` (CATALEG_ERRORS §2; no details), never `404`. The api orders the
 * refusals: the role first (403), then the tenant, which comes from the JWT, so an ADMIN of another
 * club finds no member of this one (`404 NOT_FOUND`, T-03-35, CONVENCIONS_API §10) before the
 * erasure is revealed (E7-W07 round 2 #4). The same order holds for every member of these ADMIN
 * routes: a non-ADMIN caller gets its 403 and an ADMIN of another club its 404 for a live member
 * too (E7-W07 round 2, reviews of the round). `undefined` for this club's ADMIN on a live member:
 * its handler goes on.
 */
function erasedMemberRefusal(memberId: string) {
  return adminRouteRefusal() ?? missingOrErasedMember(memberId);
}

function missingOrErasedMember(memberId: string) {
  if (!callerClubOwnsTheWorld()) return apiError("NOT_FOUND", "Member not found", 404);
  return memberId === ERASED_MEMBER_ID
    ? apiError("MEMBER_ERASED", "Member erased", 409)
    : undefined;
}

/**
 * D10's preferences routes (S11 §6, api e34bf04): ADMIN only (an impersonation token, a MEMBER or
 * an INSTRUCTOR → 403), another club's caller → 404 (the erased member's too, before its erasure),
 * an erased member → 409 MEMBER_ERASED (its read too, as the snapshot declares; E7-W06, ruling
 * E82), and another club's member → 404.
 */
function memberPreferencesRefusal(memberId: string) {
  const refused = adminRouteRefusal() ?? erasedMemberRefusal(memberId);
  if (refused !== undefined) return refused;
  if (memberId !== censusRecordState.memberOverview.member.id) {
    return apiError("NOT_FOUND", "Member not found", 404);
  }
  return undefined;
}

/** The member's stored preferences with the club's locales and SMS/PUSH modules, as the api reads them. */
function clubMemberPreferences(): NotificationPreferences {
  const { branding } = currentMockScenario();
  const stored = censusRecordState.memberOverview
    .notificationPreferences as NotificationPreferences;
  return {
    ...stored,
    availableLocales: [...branding.locales],
    modules: { push: branding.modules.includes("PUSH"), sms: branding.modules.includes("SMS") },
    // The club's `messaging.reminderOptionsMinutes`, as screen 12's read has them (R-11-04).
    reminderOptionsMinutes: reminderOptions(),
  };
}

export {
  competitionFixture,
  competitionPreviewFixture,
  resetCompetitionMockState,
} from "./competition-handlers";

function memberTask(id: string | null) {
  const scenario = currentMockScenario();
  const impersonation = scenario.me.impersonation;
  const asMember =
    impersonation !== undefined || (scenario.me.membership?.roles.includes("MEMBER") ?? false);
  if (!scenario.branding.modules.includes("TASKS") || !asMember) return undefined;
  const dog = memberDogsState.dogs.find(
    (candidate) => candidate.tasks?.items.some((item) => item.id === id) === true,
  );
  const block = dog?.tasks;
  const task = block?.items.find((item) => item.id === id);
  return dog && block && task ? { dog, block, task } : undefined;
}

function memberTaskAttachments(task: NonNullable<MeDog["tasks"]>["items"][number]) {
  return Array.from({ length: task.attachmentsCount }, (_, index) => ({
    id: `${task.id}-attachment-${String(index + 1)}`,
    mimeType: "application/pdf",
    name: `adjunt-${String(index + 1)}.pdf`,
    sizeBytes: 120_000,
    uploadedAt: task.createdAt,
    url: `https://files.example.test/tasks/${encodeURIComponent(task.id)}/${String(index + 1)}?X-Amz-Expires=300&X-Amz-Signature=mock`,
  }));
}

export const handlers = [
  ...competitionHandlers,
  ...adminMemberActionHandlers,
  ...familyGroupHandlers,
  // S17 D19 (E10-W01): the platform console's `/platform/*` world.
  ...consoleHandlers,
  http.get("*/api/v1/attachments", ({ request }) => {
    const query = new URL(request.url).searchParams;
    if (query.get("entityType") !== "TASK") return undefined;
    const found = memberTask(query.get("entityId"));
    if (!found) return undefined;
    return HttpResponse.json({ items: memberTaskAttachments(found.task) });
  }),
  // E6-W04 step 0b: screen 13's checkbox (S10 R-10-10, §6) completes a task of `GET /me/dogs` for
  // its member (also the impersonation token), so 13 read again shows it done and counted. Any
  // other task, a staff caller or TASKS off are the follow-up world's, below.
  http.post("*/api/v1/tasks/:id/completion", ({ params }) => {
    const scenario = currentMockScenario();
    const impersonation = scenario.me.impersonation;
    const found = memberTask(String(params.id));
    if (!found) return undefined;
    const { dog, block, task } = found;
    // Already DONE, also the second of two calls (idempotent by state, no key: ruling E74).
    if (task.doneAt !== undefined) return apiError("TASK_ALREADY_DONE", "Task already done", 422);
    const doneAt = new Date().toISOString().replace(/\.\d{3}Z$/u, "Z");
    task.doneAt = doneAt;
    block.open = Math.max(0, block.open - 1);
    block.completed += 1;
    const name = impersonation?.memberName ?? scenario.me.account.name;
    const answer: components["schemas"]["Task"] = {
      attachments: memberTaskAttachments(task),
      createdAt: task.createdAt,
      createdBy: {
        accountId: null,
        displayName: task.instructorName,
        gender: null,
        role: "INSTRUCTOR",
      },
      dogId: dog.id,
      doneAt,
      // The member who completed it, as the api's `doneBy {role, displayName, gender}`.
      doneBy: {
        accountId: scenario.me.account.id,
        displayName: name.split(" ")[0] ?? name,
        gender: scenario.me.membership?.gender ?? null,
        role: "MEMBER",
      },
      id: task.id,
      state: "DONE",
      text: task.text,
      version: 2,
    };
    return HttpResponse.json(answer);
  }),
  // S10 (E6-W02) first: its signed-upload purposes (TASK, DOG_OBSERVATIONS) are answered before the
  // generic upload handler below, which keeps the other purposes.
  ...followupHandlers,
  // S11 (E7-W01) «Enviar comunicat» (R-11-13): the recipients are the members of the selection or
  // of `GET /members`'s filters; one `Idempotency-Key` replays its batch.
  http.post("*/api/v1/message-templates/:id/send", async ({ params, request }) => {
    const refused = refuse(currentMockScenario(), ["ADMIN"]);
    if (refused !== undefined) return refused;
    const template = findTemplate(String(params.id));
    if (template === undefined) return apiError("NOT_FOUND", "Template not found", 404);
    const key = request.headers.get("Idempotency-Key");
    if (key === null || key === "") {
      return validationError([{ code: "REQUIRED", field: "Idempotency-Key" }]);
    }
    const body = (await request.json().catch(() => null)) as
      components["schemas"]["AnnouncementRequest"] | null;
    if (body === null || typeof body.dryRun !== "boolean") {
      return validationError([{ code: "REQUIRED", field: "dryRun" }]);
    }
    const signature = JSON.stringify({ body, id: template.id });
    const replay = messagingState.idempotency.get(key);
    if (replay !== undefined) {
      return replay.signature === signature
        ? HttpResponse.json(replay.body as Record<string, unknown>, { status: replay.status })
        : HttpResponse.json<ApiErrorResponse>(
            {
              code: "IDEMPOTENCY_KEY_REUSED",
              details: { reason: "DIFFERENT_REQUEST" },
              message: "Idempotency key reused",
              traceId: "mock-trace-id",
            },
            { status: 409 },
          );
    }
    if (template.code !== "N-24" && template.kind !== "CUSTOM") {
      return apiError("TEMPLATE_NOT_SENDABLE", "Template not sendable", 422);
    }
    const members = announcementRecipients(body.recipients);
    if (members === undefined) return apiError("INVALID_FILTER", "Invalid member filter", 400);
    if (members.length === 0) return apiError("NO_RECIPIENTS", "No recipients", 422);
    if (body.dryRun) {
      return HttpResponse.json({ batchId: null, recipientCount: members.length });
    }
    messagingState.batches += 1;
    const answer = {
      batchId: `batch-${String(messagingState.batches).padStart(4, "0")}`,
      recipientCount: members.length,
    };
    messagingState.idempotency.set(key, { body: answer, signature, status: 202 });
    return HttpResponse.json(answer, { status: 202 });
  }),
  // S11 (E7-W01) the log's export, before `/notifications/:id` (same `q`, filters and columns).
  http.get("*/api/v1/notifications/export", ({ request }) => {
    const rows = notificationExportRows(request);
    return typeof rows === "number"
      ? listExport(request, "notifications", rows, "00000000-0000-4000-8000-000000000410")
      : rows;
  }),
  ...messagingHandlers,
  http.get("*/api/v1/branding", () =>
    HttpResponse.json(currentMockScenario().branding, {
      headers: { ETag: '"mock-branding-v1"' },
    }),
  ),
  http.get("*/api/v1/manifest.webmanifest", () => {
    const branding = currentMockScenario().branding;
    return HttpResponse.json({
      display: "standalone",
      name: branding.club.name,
      short_name: branding.club.name,
      start_url: "/inici",
    });
  }),
  http.get("*/api/v1/me", ({ request }) => {
    if (isSupportToken(request)) {
      // S17 R-17-10: a support access answers an ADMIN membership without a member and
      // `support {actorName, expiresAt}` for the banner.
      return HttpResponse.json(supportMe(supportExpiry()));
    }
    if (request.headers.get("Authorization") === "Bearer mock-booking-session") {
      mockScenario("instructorBookings");
      return HttpResponse.json(currentMockScenario().me);
    }
    if (
      request.headers.get("Authorization") === "Bearer mock-impersonation-token" &&
      currentMockScenario().me.impersonation === undefined
    ) {
      // An impersonation scenario (e.g. `impersonatedFamily`) keeps its own `/me`.
      mockScenario("impersonated");
    }
    return HttpResponse.json(withMockAccountLocale(currentMockScenario().me));
  }),
  http.get("*/api/v1/dashboard", () => {
    const scenario = currentMockScenario();
    const modules = scenario.branding.modules;
    const response = structuredClone(dashboardState);
    if (scenario.signupReview === "addDog" && response.pendingSignups !== null) {
      const addDogMemberId = signupReviewBaseline.member.id;
      response.pendingSignups.items = response.pendingSignups.items.map((item) =>
        item.memberId === addDogMemberId ? addDogPendingSignup(item) : item,
      );
    }
    if (!modules.includes("FREE_TRAINING")) response.kpis.trainingBookings = null;
    if (scenario.dashboardNulls === true) {
      response.dogsByLevel = null;
      response.kpis.trainingBookings = null;
    }
    if (!modules.includes("BILLING")) {
      response.pendingSignups =
        response.pendingSignups === null
          ? null
          : {
              ...response.pendingSignups,
              items: response.pendingSignups.items.map((item) => {
                const sanitized = {
                  ...item,
                  warnings: (item.warnings ?? []).filter(
                    (warning) => warning !== "ACCOUNT_NOT_PROVIDED",
                  ),
                };
                delete sanitized.paymentMethodType;
                return sanitized;
              }),
            };
    }
    return HttpResponse.json(response);
  }),
  http.get("*/api/v1/dashboard/counters", () => {
    const modules = currentMockScenario().branding.modules;
    const counters: DashboardCounters = {
      followUpUnread: modules.includes("TASKS") ? 5 : 0,
      pendingInactivityRequests: modules.includes("INACTIVITY") ? 1 : 0,
      pendingLeaveRequests: 1,
      pendingRequests: modules.includes("INACTIVITY") ? 1 : 0,
      pendingSignups: dashboardState.pendingSignups?.count ?? 0,
    };
    return HttpResponse.json(counters);
  }),
  http.get("*/api/v1/members/:id/signup", ({ params, request }) => {
    const id = String(params.id);
    if (resolvedSignups.has(id)) return invalidState("NOT_PENDING");
    const pending = dashboardState.pendingSignups?.items.find((item) => item.memberId === id);
    if (pending === undefined) return apiError("NOT_FOUND", "Signup not found", 404);
    const current = currentSignupReview();
    const view = id === current.member.id ? current : derivedSignupReview(current, pending);
    // As the api's view, and as the validation's dry run computes them (one calculation).
    const body: MemberSignupView = {
      ...view,
      paymentMethods: signupReviewMethods(request, view),
      warnings: signupViewWarnings(view),
    };
    return HttpResponse.json(body);
  }),
  http.post("*/api/v1/members/:id/validation", async ({ params, request }) => {
    const id = String(params.id);
    const erased = erasedMemberRefusal(id);
    if (erased !== undefined) return erased;
    const view = currentSignupReview();
    if (resolvedSignups.has(id)) return invalidState("NOT_PENDING");
    if (id !== view.member.id) return apiError("NOT_FOUND", "Signup not found", 404);
    const body = (await request.json()) as ValidationRequest;
    const dryRun = new URL(request.url).searchParams.get("dryRun") === "true";
    // The api answers these business codes bare, with empty `details` (S04 §6; statuses per
    // CATALEG_ERRORS rule 0); only a malformed date is a VALIDATION_ERROR with its field.
    if (!dryRun && body.version !== view.version) {
      return apiError("STALE_VERSION", "Stale signup version", 409);
    }
    const plan =
      body.planId === undefined
        ? undefined
        : view.planOptions.find((option) => option.planId === body.planId);
    if (
      body.planId !== undefined &&
      (plan === undefined ||
        (body.priceId !== undefined &&
          !plan.prices.some((price) => price.priceId === body.priceId)))
    ) {
      return apiError("PLAN_NOT_AVAILABLE", "Plan not available", 422);
    }
    // S04 §5 (E39): no plan change while a card checkout of the submission is running.
    const planChanged = body.planId !== undefined && body.planId !== view.signup.planIdRequested;
    const checkoutPending = (view.upfront?.lines ?? []).some(
      (line) => line.status === "CHECKOUT_PENDING",
    );
    if (!dryRun && planChanged && checkoutPending) return invalidState("CHECKOUT_PENDING");
    if (dryRun) return HttpResponse.json(signupReviewDryRun(view, body));
    const levels = new Set(view.proposals.levels.map((level) => level.id));
    if (body.dogs.some((dog) => dog.levelId === undefined)) {
      return apiError("LEVEL_REQUIRED", "Initial level is required", 422);
    }
    if (body.dogs.some((dog) => dog.levelId !== undefined && !levels.has(dog.levelId))) {
      return apiError("LEVEL_NOT_ACTIVE", "Level not active", 422);
    }
    const billing = currentMockScenario().branding.modules.includes("BILLING");
    if (billing && signupReviewNeedsInvoiceDate(view, body) && body.nextInvoiceDate === undefined) {
      return apiError("NEXT_INVOICE_DATE_REQUIRED", "Next invoice date is required", 422);
    }
    const firstMonthStart = view.upfront?.firstMonth?.startDate;
    if (
      body.nextInvoiceDate !== undefined &&
      firstMonthStart !== undefined &&
      body.nextInvoiceDate < firstMonthStart
    ) {
      return validationError([{ code: "INVALID_DATE", field: "nextInvoiceDate" }]);
    }
    const quote = signupReviewDryRun(view, body).upfront;
    const due = Math.max(
      0,
      (quote?.totalDue.amountMinor ?? 0) - (quote?.totalPaid.amountMinor ?? 0),
    );
    if ((body.upfrontAmountPaid?.amountMinor ?? 0) > due) {
      return apiError("UPFRONT_AMOUNT_EXCEEDS_DUE", "Upfront amount exceeds the amount due", 422);
    }
    resolveSignup(id);
    return HttpResponse.json({
      accountId: "46000000-0000-4000-8000-000000000001",
      dogIds: body.dogs.map((dog) => dog.dogId),
      memberId: view.member.id,
      number: view.member.memberNumber ?? 1042,
      warnings: [],
    });
  }),
  http.post("*/api/v1/members/:id/rejection", async ({ params, request }) => {
    const id = String(params.id);
    const erased = erasedMemberRefusal(id);
    if (erased !== undefined) return erased;
    const view = currentSignupReview();
    if (resolvedSignups.has(id)) return invalidState("NOT_PENDING");
    if (id !== view.member.id) return apiError("NOT_FOUND", "Signup not found", 404);
    const body = (await request.json()) as RejectionRequest;
    if (body.version !== view.version) {
      return apiError("STALE_VERSION", "Stale signup version", 409);
    }
    if (body.reason.trim().length < 3 || body.reason.length > 500) {
      return validationError([{ code: "INVALID_LENGTH", field: "reason" }]);
    }
    resolveSignup(id);
    return HttpResponse.json({
      dogIds: view.dogs.map((dog) => dog.id),
      memberId: view.member.id,
      // R-04-23: a collected payment stays recorded and must be refunded from billing.
      paidPaymentRequiresRefund: signupReviewHasCollectedPayment(view),
      status: view.member.status === "ACTIVE" ? ("ACTIVE" as const) : ("LEFT" as const),
    });
  }),
  http.get("*/api/v1/me/onboarding", () => HttpResponse.json(currentOnboardingState())),
  http.put("*/api/v1/me/onboarding", async ({ request }) => {
    const body = (await request.json()) as OnboardingRequest;
    const state = currentOnboardingState();
    if (state.requiredConsent != null && !body.consentAccepted) {
      return validationError([{ code: "REQUIRED", field: "consentAccepted" }]);
    }
    if (currentMockScenario().outdatedConsentOnce === true && !outdatedConsentReturned) {
      outdatedConsentReturned = true;
      onboardingState = {
        ...state,
        requiredConsent:
          state.requiredConsent == null
            ? null
            : { ...state.requiredConsent, version: "2026-09-02" },
      };
      persistOnboarding(onboardingState);
      return apiError("CONSENT_VERSION_OUTDATED", "Consent version is outdated", 422);
    }
    if (state.requiredConsent != null && state.requiredConsent.version !== body.consentVersion) {
      return apiError("CONSENT_VERSION_OUTDATED", "Consent version is outdated", 422);
    }
    if (body.fields?.locale !== undefined && !["ca", "es", "en"].includes(body.fields.locale)) {
      return apiError("LOCALE_NOT_SUPPORTED", "Locale not supported", 400);
    }
    onboardingState = {
      ...state,
      pending: false,
      requiredConsent: null,
      ...(body.imageConsent === undefined ? {} : { imageConsent: body.imageConsent }),
    };
    persistOnboarding(onboardingState);
    return HttpResponse.json(onboardingState);
  }),
  http.post("*/api/v1/me/onboarding/postpone", () => {
    const state = currentOnboardingState();
    onboardingState = {
      ...state,
      postponeRemaining: Math.max(0, state.postponeRemaining - 1),
    };
    persistOnboarding(onboardingState);
    return HttpResponse.json(onboardingState);
  }),
  http.patch("*/api/v1/me", async ({ request }) => {
    const body = (await request.json()) as UpdateMeRequest;
    const scenario = currentMockScenario();
    // S01 §6 (E11-T09, INC-73): the language and the name are the person's own account.
    if (scenario.me.impersonation !== undefined) {
      return apiError(
        "IMPERSONATION_DENIED",
        "Impersonation tokens cannot change the account",
        403,
      );
    }
    if (body.locale !== undefined && !scenario.branding.locales.includes(body.locale)) {
      return apiError("LOCALE_NOT_SUPPORTED", "Locale not supported", 400);
    }
    // The account keeps its language (CONVENCIONS_I18N §1): the next `GET /me` answers it.
    if (body.locale !== undefined) {
      mockBrowserStorage()?.setItem(MOCK_ACCOUNT_LOCALE_KEY, body.locale);
    }
    const me = withMockAccountLocale(scenario.me);
    return HttpResponse.json({
      ...me,
      account: {
        ...me.account,
        ...(body.locale === undefined ? {} : { locale: body.locale }),
        ...(body.name === undefined ? {} : { name: body.name }),
      },
    });
  }),
  http.put("*/api/v1/me/password", async ({ request }) => {
    const body = (await request.json()) as UpdatePasswordRequest;
    if (body.new !== body.repeat) {
      return apiError("PASSWORD_MISMATCH", "Passwords do not match", 400);
    }
    // R-01-05 (AUTH-01): a staff account (ADMIN or INSTRUCTOR of the club, or AGILITYHUB_ADMIN)
    // needs 12 characters, a member `auth.passwordMinLength` (8); the 400 says which.
    const { me } = currentMockScenario();
    const minLength =
      me.membership?.roles.some((role) => role === "ADMIN" || role === "INSTRUCTOR") === true ||
      me.account.platformRoles.includes("AGILITYHUB_ADMIN")
        ? 12
        : 8;
    if (Array.from(body.new).length < minLength) {
      return apiErrorWithDetails("PASSWORD_TOO_SHORT", "Password is too short", 400, { minLength });
    }
    // R-01-05: `current` is required when the account has a password, except once in the
    // session of a RESET link (E49); a LOGIN link's session still sends it.
    if (currentMockScenario().me.account.hasPassword) {
      const allowed =
        body.current === undefined
          ? consumeResetPasswordMark()
          : body.current === "secret-password";
      if (!allowed) return apiError("INVALID_CREDENTIALS", "Invalid current password", 401);
    }
    return new HttpResponse(null, { status: 200 });
  }),
  http.put("*/api/v1/me/profile", async ({ request }) => {
    const body = (await request.json()) as UpdateProfileRequest;
    if (currentMockScenario().me.membership?.roles.includes(body.activeProfile) !== true) {
      return apiError("PROFILE_NOT_AVAILABLE", "Profile not available", 422);
    }
    return HttpResponse.json({ access_token: `mock-${body.activeProfile.toLowerCase()}-token` });
  }),
  http.get("*/api/v1/me/profile", () => HttpResponse.json(memberProfileState)),
  http.patch("*/api/v1/me/profile", async ({ request }) => {
    const body = (await request.json()) as MeProfilePatch;
    if (body.contactEmails?.[0]?.email === "readonly@example.test") {
      return validationError([{ code: "READ_ONLY", field: "firstName" }]);
    }
    if (body.version !== memberProfileState.version) {
      return apiError("STALE_VERSION", "Stale version", 409);
    }
    memberProfileState = {
      ...memberProfileState,
      ...(body.address === undefined ? {} : { address: body.address }),
      ...(body.contactEmails === undefined
        ? {}
        : { contactEmails: body.contactEmails.map((email) => ({ ...email, bounced: false })) }),
      ...(body.phones === undefined ? {} : { phones: body.phones }),
      version: memberProfileState.version + 1,
    };
    return HttpResponse.json(memberProfileState);
  }),
  http.get("*/api/v1/me/dogs", ({ request }) => {
    const scenario = currentMockScenario();
    // S03 §6: `level` only with `levels.enabled` (R-03-30); `documentTypes` for «＋ DOC.» (R-03-15).
    const dogs = memberDogsState.dogs.map((dog) => {
      if (scenario.levelsEnabled !== false || dog.status !== "ACTIVE") return dog;
      const withoutLevel = { ...dog };
      delete withoutLevel.level;
      return withoutLevel;
    });
    return HttpResponse.json<MeDogs>({
      ...memberDogsState,
      documentTypes: meDogDocumentTypes(request.headers.get("Accept-Language"), scenario.branding),
      dogs,
    });
  }),
  http.get("*/api/v1/signup", ({ request }) => HttpResponse.json(signupConfiguration(request))),
  http.post("*/api/v1/signup/identity-checks", async ({ request }) => {
    const body = (await request.json()) as SignupIdentityCheckRequest;
    const email = body.emails[0]?.toLocaleLowerCase() ?? "";
    if (email.startsWith("limit")) {
      return apiError("RATE_LIMITED", "Rate limited", 429, { "Retry-After": "120" });
    }
    if (body.idDocument.value.trim() === "") {
      return validationError([{ code: "REQUIRED", field: "idDocument.value" }]);
    }
    if (normalisedIdentityDocument(body.idDocument) === undefined) {
      // The api answers a top-level code with empty details (CATALEG_ERRORS §1: 400).
      return apiError("INVALID_ID_DOCUMENT", "Invalid identity document", 400);
    }
    if (email === "existing@example.test") {
      return HttpResponse.json({
        result: "MEMBER_ALREADY_EXISTS",
      });
    }
    if (email === "pending@example.test") {
      return HttpResponse.json({ result: "SIGNUP_ALREADY_PENDING" });
    }
    if (email === "contact@example.test") {
      return HttpResponse.json({ result: "CONTACT_CLUB" });
    }
    return HttpResponse.json({ result: "NEW" });
  }),
  http.get("*/api/v1/signup/towns", ({ request }) => {
    const postalCode = new URL(request.url).searchParams.get("postalCode") ?? "";
    if (postalCode === "limit") {
      return apiError("RATE_LIMITED", "Rate limited", 429, { "Retry-After": "60" });
    }
    return HttpResponse.json(signupTownFixtures[postalCode] ?? []);
  }),
  http.post("*/api/v1/signup/upload-urls", async ({ request }) => {
    const body = (await request.json()) as SignupUploadRequest;
    if (!body.contentType.startsWith("image/") && body.contentType !== "application/pdf") {
      return apiError("FILE_TYPE_NOT_ALLOWED", "File type not allowed", 400);
    }
    if (body.sizeBytes > 25 * 1024 * 1024) {
      return apiError("FILE_TOO_LARGE", "File too large", 400);
    }
    const fileKey = `signup/mock/202609/mock-upload/${encodeURIComponent(body.fileName)}`;
    // R-04-08 (api E3-T09): the headers the storage signed, which the PUT must send unchanged.
    return HttpResponse.json({
      expiresAt: "2026-09-09T18:15:00Z",
      fileKey,
      headers: { "Content-Type": body.contentType, "If-None-Match": "*" },
      uploadUrl: `https://uploads.example.test/${fileKey}`,
    });
  }),
  http.put("https://uploads.example.test/*", () => new HttpResponse(null, { status: 200 })),
  http.post("*/api/v1/signup/family-group-lookups", async ({ request }) => {
    if (!currentMockScenario().branding.modules.includes("FAMILY_GROUP")) {
      return apiError("MODULE_DISABLED", "Module disabled", 404);
    }
    const body = (await request.json()) as SignupFamilyLookupRequest;
    const holder = normalized(body.holderName).trim().replaceAll(/\s+/gu, " ");
    const dog = normalized(body.dogName).trim();
    return holder === "marta roca" && dog === "kiwi"
      ? HttpResponse.json({ holderDisplayName: "Marta R.", result: "FOUND" })
      : HttpResponse.json({ result: "NOT_FOUND" });
  }),
  http.post("*/api/v1/signup", async ({ request }) => {
    const body = (await request.json()) as SignupRequest;
    if ((body.website ?? "").trim() !== "") {
      return new HttpResponse(null, { status: 202 });
    }
    const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
    const replay = signupReplays.get(`signup:${idempotencyKey}`);
    if (replay !== undefined) {
      return HttpResponse.json(replay, { status: 201 });
    }
    const scenario = currentMockScenario();
    if (!scenario.branding.signup.enabled || scenario.branding.status !== "ACTIVE") {
      return apiError("SIGNUP_CLOSED", "Signup closed", 422);
    }
    if (body.person.emails[0]?.startsWith("limit") === true) {
      return apiError("RATE_LIMITED", "Rate limited", 429, { "Retry-After": "120" });
    }
    const identity = normalisedIdentityDocument(body.person.idDocument);
    if (identity === undefined) {
      return apiError("INVALID_ID_DOCUMENT", "Invalid identity document", 400);
    }
    if (
      body.payment?.iban !== undefined &&
      body.payment.iban !== "" &&
      !validIban(body.payment.iban)
    ) {
      return apiError("INVALID_IBAN", "Invalid IBAN", 400);
    }
    if (!body.consents.privacyPolicy.accepted) {
      return validationError([{ code: "REQUIRED", field: "consents.privacyPolicy.accepted" }]);
    }
    // R-04-12, T-04-16: «Deixa-ho pendent» only with `signup.allowFamilyGroupPending`.
    if (
      body.familyGroupClaim?.leavePending === true &&
      signupConfiguration(request).allowFamilyGroupPending !== true
    ) {
      // The core's field code (E3-W08 round-2 question 3).
      return validationError([{ code: "NOT_ALLOWED", field: "familyGroupClaim.leavePending" }]);
    }
    if (body.consents.privacyPolicy.version !== "2026-09") {
      return apiError("CONSENT_VERSION_OUTDATED", "Consent version outdated", 422);
    }
    const plans = signupConfiguration(request).plans ?? [];
    if (
      body.planId === undefined ? plans.length > 0 : !plans.some((plan) => plan.id === body.planId)
    ) {
      return apiError("PLAN_NOT_AVAILABLE", "Plan not available", 422);
    }
    if (missingRequiredDogDocument(request, body.dog.documents)) {
      return apiError("DOG_DOCUMENT_REQUIRED", "Dog document required", 422);
    }
    if (body.dog.chip === "registered" || (body.dog.chip && submittedDogChips.has(body.dog.chip))) {
      return apiError("DOG_CHIP_ALREADY_REGISTERED", "Dog chip already registered", 422);
    }
    if (
      body.person.emails[0] === "pending@example.test" ||
      submittedSignupIdentities.has(identity)
    ) {
      return apiError("SIGNUP_ALREADY_PENDING", "Signup already pending", 422);
    }
    submittedSignupIdentities.add(identity);
    if (body.dog.chip) submittedDogChips.add(body.dog.chip);
    const checkoutRequired =
      scenario.signupStripe === true &&
      (body.payment?.initialMethod === undefined || body.payment.initialMethod === "CARD");
    const upfront = signupResultUpfront(
      submittedQuote(request, body.planId),
      body.payment?.firstMonthOption,
    );
    const result = {
      checkout: { required: checkoutRequired },
      memberId: "member-signup-357",
      signupToken: "mock-signup-token",
      ...(scenario.branding.modules.includes("BILLING") ? { upfront } : {}),
    };
    if (idempotencyKey !== "") signupReplays.set(`signup:${idempotencyKey}`, result);
    return HttpResponse.json(result, { status: 201 });
  }),
  http.post("*/api/v1/me/dogs/signup", async ({ request }) => {
    if (!request.headers.has("Authorization")) {
      return apiError("UNAUTHENTICATED", "Authentication required", 401);
    }
    const body = (await request.json()) as MemberDogSignupRequest;
    const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
    const replay = signupReplays.get(`add-dog:${idempotencyKey}`);
    if (replay !== undefined) {
      return HttpResponse.json(replay, { status: 201 });
    }
    // R-04-09 (api E5-T22): a plan outside the offer is 422; a member without a current plan must
    // request one (400 VALIDATION_ERROR on `planIdRequested`).
    const offer = signupConfiguration(request).plans ?? [];
    const requested = body.planIdRequested ?? undefined;
    if (requested === undefined) {
      if (offer.length > 0 && !offer.some((plan) => plan.current === true)) {
        return validationError([{ code: "REQUIRED", field: "planIdRequested" }]);
      }
    } else if (!offer.some((plan) => plan.id === requested)) {
      return apiError("PLAN_NOT_AVAILABLE", "Plan not available", 422);
    }
    // S04 §6 (E11-T13 round 2, ruling E138): a quote that would read one of two current prices of
    // a concept is refused on that plan, and nothing is written.
    if (
      currentMockScenario().signupPriceTwin === true &&
      requested === signupMemberFixture.planId
    ) {
      return apiErrorWithDetails("PRICE_OVERLAP", "Two current prices of one concept", 409, {
        concept: "MONTHLY_FEE",
        conflictingPriceId: "10000000-0000-4000-8000-0000000000f2",
        planId: requested,
        priceId: "10000000-0000-4000-8000-0000000000f1",
      });
    }
    if (missingRequiredDogDocument(request, body.documents)) {
      return apiError("DOG_DOCUMENT_REQUIRED", "Dog document required", 422);
    }
    if (body.dog.chip === "registered" || (body.dog.chip && submittedDogChips.has(body.dog.chip))) {
      return apiError("DOG_CHIP_ALREADY_REGISTERED", "Dog chip already registered", 422);
    }
    if (body.dog.chip) submittedDogChips.add(body.dog.chip);
    const scenario = currentMockScenario();
    const dogId = `dog-pending-${String(memberDogsState.dogs.length + 1)}`;
    // E36: screen 13 lists the member's own PENDING dog until the club validates it.
    memberDogsState = {
      ...memberDogsState,
      dogs: [
        ...memberDogsState.dogs,
        {
          ageYears: ageYears(
            // eslint-disable-next-line @typescript-eslint/no-deprecated -- Accept requests from earlier signup clients.
            body.dog.birthDate ?? body.dog.birthMonth ?? "",
            signupMockToday ?? scenario.signupToday ?? SIGNUP_MOCK_TODAY,
          ),
          breed: body.dog.breed,
          id: dogId,
          name: body.dog.name,
          sex: body.dog.sex,
          status: "PENDING",
        },
      ],
    };
    const quote = submittedQuote(
      request,
      requested ?? offer.find((plan) => plan.current === true)?.id,
    );
    const result = {
      checkout: {
        memberId: "member-signup-357",
        required:
          scenario.signupStripe === true &&
          (body.initialPaymentMethod === undefined || body.initialPaymentMethod === "CARD"),
      },
      dogId,
      ...(scenario.branding.modules.includes("BILLING")
        ? { upfront: signupResultUpfront(quote, body.additionalDogOption, { addDog: true }) }
        : {}),
    };
    if (idempotencyKey !== "") signupReplays.set(`add-dog:${idempotencyKey}`, result);
    return HttpResponse.json(result, { status: 201 });
  }),
  http.post("*/api/v1/checkout-sessions", async ({ request }) => {
    (await request.json()) as CheckoutSessionRequest;
    if (currentMockScenario().signupStripe !== true) {
      return apiError("PAYMENT_PROVIDER_NOT_ENABLED", "Payment provider not enabled", 422);
    }
    const key = request.headers.get("Idempotency-Key") ?? "";
    const replay = signupCheckouts.get(key);
    if (replay !== undefined) return HttpResponse.json(replay, { status: 201 });
    const sequence = signupCheckouts.size + 1;
    const checkoutSessionId =
      sequence === 1 ? "cs_mock_signup" : `cs_mock_signup_${String(sequence)}`;
    const checkout = {
      checkoutSessionId,
      checkoutUrl: `https://checkout.test/${checkoutSessionId}`,
    };
    if (key !== "") signupCheckouts.set(key, checkout);
    return HttpResponse.json(checkout, { status: 201 });
  }),
  http.put("*/api/v1/me/dogs/:id/instructor-note", async ({ params, request }) => {
    if (!currentMockScenario().branding.modules.includes("TASKS")) {
      return apiError("MODULE_DISABLED", "Module disabled", 404);
    }
    const dog = currentMemberDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as InstructorNoteRequest;
    if (body.text.length > 2000) {
      return validationError([{ code: "TOO_LONG", field: "text" }]);
    }
    const instructorNote = { text: body.text, updatedAt: "2026-09-06T16:00:00Z" };
    dog.instructorNote = instructorNote;
    return HttpResponse.json(instructorNote);
  }),
  http.put("*/api/v1/me/dogs/:id/photo", async ({ params, request }) => {
    const dog = currentMemberDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as PhotoRequest;
    dog.photoUrl = `https://files.example.test/${body.fileKey}`;
    return HttpResponse.json({ photoUrl: dog.photoUrl });
  }),
  http.post("*/api/v1/me/dogs/:id/documents", async ({ params, request }) => {
    const dog = currentMemberDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as DogDocumentUploadRequest;
    // R-03-15: a key of `census.dogDocumentTypes`, else 400 DOCUMENT_TYPE_UNKNOWN.
    const documentType = dogDocumentTypesCatalog.find((type) => type.key === body.type);
    if (documentType === undefined) {
      return apiError("DOCUMENT_TYPE_UNKNOWN", "Document type unknown", 422);
    }
    const existing = dog.documents.find((document) => document.type === body.type);
    const file = {
      id: `file-member-${String(existing?.files.length ?? 0)}-${dog.id}`,
      name: body.name,
      uploadedAt: "2026-09-06T16:00:00Z",
      url: `https://files.example.test/${body.fileKey}`,
    };
    const document: components["schemas"]["DogDocument"] = existing ?? {
      files: [],
      id: `document-member-${body.type.toLocaleLowerCase()}-${dog.id}`,
      state: "PENDING",
      type: body.type,
      typeLabel:
        meDogDocumentTypes(
          request.headers.get("Accept-Language"),
          currentMockScenario().branding,
        ).find((type) => type.key === documentType.key)?.label ?? documentType.key,
    };
    document.files = [...document.files, file];
    document.state = "RECEIVED";
    if (existing === undefined) {
      dog.documents = [...dog.documents, document];
    }
    return HttpResponse.json(document, { status: 201 });
  }),
  http.get("*/api/v1/country-profile/postal-codes/:code", ({ params }) => {
    const code = String(params.code);
    return HttpResponse.json(postalTownFixtures[code] ?? []);
  }),
  http.get("*/api/v1/parameters", ({ request }) => {
    const forbidden = parametersForbidden(request);
    if (forbidden !== undefined) return forbidden;
    const block = new URL(request.url).searchParams.get("block");
    const response = visibleParameters();
    return HttpResponse.json({
      ...response,
      blocks:
        block === null ? response.blocks : response.blocks.filter((item) => item.key === block),
    });
  }),
  http.get<{ key: string }, never, Parameter | ApiErrorResponse>(
    "*/api/v1/parameters/:key",
    ({ params, request }) => {
      const key = params.key;
      const locale = request.headers.get("Accept-Language")?.split(/[-,]/u)[0] ?? "ca";
      const scenario = currentMockScenario();
      // MATRIU_PERMISOS: an INSTRUCTOR (R-06-15, R-07-14), a MEMBER (screen 13, S03 25-09) or an
      // impersonation gets 403.
      const forbidden = parametersForbidden(request);
      if (forbidden !== undefined) return forbidden;
      const configured = findParameter(key);
      if (configured !== undefined) {
        if (
          configured.module !== undefined &&
          !scenario.branding.modules.includes(configured.module)
        ) {
          return apiError("MODULE_DISABLED", "Module disabled", 404);
        }
        return HttpResponse.json(
          key === "inactivity.cancelBookingsOnApproval" &&
            scenario.lifecycle === "inactivityNoCancelBookings"
            ? { ...configured, value: false }
            : configured,
        );
      }
      const base: Omit<Parameter, "key" | "label" | "type" | "value" | "version"> = {
        block: "general",
        constraints: {},
        default: null,
        editableBy: "CLUB",
        help: "",
        history: [],
        isOverride: true,
      };
      if (key === "levels.enabled") {
        return HttpResponse.json<Parameter>({
          ...base,
          key,
          label: "Nivells",
          type: "BOOLEAN",
          value: scenario.levelsEnabled ?? true,
          version: 1,
        });
      }
      if (key === "classes.maxInstructorsPerClass") {
        return HttpResponse.json<Parameter>({
          ...base,
          constraints: { max: 4, min: 1 },
          default: 1,
          key,
          label: "Instructors per classe",
          type: "INT",
          value: scenario.maxInstructorsPerClass ?? 1,
          version: 1,
        });
      }
      if (key === "classes.slotMinutes") {
        return HttpResponse.json<Parameter>({
          ...base,
          default: 10,
          editableBy: "PLATFORM",
          key,
          label: "Granularitat de les franges",
          type: "DURATION",
          value: 10,
          version: 1,
        });
      }
      if (key === "files.maxSizeMb") {
        return HttpResponse.json<Parameter>({
          ...base,
          default: 25,
          editableBy: "PLATFORM",
          key,
          label: "Mida màxima per fitxer",
          type: "INT",
          value: 25,
          version: 1,
        });
      }
      // CATALEG_PARAMETRES «Fitxers» and the S10 proposal (E6-W02: the attachment picker's limits).
      if (key === "files.allowedTypes") {
        const value = ["image/*", "video/mp4", "video/quicktime", "application/pdf"];
        return HttpResponse.json<Parameter>({
          ...base,
          default: value,
          editableBy: "PLATFORM",
          key,
          label: "Tipus de fitxer admesos",
          type: "LIST",
          value,
          version: 1,
        });
      }
      if (key === "files.maxAttachmentsPerEntity") {
        return HttpResponse.json<Parameter>({
          ...base,
          default: 10,
          editableBy: "PLATFORM",
          key,
          label: "Adjunts per element",
          type: "INT",
          value: 10,
          version: 1,
        });
      }
      if (key === "billing.entryFeePerDog") {
        return HttpResponse.json<Parameter>({
          ...base,
          key,
          label: "Entrada per gos",
          type: "MONEY",
          value: { amountMinor: 10000, currency: "EUR" },
          version: 1,
        });
      }
      // CATALEG_PARAMETRES «Quotes i remesa» (R-12-06): the day of M+1 a run moves the next receipt to.
      if (key === "billing.nextInvoiceDayOfMonth") {
        if (!scenario.branding.modules.includes("BILLING")) {
          return apiError("MODULE_DISABLED", "Module disabled", 404);
        }
        return HttpResponse.json<Parameter>({
          ...base,
          constraints: { max: 28, min: 1 },
          default: 1,
          key,
          label: "Dia del proper rebut",
          module: "BILLING",
          type: "INT",
          // The plan change reads the same value (E164 (e)).
          value: billingDayState.nextInvoiceDayOfMonth,
          version: 1,
        });
      }
      // CATALEG_PARAMETRES «Quotes i remesa» (R-12-26): the accounting export's default format.
      if (key === "billing.accountingExportFormat") {
        if (!scenario.branding.modules.includes("BILLING")) {
          return apiError("MODULE_DISABLED", "Module disabled", 404);
        }
        return HttpResponse.json<Parameter>({
          ...base,
          constraints: { values: ["CSV", "XLSX"] },
          default: "CSV",
          key,
          label: "Format de l'export comptable",
          module: "BILLING",
          type: "ENUM",
          value: "CSV",
          version: 1,
        });
      }
      if (key === "census.dogDocumentTypes") {
        // CATALEG_PARAMETRES: `[{key, label: localizedText, required}]` (the ADMIN's editable map).
        return HttpResponse.json<Parameter>({
          ...base,
          key,
          label: "Documents",
          type: "JSON",
          value: structuredClone(dogDocumentTypesCatalog),
          version: 2,
        });
      }
      if (key === "signup.text.imageConsent") {
        const club = scenario.branding.club.name;
        const contact = `contact@${scenario.branding.club.slug ?? "club"}.example.test`;
        const text =
          locale === "es"
            ? `Autorizo a ${club} a tomar fotografías y vídeos en los que aparezcamos mi perro o yo durante las clases, entrenamientos y actividades del club, y a publicarlos en los canales del club con la única finalidad de dar a conocer su actividad. Puedo retirar esta autorización en cualquier momento desde mi perfil o escribiendo a ${contact}; la retirada no afecta a publicaciones anteriores.`
            : locale === "en"
              ? `I authorize ${club} to take photographs and videos showing me or my dog during club classes, training sessions and activities, and to publish them on club channels solely to explain the club's activity. I can withdraw this authorization at any time from my profile or by writing to ${contact}; withdrawal does not affect earlier publications.`
              : `Autoritzo ${club} a fer fotografies i vídeos on aparegui jo i/o el meu gos durant les classes, entrenaments i activitats del club, i a publicar-los als canals del club amb l'única finalitat de donar a conèixer l'activitat del club. Puc retirar aquesta autorització en qualsevol moment des del meu perfil o escrivint a ${contact}; la retirada no afecta les publicacions fetes abans.`;
        return HttpResponse.json<Parameter>({
          ...base,
          key,
          label: "Autorització d'imatge",
          type: "TEXT",
          value: text,
          version: 3,
        });
      }
      return apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400);
    },
  ),
  http.put("*/api/v1/parameters/:key", async ({ params, request }) => {
    const forbidden = parametersForbidden(request);
    if (forbidden !== undefined) return forbidden;
    const current = findParameter(String(params.key));
    if (current === undefined) {
      return apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400);
    }
    if (current.editableBy !== "CLUB") {
      return apiError("PLATFORM_ONLY", "Platform-only parameter", 403);
    }
    if (
      current.module !== undefined &&
      !currentMockScenario().branding.modules.includes(current.module)
    ) {
      return apiError("MODULE_DISABLED", "Module disabled", 404);
    }
    const body = (await request.json()) as ParameterUpdate;
    if (body.version !== current.version) {
      return apiError("STALE_VERSION", "Stale parameter version", 409);
    }
    const next = changedParameter(current, body.value, body.reason);
    replaceParameter(next);
    return HttpResponse.json(next);
  }),
  http.delete("*/api/v1/parameters/:key", ({ params, request }) => {
    const forbidden = parametersForbidden(request);
    if (forbidden !== undefined) return forbidden;
    const current = findParameter(String(params.key));
    if (current === undefined) {
      return apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400);
    }
    if (current.editableBy !== "CLUB") {
      return apiError("PLATFORM_ONLY", "Platform-only parameter", 403);
    }
    const next = changedParameter(current, current.default);
    next.isOverride = false;
    replaceParameter(next);
    return HttpResponse.json(next);
  }),
  http.get("*/api/v1/parameters/:key/history", ({ params, request }) => {
    const forbidden = parametersForbidden(request);
    if (forbidden !== undefined) return forbidden;
    const current = findParameter(String(params.key));
    return current === undefined
      ? apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400)
      : HttpResponse.json(current.history);
  }),
  http.get("*/api/v1/club", ({ request }) => {
    const branding = currentMockScenario().branding;
    // The club's texts in its default locale (no reader language), as `ClubLegal` carries them.
    const legal = signupConfiguration(new Request(request.url)).legal;
    const office = branding.club.legalAddress;
    // As the api (E5-T16): every optional block is sent, `null` when the club has none.
    const settings: ClubSettings = {
      address:
        office === null
          ? null
          : {
              city: office.city,
              country: branding.countryProfile.code,
              postalCode: office.postalCode,
              region: null,
              street: office.street,
            },
      contactEmail: null,
      contactPhone: null,
      countryProfile: branding.countryProfile.code,
      currency: branding.currency,
      defaultLocale: branding.defaultLocale,
      displayCity: branding.club.city ?? null,
      domains: [],
      id: "00000000-0000-4000-8000-000000000002",
      lastChange: null,
      legal:
        legal === undefined
          ? null
          : {
              imageConsentText: legal.imageConsentText,
              imageConsentTextI18n: { [branding.defaultLocale]: legal.imageConsentText },
              legalTextsVersion: legal.legalTextsVersion,
              privacyPolicyUrl: legal.privacyPolicyUrl,
            },
      legalName: branding.club.legalName ?? null,
      locales: branding.locales,
      modules: branding.modules,
      name: branding.club.name,
      paymentProviders: clubPaymentProviders(),
      pwa: null,
      // `ClubSummary.slug` is null only on a product host, which has no club settings to read.
      slug: branding.club.slug ?? "",
      status: branding.status,
      taxId: branding.club.taxId ?? null,
      theme: branding.theme,
      timeZone: branding.timeZone,
      version: 1,
      websiteUrl: null,
    };
    return HttpResponse.json(settings);
  }),
  http.get("*/api/v1/club/opening-hours", () => {
    const current = findParameter("club.openingHours");
    return current === undefined
      ? apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400)
      : HttpResponse.json(current);
  }),
  http.put("*/api/v1/club/opening-hours", async ({ request }) => {
    const current = findParameter("club.openingHours");
    if (current === undefined) {
      return apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400);
    }
    const body = (await request.json()) as OpeningHoursUpdate;
    if (body.version !== current.version) {
      return apiError("STALE_VERSION", "Stale opening-hours version", 409);
    }
    const next = changedParameter(current, body.value, body.reason);
    replaceParameter(next);
    return HttpResponse.json(next);
  }),
  http.get("*/api/v1/club/holidays", () => {
    const current = findParameter("club.holidays");
    return current === undefined
      ? apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400)
      : HttpResponse.json(current);
  }),
  http.put("*/api/v1/club/holidays", async ({ request }) => {
    const current = findParameter("club.holidays");
    if (current === undefined) {
      return apiError("UNKNOWN_PARAMETER", "Unknown parameter", 400);
    }
    const body = (await request.json()) as HolidaysUpdate;
    if (body.version !== current.version) {
      return apiError("STALE_VERSION", "Stale holidays version", 409);
    }
    const next = changedParameter(current, body.value, body.reason);
    replaceParameter(next);
    return HttpResponse.json(next);
  }),
  http.put("*/api/v1/club/modules/:module", async ({ params, request }) => {
    const module = String(params.module);
    if (!["FAQ", "PUSH", "LEARN_LINK"].includes(module)) {
      return apiError("PLATFORM_ONLY", "Platform-only module", 403);
    }
    const body = (await request.json()) as ModuleUpdate;
    const modules = currentMockScenario().branding.modules;
    return HttpResponse.json({
      modules: body.enabled
        ? [...new Set([...modules, module])]
        : modules.filter((candidate) => candidate !== module),
    });
  }),
  http.get("*/api/v1/me/sessions", () => HttpResponse.json(currentMockScenario().sessions)),
  http.delete("*/api/v1/me/sessions/:id", () => new HttpResponse(null, { status: 200 })),
  http.post("*/auth/magic-link", async ({ request }) => {
    const body = (await request.json()) as MagicLinkRequest;
    if (currentMockScenario().rateLimited === true || body.email.startsWith("limit")) {
      return apiError("RATE_LIMITED", "Rate limited", 429, { "Retry-After": "120" });
    }
    return new HttpResponse(null, { status: 202 });
  }),
  http.post("*/auth/handoff", () =>
    HttpResponse.json(
      {
        code: "mock-handoff-code",
        url: "http://127.0.0.1:4174/entrar?handoff=mock-handoff-code",
      },
      { status: 201 },
    ),
  ),
  http.post("*/oauth2/session", () =>
    HttpResponse.json({ redirectUrl: "/products?authorization=complete" }),
  ),
  http.post("*/oauth2/revoke", () => {
    // `signedOutUntilLogin`: the revoked session's cookie is gone, so the next restore is refused.
    if (currentMockScenario().signedOutUntilLogin === true) {
      mockBrowserStorage()?.removeItem(MOCK_SIGNED_IN_KEY);
    }
    return new HttpResponse(null, { status: 200 });
  }),
  http.get("*/oauth2/authorize", ({ request }) =>
    HttpResponse.redirect(new URL("/products?authorization=complete", request.url), 302),
  ),
  http.get("*/connect/logout", ({ request }) => {
    const requested = new URL(request.url).searchParams.get("post_logout_redirect_uri");
    const destination = requested === null ? new URL("/login", request.url) : new URL(requested);
    return HttpResponse.redirect(destination, 302);
  }),
  http.post("*/oauth2/token", async ({ request }) => {
    const form = new URLSearchParams(await request.text());
    const grant = form.get("grant_type");
    const scenario = currentMockScenario();
    // S01 R-01-02 (ruling E157, api E11-T19): the console's product host (a branding without a
    // club) signs `clubs-admin` in only for an AGILITYHUB_ADMIN; any other account is `403
    // PLATFORM_ONLY`, and it never got a refresh cookie on that host (`400 REFRESH_EXPIRED`).
    const refusedOnProductHost =
      form.get("client_id") === "clubs-admin" &&
      scenario.branding.club.slug === null &&
      !scenario.me.account.platformRoles.includes("AGILITYHUB_ADMIN");
    if (refusedOnProductHost && grant === "refresh_token") {
      return apiError("REFRESH_EXPIRED", "No session", 400);
    }
    if (grant === "urn:agilityhub:grant:magic-link") {
      const token = form.get("token") ?? "";
      if (scenario.invalidMagicLink === true || token === "invalid") {
        return apiError("MAGIC_LINK_INVALID", "Magic link invalid", 400);
      }
      if (refusedOnProductHost) return apiError("PLATFORM_ONLY", "Platform accounts only", 403);
      resetPasswordMarkUntil = token.startsWith("reset")
        ? Date.now() + RESET_PASSWORD_MARK_MS
        : undefined;
      return HttpResponse.json(mockTokens());
    }
    if (grant === "urn:agilityhub:grant:handoff") {
      const token = form.get("token") ?? "";
      if (token === "invalid" || handoffRedeemed(token)) {
        // T-01-12: a code is redeemed once; a second use is `400 HANDOFF_INVALID`.
        return apiError("HANDOFF_INVALID", "Handoff invalid", 400);
      }
      // FE-03: after the code's own checks and before `PLATFORM_ONLY`, as the api answers; never
      // for an «Entra com l'abonat» code. The host holds a session unless it never got a cookie
      // (`signedOutUntilLogin` before the sign-in, or a non-platform account on the product host).
      const hostHoldsSession =
        !refusedOnProductHost &&
        (scenario.signedOutUntilLogin !== true ||
          mockBrowserStorage()?.getItem(MOCK_SIGNED_IN_KEY) === "1");
      if (token.startsWith(OTHER_ACCOUNT_HANDOFF_PREFIX) && hostHoldsSession) {
        return apiError(
          "HANDOFF_SESSION_CONFLICT",
          "Another account's session is on this host",
          409,
        );
      }
      if (refusedOnProductHost) return apiError("PLATFORM_ONLY", "Platform accounts only", 403);
      if (token.startsWith(IMPERSONATION_HANDOFF_PREFIX)) {
        redeemHandoff(token);
        return HttpResponse.json(
          mockImpersonationTokens(token.startsWith(IMPERSONATION_HANDOFF_PREFIX + "bookings-")),
        );
      }
      return HttpResponse.json(mockTokens());
    }
    if (grant === "password") {
      if (scenario.rateLimited === true) {
        return apiError("LOGIN_LOCKED", "Login locked", 429, { "Retry-After": "120" });
      }
      if (form.get("password") === "wrong-password") {
        return apiError("INVALID_CREDENTIALS", "Invalid credentials", 401);
      }
      if (refusedOnProductHost) return apiError("PLATFORM_ONLY", "Platform accounts only", 403);
    }
    if (scenario.signedOutUntilLogin === true) {
      // No refresh cookie until this browser signs in with its password: the restore is `400
      // REFRESH_EXPIRED`, as the api answers a refresh without its cookie.
      if (grant === "refresh_token" && mockBrowserStorage()?.getItem(MOCK_SIGNED_IN_KEY) !== "1") {
        return apiError("REFRESH_EXPIRED", "No session", 400);
      }
      mockBrowserStorage()?.setItem(MOCK_SIGNED_IN_KEY, "1");
    }
    return HttpResponse.json(mockTokens());
  }),
  http.get("*/api/v1/audit-entries", async ({ request }) => {
    await delay(80);
    const page = auditPage(
      request,
      currentMockScenario().supportAccesses === true
        ? [...(supportAuditEntries() as AuditEntryListItem[]), ...auditEntries]
        : auditEntries,
    );
    return page === undefined
      ? apiError("INVALID_FILTER", "Invalid audit filter", 400)
      : HttpResponse.json(page);
  }),
  http.get("*/api/v1/audit-entries/filter-values", ({ request }) => {
    const url = new URL(request.url);
    const field = url.searchParams.get("field") ?? "";
    const filters = parseFilters(url);
    if (
      auditFilterLabels[field] === undefined ||
      filters === undefined ||
      filters.some((filter) => auditFilterLabels[filter.field] === undefined)
    ) {
      return apiError("INVALID_FILTER", "Invalid audit filter", 400);
    }
    const filtered = filterItems(
      auditEntries,
      filters.filter((filter) => filter.field !== field),
      auditValues,
    );
    return filtered === undefined
      ? apiError("INVALID_FILTER", "Invalid audit filter", 400)
      : HttpResponse.json({ field, values: facetValues(filtered, field, auditValues) });
  }),
  http.get("*/api/v1/audit-entries/export", ({ request }) => {
    const page = auditPage(request, auditEntries);
    return page === undefined
      ? apiError("INVALID_FILTER", "Invalid audit filter", 400)
      : listExport(
          request,
          "audit-entries",
          page.totalItems,
          "00000000-0000-4000-8000-000000000402",
        );
  }),
  // S07 D7 and registrants exports (ADMIN), with the rows of the same `q` and filters as the list.
  http.get("*/api/v1/activities/export", ({ request }) => {
    const rows = activityExportRows(request);
    return typeof rows === "number"
      ? listExport(request, "activities", rows, "00000000-0000-4000-8000-000000000407")
      : rows;
  }),
  http.get("*/api/v1/activity-registrations/export", ({ request }) => {
    const rows = registrationExportRows(request);
    return typeof rows === "number"
      ? listExport(request, "activity-registrations", rows, "00000000-0000-4000-8000-000000000408")
      : rows;
  }),
  // S09 ring-usage register export (ADMIN, S14 R-14-12), same `q`, filters and columns as the list.
  http.get("*/api/v1/training-bookings/export", ({ request }) => {
    const rows = trainingBookingExportRows(request);
    return typeof rows === "number"
      ? listExport(request, "training-bookings", rows, "00000000-0000-4000-8000-000000000409")
      : rows;
  }),
  http.get("*/api/v1/audit-entries/:id", ({ params }) => {
    const item = auditEntries.find((entry) => entry.id === String(params.id));
    if (item === undefined) return apiError("NOT_FOUND", "Audit entry not found", 404);
    const detail: AuditEntry = {
      ...item,
      eventIds: ["00000000-0000-4000-8000-000000000501"],
      traceId: "00000000-0000-4000-8000-000000000601",
    };
    return HttpResponse.json(detail);
  }),
  // S14 R-14-13 (E11-W01): every member-data package is asynchronous. The job is caller-owned,
  // followed through `GET /exports/{id}` and built as a ZIP; a member can ask once every 24 h.
  http.post("*/api/v1/me/data-export", () => {
    const scenario = currentMockScenario();
    if (scenario.me.impersonation !== undefined) {
      return apiError("IMPERSONATION_DENIED", "Impersonation tokens cannot export data", 403);
    }
    const memberId = scenario.me.membership?.memberId;
    if (memberId === undefined || scenario.me.membership?.roles.includes("MEMBER") !== true) {
      return apiError("FORBIDDEN", "Forbidden", 403);
    }
    return memberDataExport(memberId, true);
  }),
  http.post("*/api/v1/members/:id/data-export", async ({ params, request }) => {
    // S17 R-17-10: every personal-data export is closed to a support access.
    if (isSupportToken(request)) {
      return apiError("SUPPORT_RESTRICTED", "Not with a support access", 403);
    }
    const memberId = String(params.id);
    const refused = privacyMemberRefusal(memberId);
    if (refused !== undefined) return refused;
    if (memberId === ERASED_MEMBER_ID) return apiError("MEMBER_ERASED", "Member erased", 409);
    const body = (await request.json()) as components["schemas"]["DataExportInput"];
    if (typeof body.deliverToMember !== "boolean") {
      return apiErrorWithDetails("VALIDATION_ERROR", "Validation failed", 400, {
        field: "deliverToMember",
      });
    }
    return memberDataExport(memberId, false);
  }),
  // S14 R-14-18: full, append-only consent history. `ipHash` is present only where the api stores
  // it; absent optional fields stay absent (INC-08), never invented as `null`.
  http.get("*/api/v1/members/:id/consents", ({ params }) => {
    const memberId = String(params.id);
    const refused = privacyMemberRefusal(memberId);
    if (refused !== undefined) return refused;
    return HttpResponse.json([
      {
        at: "2023-02-14T10:00:00Z",
        granted: true,
        locale: "ca",
        source: "SIGNUP",
        type: "PRIVACY_POLICY",
        version: "2023-01",
      },
      {
        at: "2026-09-01T08:15:00Z",
        granted: false,
        ipHash: "mock-ip-hash",
        locale: "ca",
        source: "PROFILE",
        type: "IMAGE_USE",
        version: "2026-09",
      },
    ] satisfies components["schemas"]["ConsentHistoryEntry"][]);
  }),
  // S14 R-14-14: role and tenant checks first; then eligibility, the one live request and its
  // cancellation. The blocked response uses the api's top-level code and `details.reasons[]`.
  http.get("*/api/v1/members/:id/erasure", ({ params }) => {
    const memberId = String(params.id);
    const refused = privacyMemberRefusal(memberId);
    if (refused !== undefined) return refused;
    const erasure = memberErasureRequests.get(memberId);
    return erasure === undefined
      ? apiError("NOT_FOUND", "Erasure request not found", 404)
      : HttpResponse.json(erasure);
  }),
  http.post("*/api/v1/members/:id/erasure", async ({ params, request }) => {
    const memberId = String(params.id);
    const refused = privacyMemberRefusal(memberId);
    if (refused !== undefined) return refused;
    if (memberId === ERASED_MEMBER_ID) return apiError("MEMBER_ERASED", "Member erased", 409);
    if (memberErasureRequests.has(memberId)) {
      return apiError("ERASURE_ALREADY_REQUESTED", "Erasure already requested", 409);
    }
    const overview = lifecycleMemberOverview(memberId);
    if (overview?.member.status !== "LEFT") {
      return apiErrorWithDetails("ERASURE_BLOCKED", "Erasure blocked", 422, {
        reasons: ["MEMBER_NOT_LEFT"],
      });
    }
    const body = (await request.json()) as ErasureInput;
    const erasure: ErasureRequest = {
      accountId: "10000000-0000-4000-8000-000000000002",
      blockReasons: [],
      clubId: "50000000-0000-4000-8000-000000000001",
      clubIds: ["50000000-0000-4000-8000-000000000001"],
      executeAt: "2026-10-31T09:00:00Z",
      id: "72000000-0000-4000-8000-000000000001",
      memberIds: [overview.member.id],
      ...(body.reason === undefined || body.reason === "" ? {} : { reason: body.reason }),
      requestedAt: "2026-10-18T09:00:00Z",
      requestedByAccountId: "10000000-0000-4000-8000-000000000001",
      scope: "MEMBER",
      source: "ADMIN",
      status: "SCHEDULED",
      version: 1,
    };
    memberErasureRequests.set(memberId, erasure);
    return HttpResponse.json(erasure, { status: 201 });
  }),
  http.delete("*/api/v1/members/:id/erasure", ({ params }) => {
    const memberId = String(params.id);
    const refused = privacyMemberRefusal(memberId);
    if (refused !== undefined) return refused;
    const erasure = memberErasureRequests.get(memberId);
    if (erasure === undefined) return apiError("NOT_FOUND", "Erasure request not found", 404);
    if (erasure.status !== "SCHEDULED" && erasure.status !== "BLOCKED") {
      return apiErrorWithDetails("INVALID_STATE", "Invalid erasure state", 409, {
        scope: erasure.scope,
        status: erasure.status,
      });
    }
    memberErasureRequests.delete(memberId);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get("*/api/v1/members/:id/audit-entries", async ({ request }) => {
    await delay(80);
    const memberEntries = auditEntries.filter(
      (entry) =>
        entry.memberId === "00000000-0000-4000-8000-000000000087" ||
        entry.impersonatedMemberId === "00000000-0000-4000-8000-000000000087",
    );
    const page = auditPage(request, memberEntries);
    return page === undefined
      ? apiError("INVALID_FILTER", "Invalid audit filter", 400)
      : HttpResponse.json(page);
  }),
  // S14 T-14-26 (INC-21): the list carries no `downloadUrl` (api `ExportQueries`); only
  // `GET /exports/{id}` does, and on local storage it is the api's own signed route, which also
  // needs the bearer.
  http.get("*/api/v1/exports", ({ request }) => {
    exportPolls += 1;
    // `kind` filters the caller's jobs as the api does (E8-W04 round 2: D6's ACCOUNTING job).
    const kind = new URL(request.url).searchParams.get("kind");
    if (exportPolls >= 2) {
      exportJobsState = exportJobsState.map((job) =>
        job.status === "QUEUED" || job.status === "RUNNING"
          ? {
              ...job,
              expiresAt: EXPORT_DOWNLOAD_EXPIRES_AT,
              fileName: exportJobFileName(job),
              progressPct: 100,
              ...(job.kind === "MEMBER_DATA" ? {} : { rows: queuedExportRows.get(job.id) ?? 0 }),
              status: "READY",
            }
          : job,
      );
    }
    const owned = exportJobsState.filter((job) => !exportOwnedByAnother(job.id));
    return HttpResponse.json(kind === null ? owned : owned.filter((job) => job.kind === kind));
  }),
  http.get("*/api/v1/exports/:id/download", ({ params, request }) => {
    const job = exportJobsState.find((item) => item.id === String(params.id));
    if (job?.status !== "READY" || exportOwnedByAnother(job.id)) {
      return apiError("NOT_FOUND", "Export not found", 404);
    }
    if (!/^Bearer \S+$/u.test(request.headers.get("Authorization") ?? "")) {
      return apiError("UNAUTHENTICATED", "Authentication required", 401);
    }
    const query = new URL(request.url).searchParams;
    if (
      query.get("signature") !== exportDownloadSignature(job.id) ||
      query.get("expires") !== String(EXPORT_DOWNLOAD_EXPIRES)
    ) {
      return apiError("FORBIDDEN", "Invalid download signature", 403);
    }
    const pdf = job.format === "PDF";
    const zip = job.format === "ZIP";
    return new HttpResponse(
      zip ? new Uint8Array([0x50, 0x4b, 0x03, 0x04]) : mockExportBody(pdf ? "pdf" : "xlsx"),
      {
        headers: {
          "Content-Disposition": `attachment; filename="${job.fileName ?? exportJobFileName(job)}"`,
          "Content-Type": zip
            ? "application/zip"
            : pdf
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      },
    );
  }),
  http.get("*/api/v1/exports/:id", ({ params }) => {
    const id = String(params.id);
    let job = exportJobsState.find((item) => item.id === id);
    if (job === undefined || exportOwnedByAnother(id)) {
      return apiError("NOT_FOUND", "Export not found", 404);
    }
    if (job.kind === "MEMBER_DATA" && (job.status === "QUEUED" || job.status === "RUNNING")) {
      const polls = (exportDetailPolls.get(id) ?? 0) + 1;
      exportDetailPolls.set(id, polls);
      const updatedJob: ExportJob =
        polls >= 2
          ? {
              ...job,
              expiresAt: EXPORT_DOWNLOAD_EXPIRES_AT,
              fileName: exportJobFileName(job),
              progressPct: 100,
              status: "READY",
            }
          : { ...job, progressPct: 50, status: "RUNNING" };
      job = updatedJob;
      exportJobsState = exportJobsState.map((item) => (item.id === id ? updatedJob : item));
    }
    return HttpResponse.json(
      job.status === "READY"
        ? {
            ...job,
            downloadUrl: `/api/v1/exports/${job.id}/download?expires=${String(EXPORT_DOWNLOAD_EXPIRES)}&signature=${exportDownloadSignature(job.id)}`,
          }
        : job,
    );
  }),
  http.get("*/api/v1/members", async ({ request }) => {
    await delay(120);
    const url = new URL(request.url);
    const filters = parseFilters(url);
    const projection = fieldsProjection<MemberListItem>(url, MEMBER_LIST_FIELDS, ["id"]);
    if (
      filters === undefined ||
      projection === undefined ||
      filters.some((filter) => memberFilterLabels[filter.field] === undefined)
    ) {
      return apiError("INVALID_FILTER", "Invalid member filter", 400);
    }
    const searched = filterMembersBySearch(censusMembers, url.searchParams.get("q") ?? "");
    const filtered = filterItems(searched, filters, memberValues);
    if (filtered === undefined) {
      return apiError("INVALID_FILTER", "Invalid member filter", 400);
    }
    const sorted = sortMembers(filtered, url.searchParams.getAll("sort"));
    const { page, size } = pagination(url);
    const scenario = currentMockScenario();
    const channel = scenario.unlabelledPaymentChannel;
    const today = signupMockToday ?? scenario.signupToday ?? SIGNUP_MOCK_TODAY;
    const items = sorted
      .slice(page * size, (page + 1) * size)
      .map((item) => {
        if (item.birthDate == null || item.birthDate > today) return item;
        const birthday = item.birthDate.slice(5);
        const years = Number(today.slice(0, 4)) - Number(item.birthDate.slice(0, 4));
        return { ...item, age: years - (birthday > today.slice(5) ? 1 : 0), birthday };
      })
      .map((item) =>
        channel === undefined || item.paymentMethod?.type !== "MANUAL"
          ? item
          : { ...item, paymentMethod: { ...item.paymentMethod, channel } },
      );
    return HttpResponse.json({
      appliedFilters: appliedFilters(filters, memberFilterLabels, (filter) =>
        labelForValue(censusMembers, filter.field, filter.value, memberValues),
      ),
      items: projection === null ? items : items.map(projection),
      page,
      size,
      totalItems: sorted.length,
      totalPages: Math.ceil(sorted.length / size),
    });
  }),
  http.get("*/api/v1/members/filter-values", ({ request }) => {
    const url = new URL(request.url);
    const field = url.searchParams.get("field") ?? "";
    const filters = parseFilters(url);
    if (
      memberFilterLabels[field] === undefined ||
      filters === undefined ||
      filters.some((filter) => memberFilterLabels[filter.field] === undefined)
    ) {
      return apiError("INVALID_FILTER", "Invalid member filter", 400);
    }
    const searched = filterMembersBySearch(censusMembers, url.searchParams.get("q") ?? "");
    const filtered = filterItems(
      searched,
      filters.filter((filter) => filter.field !== field),
      memberValues,
    );
    return filtered === undefined
      ? apiError("INVALID_FILTER", "Invalid member filter", 400)
      : HttpResponse.json({ field, values: facetValues(filtered, field, memberValues) });
  }),
  http.get("*/api/v1/members/export", ({ request }) => {
    const url = new URL(request.url);
    const filters = parseFilters(url);
    const filtered =
      filters === undefined ||
      filters.some((filter) => memberFilterLabels[filter.field] === undefined)
        ? undefined
        : filterItems(
            filterMembersBySearch(censusMembers, url.searchParams.get("q") ?? ""),
            filters,
            memberValues,
          );
    return filtered === undefined
      ? apiError("INVALID_FILTER", "Invalid member filter", 400)
      : listExport(request, "members", filtered.length, "00000000-0000-4000-8000-000000000403");
  }),
  http.get("*/api/v1/members/:id/overview", ({ params }) => {
    // S14 R-14-15: an erased member's record is read with what the api keeps.
    if (String(params.id) === ERASED_MEMBER_ID) return HttpResponse.json(erasedMemberOverview());
    const lifecycleOverview = lifecycleMemberOverview(String(params.id));
    if (lifecycleOverview === undefined) return apiError("NOT_FOUND", "Member not found", 404);
    // S03 T-03-34 (R-03-30): with BILLING off the api sends no invoices, next invoice or
    // payment method. S04 R-04-06: a readmission waiting for D2 is `PENDING` again.
    const overview =
      currentMockScenario().memberReadmissionPending === true
        ? {
            ...lifecycleOverview,
            member: { ...lifecycleOverview.member, status: "PENDING" as const },
          }
        : lifecycleOverview;
    if (currentMockScenario().branding.modules.includes("BILLING")) {
      return HttpResponse.json(overview);
    }
    const withoutBilling = { ...overview, member: { ...overview.member } };
    delete withoutBilling.recentInvoices;
    delete withoutBilling.nextInvoice;
    delete withoutBilling.member.paymentMethod;
    return HttpResponse.json(withoutBilling);
  }),
  http.get("*/api/v1/members/:id", ({ params }) => {
    const id = String(params.id);
    const signupView = currentSignupReview();
    if (id === signupView.member.id) {
      return HttpResponse.json({
        ...signupView.member,
        familyGroupId: "47000000-0000-4000-8000-000000000001",
      });
    }
    return id === censusRecordState.memberOverview.member.id
      ? HttpResponse.json(censusRecordState.memberOverview.member)
      : apiError("NOT_FOUND", "Member not found", 404);
  }),
  http.patch("*/api/v1/members/:id", async ({ params, request }) => {
    const erased = erasedMemberRefusal(String(params.id));
    if (erased !== undefined) return erased;
    const signupView = currentSignupReview();
    if (String(params.id) === signupView.member.id) {
      const body = (await request.json()) as MemberPatchRequest;
      const member = signupView.member;
      if (body.version !== member.version) {
        return apiError("STALE_VERSION", "Stale version", 409);
      }
      // R-04-06 (E38): the readmission matched on the document, so it cannot change while pending.
      if (signupView.signup.readmission && body.idDocument !== undefined) {
        return HttpResponse.json<ApiErrorResponse>(
          {
            code: "INVALID_STATE",
            details: { reason: "READMISSION_PENDING" },
            message: "Invalid state",
            traceId: "mock-trace-id",
          },
          { status: 409 },
        );
      }
      const { consents, contactEmails, paymentMethod, ...memberPatch } = body;
      // `signup.planIdRequested` is not edited from D2 (the requested plan is read-only there).
      delete memberPatch.signup;
      if (paymentMethod !== undefined) {
        // R-04-19: the method of an add-dog's ACTIVE member is changed on D10, not here.
        if (member.status !== "PENDING")
          return validationError([{ code: "READ_ONLY", field: "paymentMethod" }]);
        // R-04-10: only an assignable method of the view (an enabled provider's, as GET /signup offers it).
        const assignable = signupReviewMethods(request, signupView).some(
          (option) => option.assignable && option.type === paymentMethod.type,
        );
        if (!assignable)
          return apiError("PAYMENT_METHOD_NOT_AVAILABLE", "Payment method not available", 422);
      }
      // E38 (the api's `MemberService.edit`): a readmission's edits change the submitted values;
      // `member` stays the LEFT record until the validation applies them.
      const readmission = signupView.readmission;
      const person =
        readmission === undefined ? member : withReadmissionValues(member, readmission.submitted);
      const payment =
        paymentMethod === undefined ? undefined : signupPaymentMethod(person, paymentMethod);
      const updated: components["schemas"]["Member"] = {
        ...person,
        ...memberPatch,
        ...(contactEmails === undefined
          ? {}
          : { contactEmails: contactEmails.map((entry) => ({ ...entry, bounced: false })) }),
        // The view keeps the payment method masked (S04 §6): never the typed IBAN.
        ...(payment === undefined
          ? {}
          : { accountMissing: payment.accountMissing, paymentMethod: payment.paymentMethod }),
        ...(consents?.imageRights === undefined
          ? {}
          : {
              consents: {
                imageRights: {
                  ...member.consents?.imageRights,
                  granted: consents.imageRights.granted,
                },
                privacyPolicy: member.consents?.privacyPolicy ?? {
                  acceptedAt: "2026-08-09T10:02:00Z",
                  version: "2026-09",
                },
              },
            }),
        fullName: [
          body.firstName ?? person.firstName,
          body.lastName1 ?? person.lastName1,
          body.lastName2 ?? person.lastName2,
        ]
          .filter(Boolean)
          .join(" "),
        version: member.version + 1,
      };
      if (payment !== undefined) {
        if (payment.paymentMethod.maskedAccount === undefined) delete updated.maskedAccount;
        else updated.maskedAccount = payment.paymentMethod.maskedAccount;
        // T-04-20: an IBAN, or another method, clears «Compte no informat»; SEPA without one sets it.
        signupView.warnings = [
          ...signupView.warnings.filter((warning) => warning !== "ACCOUNT_NOT_PROVIDED"),
          ...(payment.accountMissing ? (["ACCOUNT_NOT_PROVIDED"] as const) : []),
        ];
      }
      // The view's `version` is the member's (S04 §6); each dog keeps its own.
      signupView.version = updated.version;
      if (readmission !== undefined) {
        const submitted = readmissionValues(updated);
        signupView.readmission = {
          ...readmission,
          changedFields: readmissionChanges(readmission.current, submitted),
          submitted,
        };
        signupView.member = { ...member, version: updated.version };
        return HttpResponse.json(signupView.member);
      }
      signupView.member = updated;
      return HttpResponse.json(updated);
    }
    if (String(params.id) !== censusRecordState.memberOverview.member.id) {
      return apiError("NOT_FOUND", "Member not found", 404);
    }
    const body = (await request.json()) as MemberPatchRequest;
    const member = censusRecordState.memberOverview.member;
    if (body.version !== member.version) {
      return apiError("STALE_VERSION", "Stale version", 409);
    }
    const fullName = [
      body.firstName ?? member.firstName,
      body.lastName1 ?? member.lastName1,
      body.lastName2 ?? member.lastName2,
    ]
      .filter((part): part is string => part !== undefined && part !== "")
      .join(" ");
    const { consents, contactEmails, ...memberPatch } = body;
    const updated: components["schemas"]["Member"] = {
      ...member,
      ...memberPatch,
      ...(contactEmails === undefined
        ? {}
        : { contactEmails: contactEmails.map((entry) => ({ ...entry, bounced: false })) }),
      ...(consents?.imageRights === undefined
        ? {}
        : {
            consents: {
              imageRights: {
                ...member.consents?.imageRights,
                granted: consents.imageRights.granted,
              },
              privacyPolicy: member.consents?.privacyPolicy ?? {
                acceptedAt: "2026-02-03T09:00:00Z",
                version: "2026-01",
              },
            },
          }),
      fullName,
      version: member.version + 1,
    };
    censusRecordState.memberOverview.member = updated;
    return HttpResponse.json(updated);
  }),
  http.patch("*/api/v1/members/:id/payment-method", async ({ params, request }) => {
    const erased = erasedMemberRefusal(String(params.id));
    if (erased !== undefined) return erased;
    if (String(params.id) !== censusRecordState.memberOverview.member.id) {
      return apiError("NOT_FOUND", "Member not found", 404);
    }
    const frozen = readmissionPendingRefusal();
    if (frozen !== undefined) return frozen;
    const body = (await request.json()) as PaymentMethodRequest;
    const submittedIban = body.sepa?.iban;
    const iban =
      typeof submittedIban === "string" ? submittedIban.replaceAll(" ", "") : submittedIban;
    if (body.type === "SEPA_DD" && typeof iban === "string" && !/^ES\d{22}$/u.test(iban)) {
      return apiError("INVALID_IBAN", "Invalid IBAN", 400);
    }
    const normalizedBody: PaymentMethodRequest =
      body.type === "SEPA_DD"
        ? {
            ...body,
            sepa: {
              ...body.sepa,
              ...(iban === undefined ? {} : { iban }),
            },
          }
        : body;
    const saved = signupPaymentMethod(censusRecordState.memberOverview.member, normalizedBody);
    censusRecordState.memberOverview.member.paymentMethod = saved.paymentMethod;
    censusRecordState.memberOverview.member.accountMissing = saved.accountMissing;
    return HttpResponse.json(saved.paymentMethod);
  }),
  http.post("*/api/v1/members/:id/booking-block", async ({ params, request }) => {
    const erased = erasedMemberRefusal(String(params.id));
    if (erased !== undefined) return erased;
    if (String(params.id) !== censusRecordState.memberOverview.member.id) {
      return apiError("NOT_FOUND", "Member not found", 404);
    }
    const frozen = readmissionPendingRefusal();
    if (frozen !== undefined) return frozen;
    const body = (await request.json()) as BookingBlockRequest;
    const member = censusRecordState.memberOverview.member;
    if (body.reason.trim() === "") {
      return apiError("VALIDATION_ERROR", "Reason is required", 400);
    }
    if (member.bookingBlock.active) {
      return apiError("BOOKING_BLOCK_ALREADY_ACTIVE", "Booking block already active", 409);
    }
    const bookingBlock = {
      active: true,
      byAccountId: "account-admin",
      reason: body.reason,
      since: "2026-09-06T15:00:00Z",
    };
    member.bookingBlock = bookingBlock;
    return HttpResponse.json(bookingBlock, { status: 201 });
  }),
  http.delete("*/api/v1/members/:id/booking-block", ({ params }) => {
    const erased = erasedMemberRefusal(String(params.id));
    if (erased !== undefined) return erased;
    const member = censusRecordState.memberOverview.member;
    if (String(params.id) !== member.id) {
      return apiError("NOT_FOUND", "Member not found", 404);
    }
    const frozen = readmissionPendingRefusal();
    if (frozen !== undefined) return frozen;
    // A business rule on valid data: 422, as the snapshot declares it (CATALEG_ERRORS rule 0).
    if (!member.bookingBlock.active) {
      return apiError("BOOKING_BLOCK_NOT_ACTIVE", "Booking block not active", 422);
    }
    member.bookingBlock = { active: false };
    return new HttpResponse(null, { status: 204 });
  }),
  http.post("*/api/v1/members/:id/access-resend", ({ params }) => {
    const erased = erasedMemberRefusal(String(params.id));
    if (erased !== undefined) return erased;
    const member = censusRecordState.memberOverview.member;
    if (String(params.id) !== member.id) {
      return apiError("NOT_FOUND", "Member not found", 404);
    }
    // MEMBER_NOT_ACTIVE is 422 everywhere (CATALEG_ERRORS §1, the snapshot's access-resend).
    if (member.status !== "ACTIVE" || member.accountId === undefined) {
      return apiError("MEMBER_NOT_ACTIVE", "Member not active", 422);
    }
    return HttpResponse.json({ sentTo: member.contactEmails[0]?.email ?? "" }, { status: 202 });
  }),
  // S03 R-03-06b (AUTH-02): the link goes to the new address; nothing changes until it is used.
  http.post("*/api/v1/members/:id/login-email", async ({ params, request }) => {
    const erased = erasedMemberRefusal(String(params.id));
    if (erased !== undefined) return erased;
    const member = censusRecordState.memberOverview.member;
    if (String(params.id) !== member.id) {
      return apiError("NOT_FOUND", "Member not found", 404);
    }
    if (member.status !== "ACTIVE" || member.accountId == null || member.login == null) {
      return apiError("MEMBER_NOT_ACTIVE", "Member not active", 422);
    }
    const body = (await request.json()) as { email?: unknown };
    const email = typeof body.email === "string" ? body.email.trim() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) {
      return apiErrorWithDetails("VALIDATION_ERROR", "Invalid email", 400, {
        fieldErrors: [{ code: "EMAIL", field: "email" }],
      });
    }
    if (email.toLowerCase() === member.login.email.toLowerCase()) {
      return apiErrorWithDetails("VALIDATION_ERROR", "Unchanged email", 400, {
        fieldErrors: [{ code: "UNCHANGED", field: "email" }],
      });
    }
    return HttpResponse.json({ sentTo: email }, { status: 202 });
  }),
  http.post("*/api/v1/members/:id/impersonation-token", async ({ params, request }) => {
    // S01 R-01-09 and the snapshot: an impersonation token is 403, an erased member 409 MEMBER_ERASED.
    const body = (await request.json()) as { bookingsOnly?: boolean };
    const me = currentMockScenario().me;
    if (body.bookingsOnly === true) {
      if (me.impersonation !== undefined || me.membership?.roles.includes("INSTRUCTOR") !== true)
        return apiError("IMPERSONATION_DENIED", "Forbidden", 403);
    } else {
      const denied = adminRouteRefusal();
      if (denied !== undefined) return denied;
    }
    const erased = missingOrErasedMember(String(params.id));
    if (erased !== undefined) return erased;
    if (String(params.id) !== censusRecordState.memberOverview.member.id)
      return apiError("NOT_FOUND", "Member not found", 404);
    const issued = issueImpersonationHandoff();
    const code =
      body.bookingsOnly === true
        ? issued.replace(IMPERSONATION_HANDOFF_PREFIX, IMPERSONATION_HANDOFF_PREFIX + "bookings-")
        : issued;
    return HttpResponse.json(
      {
        expiresAt: "2026-09-06T16:00:00Z",
        launchUrl: `${CLUBS_APP_ORIGIN}/entrar?handoff=${code}`,
        token: body.bookingsOnly === true ? "mock-booking-session" : "mock-impersonation-token",
      },
      { status: 201 },
    );
  }),
  http.put("*/api/v1/members/:id/roles", async ({ params, request }) => {
    const erased = erasedMemberRefusal(String(params.id));
    if (erased !== undefined) return erased;
    const member = censusRecordState.memberOverview.member;
    if (String(params.id) !== member.id) {
      return apiError("NOT_FOUND", "Member not found", 404);
    }
    const body = (await request.json()) as RolesRequest;
    if (!body.roles.includes("MEMBER")) {
      return apiError("ROLE_MEMBER_REQUIRED", "Member role required", 422);
    }
    member.roles = body.roles;
    return HttpResponse.json({ roles: body.roles });
  }),
  // D10's block reads its own route (E7-W01 round 2 #4; in the snapshot since api e34bf04): the
  // member's preferences in the shape of `GET /me/notification-preferences`, with the club's
  // locales and SMS/PUSH modules.
  http.get("*/api/v1/members/:id/notification-preferences", ({ params }) => {
    const refused = memberPreferencesRefusal(String(params.id));
    if (refused !== undefined) return refused;
    return HttpResponse.json(clubMemberPreferences());
  }),
  http.put("*/api/v1/members/:id/notification-preferences", async ({ params, request }) => {
    const refused = memberPreferencesRefusal(String(params.id)) ?? readmissionPendingRefusal();
    if (refused !== undefined) return refused;
    const body = (await request.json()) as NotificationPreferencesPatch;
    const preferences = censusRecordState.memberOverview
      .notificationPreferences as NotificationPreferences;
    // A partial save (T-11-20): an absent or null key keeps its value; `reminderMinutesBefore: null`
    // is «Mai»; any other value must be one of the options (422 INVALID_REMINDER_OPTION, rule 0).
    const reminder = body.reminderMinutesBefore;
    if (reminder !== undefined && reminder !== null && !reminderOptions().includes(reminder)) {
      return apiError("INVALID_REMINDER_OPTION", "Invalid reminder option", 422);
    }
    const emailByCategory = { ...preferences.emailByCategory };
    for (const category of ["OPERATIONAL", "PERSONAL", "CLUB_CHANGES", "CLUB_NEWS"] as const) {
      const value = body.emailByCategory?.[category];
      if (value !== undefined && value !== null) emailByCategory[category] = value;
    }
    const updatedPreferences: NotificationPreferences = {
      ...preferences,
      emailByCategory,
      ...(body.pushClubNews === undefined || body.pushClubNews === null
        ? {}
        : { pushClubNews: body.pushClubNews }),
      ...(reminder === undefined ? {} : { reminderMinutesBefore: reminder }),
    };
    censusRecordState.memberOverview.notificationPreferences = updatedPreferences;
    return HttpResponse.json(clubMemberPreferences());
  }),
  http.get("*/api/v1/dogs", async ({ request }) => {
    await delay(120);
    const url = new URL(request.url);
    const filters = parseFilters(url);
    const projection = fieldsProjection<DogListItem>(url, DOG_LIST_FIELDS, ["id"]);
    if (
      filters === undefined ||
      projection === undefined ||
      filters.some((filter) => dogFilterLabels[filter.field] === undefined)
    ) {
      return apiError("INVALID_FILTER", "Invalid dog filter", 400);
    }
    const searched = filterDogsBySearch(censusDogs, url.searchParams.get("q") ?? "");
    const filtered = filterItems(searched, filters, dogValues);
    if (filtered === undefined) {
      return apiError("INVALID_FILTER", "Invalid dog filter", 400);
    }
    const sorted = sortDogs(filtered, url.searchParams.getAll("sort"));
    const { page, size } = pagination(url);
    const items = sorted.slice(page * size, (page + 1) * size);
    return HttpResponse.json({
      appliedFilters: appliedFilters(filters, dogFilterLabels, (filter) =>
        labelForValue(censusDogs, filter.field, filter.value, dogValues),
      ),
      items: projection === null ? items : items.map(projection),
      page,
      size,
      totalItems: sorted.length,
      totalPages: Math.ceil(sorted.length / size),
    });
  }),
  http.get("*/api/v1/dogs/filter-values", ({ request }) => {
    const url = new URL(request.url);
    const field = url.searchParams.get("field") ?? "";
    const filters = parseFilters(url);
    if (
      dogFilterLabels[field] === undefined ||
      filters === undefined ||
      filters.some((filter) => dogFilterLabels[filter.field] === undefined)
    ) {
      return apiError("INVALID_FILTER", "Invalid dog filter", 400);
    }
    const searched = filterDogsBySearch(censusDogs, url.searchParams.get("q") ?? "");
    const filtered = filterItems(
      searched,
      filters.filter((filter) => filter.field !== field),
      dogValues,
    );
    return filtered === undefined
      ? apiError("INVALID_FILTER", "Invalid dog filter", 400)
      : HttpResponse.json({ field, values: facetValues(filtered, field, dogValues) });
  }),
  http.get("*/api/v1/dogs/export", ({ request }) => {
    const url = new URL(request.url);
    const filters = parseFilters(url);
    const filtered =
      filters === undefined || filters.some((filter) => dogFilterLabels[filter.field] === undefined)
        ? undefined
        : filterItems(
            filterDogsBySearch(censusDogs, url.searchParams.get("q") ?? ""),
            filters,
            dogValues,
          );
    return filtered === undefined
      ? apiError("INVALID_FILTER", "Invalid dog filter", 400)
      : listExport(request, "dogs", filtered.length, "00000000-0000-4000-8000-000000000404");
  }),
  http.get("*/api/v1/dogs/:id", ({ params }) => {
    const dog = currentDog(String(params.id));
    return dog === undefined ? apiError("NOT_FOUND", "Dog not found", 404) : HttpResponse.json(dog);
  }),
  http.patch("*/api/v1/dogs/:id", async ({ params, request }) => {
    const signupView = currentSignupReview();
    const signupDog = signupView.dogs.find((candidate) => candidate.id === String(params.id));
    if (signupDog !== undefined) {
      const body = (await request.json()) as DogPatchRequest;
      // R-04-19: a dog PATCH compares the dog's own version, never the member's.
      if (body.version !== signupDog.version) {
        return apiError("STALE_VERSION", "Stale version", 409);
      }
      // R-04-06 (E38): the reused dog's chip (the readmission matched on it), handler name and
      // licenses are frozen while the readmission waits.
      const reused = signupDog.readmission;
      if (
        reused != null &&
        ((body.chip !== undefined && body.chip !== signupDog.chip) ||
          body.handlerName !== undefined ||
          body.licenses !== undefined)
      ) {
        return frozenReadmissionDog(signupDog.id);
      }
      const documents =
        body.documents === undefined
          ? undefined
          : patchSignupDogDocuments(signupDog, body.documents, removedSignupFileKeys);
      if (documents === "FILE_NOT_FOUND") return apiError("FILE_NOT_FOUND", "File not found", 400);
      // As the api (`DogService.edit` returns on an empty diff; E5-T21 `saveDocuments`): step 17's
      // fields equal to the current values, with documents that change no file key (e.g.
      // `files: []` for the record's own row of the reused dog), write nothing and keep the version.
      // `birthDate` compares the whole date, as `DogService.edit` does (E4-W17 review #2).
      const stepFields = ["birthDate", "birthMonth", "breed", "chip", "name", "sex"];
      const unchanged =
        Object.keys(body).every(
          (key) => key === "version" || key === "documents" || stepFields.includes(key),
        ) &&
        (body.name === undefined || body.name === signupDog.name) &&
        (body.breed === undefined || body.breed === signupDog.breed) &&
        (body.sex === undefined || body.sex === signupDog.sex) &&
        (body.chip === undefined || body.chip === signupDog.chip) &&
        (body.birthMonth === undefined || body.birthMonth === signupDog.birthMonth) &&
        (body.birthDate === undefined || body.birthDate === signupDogBirthDate(signupDog)) &&
        (documents === undefined || documentKeys(documents) === documentKeys(signupDog.documents));
      // With signup.requireDogDocumentAtSignup a card sent without files is refused, unless the
      // reused dog has its own card with a file (api E5-T19).
      const cardRequired = findParameter("signup.requireDogDocumentAtSignup")?.value === true;
      const cardEmptied = body.documents?.some(
        (document) => document.type === "VACCINATION_CARD" && document.files.length === 0,
      );
      const ownCard = reused?.current.documents.some(
        (document) => document.type === "VACCINATION_CARD" && document.files.length > 0,
      );
      if (!unchanged && cardRequired && cardEmptied === true && ownCard !== true) {
        return apiError("DOG_DOCUMENT_REQUIRED", "Dog document required", 422);
      }
      if (!unchanged) {
        signupDog.name = body.name ?? signupDog.name;
        signupDog.breed = body.breed ?? signupDog.breed;
        if (body.chip !== undefined) {
          if (body.chip) signupDog.chip = body.chip;
          else delete signupDog.chip;
        }
        signupDog.sex = body.sex ?? signupDog.sex;
        if (body.notesToInstructors !== undefined)
          signupDog.notesToInstructors = body.notesToInstructors;
        if (body.birthMonth !== undefined) {
          signupDog.birthMonth = body.birthMonth;
          signupDog.birthDate = `${body.birthMonth}-01`;
        } else if (body.birthDate !== undefined) {
          signupDog.birthMonth = body.birthDate.slice(0, 7);
          signupDog.birthDate = body.birthDate;
        }
        if (documents !== undefined) signupDog.documents = documents;
        signupDog.version += 1;
      }
      if (reused != null) {
        // The submitted values changed, not the record: the response is the record, which keeps
        // its own values until the validation (D2 re-reads the view for the submitted ones).
        reused.changedFields = dogReadmissionChanges(reused.current, signupDog);
        return HttpResponse.json({
          birthDate:
            reused.current.birthDate ?? `${reused.current.birthMonth ?? signupDog.birthMonth}-01`,
          breed: reused.current.breed ?? signupDog.breed,
          chip: signupDog.chip,
          id: signupDog.id,
          licenses: [],
          memberId: signupView.member.id,
          name: reused.current.name,
          registeredAt: signupView.signup.submittedAt,
          sex: reused.current.sex ?? signupDog.sex,
          status: signupDog.status,
          version: signupDog.version,
        });
      }
      return HttpResponse.json({
        birthDate: signupDogBirthDate(signupDog),
        breed: signupDog.breed,
        chip: signupDog.chip,
        id: signupDog.id,
        licenses: [],
        memberId: signupView.member.id,
        name: signupDog.name,
        registeredAt: signupView.signup.submittedAt,
        sex: signupDog.sex,
        status: signupDog.status,
        version: signupDog.version,
      });
    }
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as DogPatchRequest;
    if (body.version !== dog.version) {
      return apiError("STALE_VERSION", "Stale version", 409);
    }
    const duplicateChip = Object.values(censusRecordState.dogs).some(
      (candidate) => candidate.dog.id !== dog.dog.id && candidate.dog.chip === body.chip,
    );
    if (duplicateChip) {
      return apiError("CHIP_ALREADY_EXISTS", "Chip already exists", 409);
    }
    dog.dog = { ...dog.dog, ...body, version: dog.dog.version + 1 };
    dog.version = dog.dog.version;
    return HttpResponse.json(replaceDog(dog).dog);
  }),
  http.patch("*/api/v1/dogs/:id/level", async ({ params, request }) => {
    const frozen = frozenReadmissionDog(String(params.id));
    if (frozen !== undefined) return frozen;
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as DogLevelRequest;
    const level = censusLevels.find((candidate) => candidate.id === body.levelId);
    const levelDefinition = catalogState.levels.find((candidate) => candidate.id === body.levelId);
    if (level === undefined || levelDefinition?.active !== true) {
      return apiError("LEVEL_NOT_ACTIVE", "Level not active", 422);
    }
    if (level.id === dog.level?.id) {
      return apiError("LEVEL_UNCHANGED", "Level unchanged", 422);
    }
    const assignedAt = "2026-09-06T15:00:00Z";
    dog.levelHistory = [
      ...(dog.levelHistory ?? []).map((entry) =>
        entry.to === undefined ? { ...entry, to: assignedAt } : entry,
      ),
      {
        byAccountId: "account-admin",
        from: assignedAt,
        levelId: level.id,
      },
    ];
    dog.level = level;
    dog.dog.levelAssignedAt = assignedAt;
    dog.dog.levelId = level.id;
    if (dog.freeTraining?.override == null) {
      dog.freeTraining = {
        allowed: levelDefinition.grantsFreeTraining,
        override: null,
        source: "LEVEL",
      };
    }
    replaceDog(dog);
    return HttpResponse.json({
      level,
      levelAssignedAt: assignedAt,
      warnings: { futureBookingsOutsideLevel: 0 },
    });
  }),
  http.patch("*/api/v1/dogs/:id/free-training", async ({ params, request }) => {
    const frozen = frozenReadmissionDog(String(params.id));
    if (frozen !== undefined) return frozen;
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as FreeTrainingRequest;
    const levelDefinition = catalogState.levels.find((candidate) => candidate.id === dog.level?.id);
    const allowed = body.override ?? levelDefinition?.grantsFreeTraining ?? false;
    dog.freeTraining = {
      allowed,
      override: body.override,
      source: body.override === null ? "LEVEL" : "MANUAL",
    };
    replaceDog(dog);
    return HttpResponse.json(dog.freeTraining);
  }),
  http.post("*/api/v1/dogs/:id/transfer", async ({ params, request }) => {
    const frozen = frozenReadmissionDog(String(params.id));
    if (frozen !== undefined) return frozen;
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as DogTransferRequest;
    if (body.toMemberId === dog.owner.id) {
      return apiError("SAME_MEMBER", "Same member", 422);
    }
    const target = censusMembers.find(
      (member) => member.id === body.toMemberId && member.displayStatus.kind !== "LEFT",
    );
    if (target === undefined) {
      return apiError("TARGET_MEMBER_NOT_ACTIVE", "Target member not active", 422);
    }
    dog.owner = {
      firstName: censusMemberFirstNames.get(target.id) ?? target.fullName,
      fullName: target.fullName,
      id: target.id,
      ...(target.memberNumber === undefined ? {} : { memberNumber: target.memberNumber }),
      status: "ACTIVE",
    };
    dog.dog.memberId = target.id;
    return HttpResponse.json(replaceDog(dog).dog);
  }),
  http.post("*/api/v1/dogs/:id/deactivation", ({ params }) => {
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    if (dog.dog.status !== "ACTIVE") {
      return apiError("DOG_NOT_ACTIVE", "Dog not active", 422);
    }
    dog.dog.status = "INACTIVE";
    dog.dog.deactivatedAt = "2026-09-06T15:00:00Z";
    dog.dog.deactivationReason = "CLUB";
    return HttpResponse.json(replaceDog(dog).dog);
  }),
  http.post("*/api/v1/dogs/:id/reactivation", ({ params }) => {
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    if (dog.owner.status !== "ACTIVE") {
      return apiError("TARGET_MEMBER_NOT_ACTIVE", "Target member not active", 422);
    }
    dog.dog.status = "ACTIVE";
    delete dog.dog.deactivatedAt;
    delete dog.dog.deactivationReason;
    return HttpResponse.json(replaceDog(dog).dog);
  }),
  http.put("*/api/v1/dogs/:id/photo", async ({ params, request }) => {
    const frozen = frozenReadmissionDog(String(params.id));
    if (frozen !== undefined) return frozen;
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as PhotoRequest;
    dog.dog.photoUrl = `https://files.example.test/${body.fileKey}`;
    return HttpResponse.json({ photoUrl: dog.dog.photoUrl });
  }),
  http.get("*/api/v1/dogs/:id/documents", ({ params }) => {
    const signupDog = currentSignupReview().dogs.find(
      (candidate) => candidate.id === String(params.id),
    );
    if (signupDog !== undefined) return HttpResponse.json(signupDogDocuments(signupDog));
    const dog = currentDog(String(params.id));
    return dog === undefined
      ? apiError("NOT_FOUND", "Dog not found", 404)
      : HttpResponse.json(dog.documents);
  }),
  http.post("*/api/v1/dogs/:id/documents", async ({ params, request }) => {
    const frozen = frozenReadmissionDog(String(params.id));
    if (frozen !== undefined) return frozen;
    const signupDog = currentSignupReview().dogs.find(
      (candidate) => candidate.id === String(params.id),
    );
    if (signupDog !== undefined) {
      const body = (await request.json()) as DogDocumentUploadRequest;
      const documents = signupDogDocuments(signupDog);
      const document = documents.find((candidate) => candidate.type === body.type);
      if (document === undefined)
        return apiError("DOCUMENT_TYPE_UNKNOWN", "Document type unknown", 422);
      document.files = [
        ...document.files,
        {
          id: "",
          name: body.name,
          uploadedAt: "2026-08-10T09:00:00Z",
          url: `https://files.example.test/${body.fileKey}`,
        },
      ];
      document.state = "RECEIVED";
      storeSignupDogDocuments(signupDog, documents);
      const stored = signupDogDocuments(signupDog).find(
        (candidate) => candidate.type === body.type,
      );
      return HttpResponse.json(stored, { status: 201 });
    }
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as DogDocumentUploadRequest;
    const document = dog.documents.find((candidate) => candidate.type === body.type);
    if (document === undefined) {
      return apiError("DOCUMENT_TYPE_UNKNOWN", "Document type unknown", 422);
    }
    const file = {
      id: `file-${String(document.files.length + 1)}-${dog.dog.id}`,
      name: body.name,
      uploadedAt: "2026-09-06T15:00:00Z",
      url: `https://files.example.test/${body.fileKey}`,
    };
    document.files = [...document.files, file];
    document.state = "RECEIVED";
    return HttpResponse.json(document, { status: 201 });
  }),
  http.delete("*/api/v1/dogs/:id/documents/:docId/files/:fileId", ({ params }) => {
    const frozen = frozenReadmissionDog(String(params.id));
    if (frozen !== undefined) return frozen;
    const signupDog = currentSignupReview().dogs.find(
      (candidate) => candidate.id === String(params.id),
    );
    if (signupDog !== undefined) {
      const documents = signupDogDocuments(signupDog);
      const document = documents.find((candidate) => candidate.id === String(params.docId));
      if (document === undefined) return apiError("NOT_FOUND", "Document not found", 404);
      // The removed file's key answers FILE_NOT_FOUND if a stale D2 view sends it back.
      const removedUrl = document.files.find((file) => file.id === String(params.fileId))?.url;
      const removedKey = signupDog.documents
        .flatMap((item) => item.files)
        .find((file) => file.downloadUrl === removedUrl)?.fileKey;
      if (removedKey !== undefined) removedSignupFileKeys.add(removedKey);
      document.files = document.files.filter((file) => file.id !== String(params.fileId));
      document.state = document.files.length === 0 ? "PENDING" : "RECEIVED";
      storeSignupDogDocuments(signupDog, documents);
      return new HttpResponse(null, { status: 204 });
    }
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const document = dog.documents.find((candidate) => candidate.id === String(params.docId));
    if (document === undefined) {
      return apiError("NOT_FOUND", "Document not found", 404);
    }
    document.files = document.files.filter((file) => file.id !== String(params.fileId));
    document.state = document.files.length === 0 ? "PENDING" : "RECEIVED";
    return new HttpResponse(null, { status: 204 });
  }),
  http.post("*/api/v1/dogs/:id/documents/reminder", async ({ params, request }) => {
    const frozen = frozenReadmissionDog(String(params.id));
    if (frozen !== undefined) return frozen;
    const dog = currentDog(String(params.id));
    if (dog === undefined) {
      return apiError("NOT_FOUND", "Dog not found", 404);
    }
    const body = (await request.json()) as DogDocumentReminderRequest;
    const document = dog.documents.find((candidate) => candidate.type === body.type);
    if (document?.state !== "PENDING") {
      return apiError("DOCUMENT_NOT_PENDING", "Document not pending", 422);
    }
    if (document.lastReminderAt !== undefined) {
      return apiError("DOCUMENT_REMINDER_TOO_SOON", "Document reminder too soon", 422);
    }
    document.lastReminderAt = "2026-09-06T15:00:00Z";
    return new HttpResponse(null, { status: 202 });
  }),
  http.post("*/api/v1/attachments/upload-url", async ({ request }) => {
    const body = (await request.json()) as AttachmentUploadRequest;
    if (body.sizeBytes > 25 * 1024 * 1024) {
      return apiError("FILE_TOO_LARGE", "File too large", 400);
    }
    if (!body.mimeType.startsWith("image/") && body.mimeType !== "application/pdf") {
      return apiError("FILE_TYPE_NOT_ALLOWED", "File type not allowed", 400);
    }
    const fileKey = `mock-${body.purpose.toLocaleLowerCase()}-${body.fileName}`;
    return HttpResponse.json(
      {
        expiresAt: "2026-09-09T22:00:00Z",
        fileKey,
        // R-04-08: the storage signs both headers; S3 answers 403 when the PUT drops one.
        headers: { "Content-Type": body.mimeType, "If-None-Match": "*" },
        uploadUrl: `https://uploads.example.test/${fileKey}`,
      },
      { status: 201 },
    );
  }),
  http.put("https://uploads.example.test/:fileKey", () => new HttpResponse(null, { status: 200 })),
  http.get("*/api/v1/rings", ({ request }) => {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const rings = orderedCatalog(
      includeInactive ? catalogState.rings : catalogState.rings.filter((ring) => ring.active),
    );
    return HttpResponse.json(catalogResponse(rings));
  }),
  http.post("*/api/v1/rings", async ({ request }) => {
    const body = (await request.json()) as RingCreate;
    const duplicate = catalogState.rings.some(
      (ring) => ring.shortName.toLocaleUpperCase() === body.shortName.toLocaleUpperCase(),
    );
    if (duplicate) {
      return apiError("DUPLICATE_NAME", "Duplicate ring short name", 409);
    }
    const item: Ring = {
      active: body.active ?? true,
      allowsFreeTraining: body.allowsFreeTraining ?? false,
      color: body.color ?? catalogState.rings[0]?.color ?? "currentColor",
      effectiveTrainingCapacity: body.trainingCapacity ?? 1,
      id: `ring-${String(Date.now())}`,
      name: body.name,
      order: body.order ?? catalogState.rings.length * 10,
      shortName: body.shortName,
      ...(body.trainingCapacity === undefined ? {} : { trainingCapacity: body.trainingCapacity }),
      version: 1,
    };
    catalogState.rings.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.put("*/api/v1/rings/order", async ({ request }) => {
    const body = (await request.json()) as RingOrder;
    const ordered = orderedIds(catalogState.rings, body.ringIds);
    if (ordered === undefined) {
      return apiError("ORDER_INCOMPLETE", "Ring order is incomplete", 422);
    }
    catalogState.rings = ordered;
    return HttpResponse.json(catalogResponse(orderedCatalog(catalogState.rings)));
  }),
  // S05 `GET /rings/{id}` (E9-W03: D16 «Geometria» and the course store read one ring). As the
  // api (E9-T07; E11-W03, INC-72): an impersonation token is refused, the ADMIN reads the whole
  // ring, the INSTRUCTOR the reader projection (`RingReaderView`: no trainingCapacity, usage or
  // lastChange), and a MEMBER gets 403 FORBIDDEN.
  http.get("*/api/v1/rings/:id", ({ params }) => {
    const scenario = currentMockScenario();
    if (scenario.me.impersonation !== undefined) {
      return apiError("IMPERSONATION_DENIED", "Impersonation tokens cannot use this route", 403);
    }
    const roles = scenario.me.membership?.roles ?? [];
    if (!roles.includes("ADMIN") && !roles.includes("INSTRUCTOR")) {
      return apiError("FORBIDDEN", "Forbidden", 403);
    }
    const ring = catalogState.rings.find((candidate) => candidate.id === String(params.id));
    if (ring === undefined || !callerClubOwnsTheWorld()) {
      return apiError("NOT_FOUND", "Ring not found", 404);
    }
    if (roles.includes("ADMIN")) return HttpResponse.json(ring);
    const reader: components["schemas"]["RingReaderView"] = {
      active: ring.active,
      allowsFreeTraining: ring.allowsFreeTraining,
      color: ring.color,
      effectiveTrainingCapacity: ring.effectiveTrainingCapacity,
      id: ring.id,
      name: ring.name,
      order: ring.order,
      shortName: ring.shortName,
      version: ring.version,
    };
    return HttpResponse.json(reader);
  }),
  http.patch("*/api/v1/rings/:id", async ({ params, request }) => {
    const ring = catalogState.rings.find((candidate) => candidate.id === String(params.id));
    if (ring === undefined) {
      return apiError("NOT_FOUND", "Ring not found", 404);
    }
    const body = (await request.json()) as RingPatch;
    if (body.version !== ring.version) {
      return apiError("STALE_VERSION", "Stale ring version", 409);
    }
    // R-05-07: future live classes block the deactivation.
    if (body.active === false && ring.active && (ring.usage?.futureClassSessions ?? 0) > 0) {
      return apiError("RING_IN_USE", "Ring in use", 409);
    }
    // R-05-07/R-05-08 (S09 R-09-13): deactivating it or turning «Reservable per entrenaments» off
    // with live training bookings asks first; `cancelBookings: true` cancels them in the write.
    const closesTraining =
      (body.active === false && ring.active) ||
      (body.allowsFreeTraining === false && ring.allowsFreeTraining);
    const live = closesTraining ? liveRingTrainings(ring.id, Date.now()) : [];
    if (live.length > 0) {
      if (body.cancelBookings !== true) {
        return apiErrorWithDetails("RING_HAS_BOOKINGS", "The ring has training bookings", 422, {
          bookings: live,
        });
      }
      cancelRingTrainings(ring.id, Date.now());
    }
    const { trainingCapacity: requestedCapacity, ...bodyWithoutCapacity } = body;
    // A request flag, not a field of the ring.
    delete bodyWithoutCapacity.cancelBookings;
    const { trainingCapacity: currentCapacity, ...ringWithoutCapacity } = ring;
    const updated: Ring = {
      ...ringWithoutCapacity,
      ...bodyWithoutCapacity,
      ...(requestedCapacity === undefined || requestedCapacity === null
        ? {}
        : { trainingCapacity: requestedCapacity }),
      effectiveTrainingCapacity:
        requestedCapacity ?? currentCapacity ?? ring.effectiveTrainingCapacity,
      version: ring.version + 1,
    };
    if (ring.active && !updated.active) {
      dismantleForInactiveRing(ring.id, currentMockScenario().me.account.id);
    }
    return HttpResponse.json(replaceCatalogItem(catalogState.rings, updated));
  }),
  http.delete("*/api/v1/rings/:id", ({ params }) => {
    const ring = catalogState.rings.find((candidate) => candidate.id === String(params.id));
    if (ring === undefined) {
      return apiError("NOT_FOUND", "Ring not found", 404);
    }
    // A ring with classes or live training bookings can only be deactivated (D16 «inUse»).
    if (
      (ring.usage?.futureClassSessions ?? 0) > 0 ||
      (ring.usage?.futureTrainingBookings ?? 0) > 0 ||
      liveRingTrainings(ring.id, Date.now()).length > 0
    ) {
      return apiError("RING_IN_USE", "Ring in use", 409);
    }
    catalogState.rings = catalogState.rings.filter((candidate) => candidate.id !== ring.id);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get("*/api/v1/levels", ({ request }) => {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const levels = orderedCatalog(
      includeInactive ? catalogState.levels : catalogState.levels.filter((level) => level.active),
    );
    return HttpResponse.json(catalogResponse(levels));
  }),
  http.post("*/api/v1/levels", async ({ request }) => {
    const body = (await request.json()) as LevelCreate;
    const item: Level = {
      active: body.active ?? true,
      capacity: body.capacity ?? 1,
      code: body.code,
      color: body.color ?? catalogState.levels[0]?.color ?? "currentColor",
      grantsFreeTraining: body.grantsFreeTraining ?? false,
      id: `level-${String(Date.now())}`,
      name: localizedDefault(body.name, body.code),
      nameI18n: body.name,
      order: body.order ?? catalogState.levels.length * 10,
      progression: body.progression ?? true,
      version: 1,
    };
    catalogState.levels.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.put("*/api/v1/levels/order", async ({ request }) => {
    const body = (await request.json()) as LevelOrder;
    const ordered = orderedIds(catalogState.levels, body.levelIds);
    if (ordered === undefined) {
      return apiError("ORDER_INCOMPLETE", "Level order is incomplete", 422);
    }
    catalogState.levels = ordered;
    return HttpResponse.json(catalogResponse(orderedCatalog(catalogState.levels)));
  }),
  http.patch("*/api/v1/levels/:id", async ({ params, request }) => {
    const level = catalogState.levels.find((candidate) => candidate.id === String(params.id));
    if (level === undefined) {
      return apiError("NOT_FOUND", "Level not found", 404);
    }
    const body = (await request.json()) as LevelPatch;
    if (body.version !== level.version) {
      return apiError("STALE_VERSION", "Stale level version", 409);
    }
    const updated: Level = {
      ...level,
      ...body,
      name: localizedDefault(body.name, level.name),
      ...(body.name === undefined ? {} : { nameI18n: body.name }),
      version: level.version + 1,
    };
    return HttpResponse.json(replaceCatalogItem(catalogState.levels, updated));
  }),
  http.delete("*/api/v1/levels/:id", ({ params }) => {
    const level = catalogState.levels.find((candidate) => candidate.id === String(params.id));
    if (level === undefined) {
      return apiError("NOT_FOUND", "Level not found", 404);
    }
    if ((level.usage?.activeDogs ?? 0) > 0) {
      return apiError("LEVEL_IN_USE", "Level in use", 409);
    }
    catalogState.levels = catalogState.levels.filter((candidate) => candidate.id !== level.id);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get("*/api/v1/instructors", ({ request }) => {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const items = includeInactive
      ? catalogState.instructors
      : catalogState.instructors.filter((instructor) => instructor.active);
    return HttpResponse.json(catalogResponse(items));
  }),
  http.post("*/api/v1/instructors", async ({ request }) => {
    const body = (await request.json()) as InstructorCreate;
    const existing = catalogState.instructors.find(
      (instructor) => instructor.memberId === body.memberId,
    );
    const schedulingOnly = body.schedulingOnly ?? existing?.schedulingOnly ?? false;
    if (existing !== undefined) {
      if (existing.active && (existing.schedulingOnly ?? false) !== schedulingOnly) {
        return apiError(
          "VALIDATION_ERROR",
          "Member already has a different active team profile",
          400,
        );
      }
      existing.schedulingOnly = schedulingOnly;
      existing.active = true;
      existing.shortName = body.shortName;
      existing.color = body.color;
      existing.version += 1;
      return HttpResponse.json(existing);
    }
    const item: Instructor = {
      active: true,
      color: body.color,
      id: `instructor-${String(Date.now())}`,
      memberId: body.memberId,
      schedulingOnly,
      shortName: body.shortName,
      version: 1,
    };
    catalogState.instructors.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.patch("*/api/v1/instructors/:id", async ({ params, request }) => {
    const instructor = catalogState.instructors.find(
      (candidate) => candidate.id === String(params.id),
    );
    if (instructor === undefined) {
      return apiError("NOT_FOUND", "Instructor not found", 404);
    }
    const body = (await request.json()) as InstructorPatch;
    if (body.version !== instructor.version) {
      return apiError("STALE_VERSION", "Stale instructor version", 409);
    }
    if (body.active === false && (instructor.usage?.futureClassSessions ?? 0) > 0) {
      return apiError("INSTRUCTOR_IN_USE", "Instructor in use", 409);
    }
    const updated = { ...instructor, ...body, version: instructor.version + 1 };
    return HttpResponse.json(replaceCatalogItem(catalogState.instructors, updated));
  }),
  http.delete("*/api/v1/instructors/:id", ({ params }) => {
    const instructor = catalogState.instructors.find(
      (candidate) => candidate.id === String(params.id),
    );
    if (instructor === undefined) {
      return apiError("NOT_FOUND", "Instructor not found", 404);
    }
    if ((instructor.usage?.futureClassSessions ?? 0) > 0) {
      return apiError("INSTRUCTOR_IN_USE", "Instructor in use", 409);
    }
    catalogState.instructors = catalogState.instructors.filter(
      (candidate) => candidate.id !== instructor.id,
    );
    return new HttpResponse(null, { status: 204 });
  }),
  http.get("*/api/v1/administrators", ({ request }) => {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const items = includeInactive
      ? catalogState.administrators
      : catalogState.administrators.filter((administrator) => administrator.active);
    return HttpResponse.json(catalogResponse(items));
  }),
  http.post("*/api/v1/administrators", async ({ request }) => {
    const body = (await request.json()) as AdministratorCreate;
    const existing = catalogState.administrators.find(
      (administrator) => administrator.memberId === body.memberId,
    );
    if (existing !== undefined) {
      existing.active = true;
      existing.shortName = body.shortName;
      existing.since = body.since;
      existing.version += 1;
      return HttpResponse.json(existing);
    }
    const item: Administrator = {
      active: true,
      memberId: body.memberId,
      membershipId: `membership-${String(Date.now())}`,
      shortName: body.shortName,
      since: body.since,
      version: 1,
    };
    catalogState.administrators.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.patch("*/api/v1/administrators/:membershipId", async ({ params, request }) => {
    const administrator = catalogState.administrators.find(
      (candidate) => candidate.membershipId === String(params.membershipId),
    );
    if (administrator === undefined) {
      return apiError("NOT_FOUND", "Administrator not found", 404);
    }
    const body = (await request.json()) as AdministratorPatch;
    if (body.version !== administrator.version) {
      return apiError("STALE_VERSION", "Stale administrator version", 409);
    }
    const activeCount = catalogState.administrators.filter((candidate) => candidate.active).length;
    if (body.active === false && administrator.active && activeCount <= 1) {
      return apiError("LAST_ADMIN", "Last administrator", 409);
    }
    const updated = { ...administrator, ...body, version: administrator.version + 1 };
    const index = catalogState.administrators.findIndex(
      (candidate) => candidate.membershipId === administrator.membershipId,
    );
    catalogState.administrators[index] = updated;
    return HttpResponse.json(updated);
  }),
  http.delete("*/api/v1/administrators/:membershipId", ({ params }) => {
    const administrator = catalogState.administrators.find(
      (candidate) => candidate.membershipId === String(params.membershipId),
    );
    if (administrator === undefined) {
      return apiError("NOT_FOUND", "Administrator not found", 404);
    }
    const activeCount = catalogState.administrators.filter((candidate) => candidate.active).length;
    if (administrator.active && activeCount <= 1) {
      return apiError("LAST_ADMIN", "Last administrator", 409);
    }
    catalogState.administrators = catalogState.administrators.filter(
      (candidate) => candidate.membershipId !== administrator.membershipId,
    );
    return new HttpResponse(null, { status: 204 });
  }),
  http.get("*/api/v1/plans", ({ request }) => {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const plans = orderedCatalog(
      includeInactive ? catalogState.plans : catalogState.plans.filter((plan) => plan.active),
    );
    return HttpResponse.json(catalogResponse(plans));
  }),
  http.get("*/api/v1/plans/:id", ({ params }) => {
    const plan = catalogState.plans.find((item) => item.id === params.id);
    return plan === undefined
      ? apiError("NOT_FOUND", "Plan not found", 404)
      : HttpResponse.json(plan);
  }),
  http.get("*/api/v1/prices", ({ request }) => {
    const planId = new URL(request.url).searchParams.get("planId");
    const prices = catalogState.plans
      .filter((plan) => planId === null || plan.id === planId)
      .flatMap((plan) => plan.prices ?? []);
    return HttpResponse.json(catalogResponse(prices));
  }),
  http.post("*/api/v1/plans", async ({ request }) => {
    const body = (await request.json()) as PlanCreate;
    const item: Plan = {
      active: body.active ?? true,
      ...(body.billingMode === undefined ? {} : { billingMode: body.billingMode }),
      code: body.code,
      conditions: localizedDefault(body.conditions, ""),
      ...(body.conditions === undefined ? {} : { conditionsI18n: body.conditions }),
      dogsIncluded: body.dogsIncluded ?? 1,
      entryFee: body.entryFee ?? { mode: "STANDARD" },
      id: `plan-${String(Date.now())}`,
      name: localizedDefault(body.name, body.code),
      nameI18n: body.name,
      order: body.order ?? catalogState.plans.length * 10,
      prices: [],
      showOnSignup: body.showOnSignup ?? false,
      showOnWeb: body.showOnWeb ?? false,
      ...(body.pack === undefined ? {} : { pack: body.pack }),
      ...(body.singleClass === undefined ? {} : { singleClass: body.singleClass }),
      type: body.type,
      version: 1,
    };
    catalogState.plans.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.patch("*/api/v1/plans/:id", async ({ params, request }) => {
    const plan = catalogState.plans.find((candidate) => candidate.id === String(params.id));
    if (plan === undefined) {
      return apiError("NOT_FOUND", "Plan not found", 404);
    }
    const body = (await request.json()) as PlanPatch;
    if (body.version !== plan.version) {
      return apiError("STALE_VERSION", "Stale plan version", 409);
    }
    const { texts: inputTexts, ...planPatch } = body;
    const updated: Plan = {
      ...plan,
      ...planPatch,
      conditions: localizedDefault(body.conditions, plan.conditions ?? ""),
      ...(body.conditions === undefined ? {} : { conditionsI18n: body.conditions }),
      name: localizedDefault(body.name, plan.name),
      ...(body.name === undefined ? {} : { nameI18n: body.name }),
      ...(inputTexts === undefined
        ? plan.texts === undefined
          ? {}
          : { texts: plan.texts }
        : {
            texts: {
              ...(inputTexts.description === undefined
                ? {}
                : {
                    description: localizedDefault(
                      inputTexts.description,
                      plan.texts?.description ?? "",
                    ),
                    descriptionI18n: inputTexts.description,
                  }),
              ...(inputTexts.offerLabel === undefined
                ? {}
                : {
                    offerLabel: localizedDefault(
                      inputTexts.offerLabel,
                      plan.texts?.offerLabel ?? "",
                    ),
                    offerLabelI18n: inputTexts.offerLabel,
                  }),
              ...(inputTexts.priceLabel === undefined
                ? {}
                : {
                    priceLabel: localizedDefault(
                      inputTexts.priceLabel,
                      plan.texts?.priceLabel ?? "",
                    ),
                    priceLabelI18n: inputTexts.priceLabel,
                  }),
            },
          }),
      version: plan.version + 1,
    };
    return HttpResponse.json(replaceCatalogItem(catalogState.plans, updated));
  }),
  http.delete("*/api/v1/plans/:id", ({ params }) => {
    const plan = catalogState.plans.find((candidate) => candidate.id === params.id);
    if (plan === undefined) return apiError("NOT_FOUND", "Plan not found", 404);
    if (Object.values(plan.usage ?? {}).some((count) => count > 0))
      return apiError("PLAN_IN_USE", "Plan is in use", 409);
    catalogState.plans = catalogState.plans.filter((candidate) => candidate.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete("*/api/v1/prices/:id", ({ params }) => {
    const plan = catalogState.plans.find((candidate) =>
      candidate.prices?.some((price) => price.id === params.id),
    );
    const price = plan?.prices?.find((candidate) => candidate.id === params.id);
    if (plan === undefined || price === undefined)
      return apiError("NOT_FOUND", "Price not found", 404);
    if (price.locked) return apiError("PRICE_LOCKED", "Price is in use", 409);
    plan.prices = (plan.prices ?? []).filter((candidate) => candidate.id !== params.id);
    plan.currentPrices = (plan.currentPrices ?? []).filter(
      (candidate) => candidate.id !== params.id,
    );
    return new HttpResponse(null, { status: 204 });
  }),
  http.patch("*/api/v1/prices/:id", async ({ request, params }) => {
    const plan = catalogState.plans.find((candidate) =>
      candidate.prices?.some((price) => price.id === params.id),
    );
    const price = plan?.prices?.find((candidate) => candidate.id === params.id);
    if (plan === undefined || price === undefined)
      return apiError("NOT_FOUND", "Price not found", 404);
    const body = (await request.json()) as components["schemas"]["PricePatch"];
    if (body.version !== price.version)
      return apiError("STALE_VERSION", "Stale price version", 409);
    if (
      price.locked &&
      ((body.amount !== undefined &&
        (body.amount.amountMinor !== price.amount.amountMinor ||
          body.amount.currency !== price.amount.currency)) ||
        (body.taxPercent !== undefined && body.taxPercent !== price.taxPercent) ||
        (body.validFrom !== undefined && body.validFrom !== price.validFrom))
    )
      return apiError("PRICE_LOCKED", "Price is in use", 409);
    const { validTo, ...patch } = body;
    const updated: Price = { ...price, ...patch, version: price.version + 1 };
    if (validTo === null) delete updated.validTo;
    else if (validTo !== undefined) updated.validTo = validTo;
    plan.prices = (plan.prices ?? []).map((candidate) =>
      candidate.id === params.id ? updated : candidate,
    );
    plan.currentPrices = (plan.currentPrices ?? []).map((candidate) =>
      candidate.id === params.id ? updated : candidate,
    );
    return HttpResponse.json(updated);
  }),
  http.post("*/api/v1/prices", async ({ request }) => {
    const body = (await request.json()) as PriceCreate;
    const now = new Date();
    const monthStart = `${String(now.getUTCFullYear())}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
    if (body.validFrom < monthStart) {
      return apiError("PRICE_LOCKED", "Price date is locked", 409);
    }
    const plan = catalogState.plans.find((candidate) => candidate.id === body.planId);
    if (plan === undefined) {
      return apiError("NOT_FOUND", "Plan not found", 404);
    }
    const price: Price = {
      ...body,
      id: `price-${String(Date.now())}`,
      locked: false,
      periodicity:
        body.concept === "MONTHLY_FEE" || body.concept === "MAINTENANCE_FEE"
          ? "MONTHLY"
          : "ONE_OFF",
      status: body.validFrom > monthStart ? "SCHEDULED" : "CURRENT",
      version: 1,
    };
    plan.prices = [...(plan.prices ?? []), price];
    if (price.status === "CURRENT") {
      plan.currentPrices = [price];
    }
    return HttpResponse.json({ price }, { status: 201 });
  }),
  http.get("*/api/v1/faq-entries", ({ request }) => {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const entries = orderedCatalog(
      includeInactive
        ? catalogState.faqEntries
        : catalogState.faqEntries.filter((entry) => entry.active),
    );
    const scenario = currentMockScenario();
    const admin =
      scenario.me.impersonation === undefined &&
      (scenario.me.membership?.roles.includes("ADMIN") ?? false);
    // S05 §6: MEMBER and INSTRUCTOR read `FaqReaderView`, without translation maps or usage.
    return HttpResponse.json(
      catalogResponse(
        admin
          ? entries
          : entries.map(({ active, answer, category, id, order, question, version }) => ({
              active,
              answer,
              category,
              id,
              order,
              question,
              version,
            })),
      ),
    );
  }),
  http.get("*/api/v1/faq-entries/filter-values", ({ request }) => {
    const field = new URL(request.url).searchParams.get("field");
    if (field !== "category") {
      return apiError("INVALID_FILTER", "Invalid FAQ filter", 400);
    }
    return HttpResponse.json([...new Set(catalogState.faqEntries.map((entry) => entry.category))]);
  }),
  http.post("*/api/v1/faq-entries", async ({ request }) => {
    const body = (await request.json()) as FaqCreate;
    const item: FaqEntry = {
      active: body.active ?? true,
      answer: localizedDefault(body.answer, ""),
      answerI18n: body.answer,
      category: localizedDefault(body.category, ""),
      categoryI18n: body.category,
      id: `faq-${String(Date.now())}`,
      order: body.order ?? catalogState.faqEntries.length * 10,
      question: localizedDefault(body.question, ""),
      questionI18n: body.question,
      version: 1,
    };
    catalogState.faqEntries.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.put("*/api/v1/faq-entries/order", async ({ request }) => {
    const body = (await request.json()) as FaqOrder;
    const ordered = orderedIds(catalogState.faqEntries, body.faqEntryIds);
    if (ordered === undefined) {
      return apiError("ORDER_INCOMPLETE", "FAQ order is incomplete", 422);
    }
    catalogState.faqEntries = ordered;
    return HttpResponse.json(catalogResponse(orderedCatalog(catalogState.faqEntries)));
  }),
  http.patch("*/api/v1/faq-entries/:id", async ({ params, request }) => {
    const entry = catalogState.faqEntries.find((candidate) => candidate.id === String(params.id));
    if (entry === undefined) {
      return apiError("NOT_FOUND", "FAQ entry not found", 404);
    }
    const body = (await request.json()) as FaqPatch;
    if (body.version !== entry.version) {
      return apiError("STALE_VERSION", "Stale FAQ version", 409);
    }
    const updated: FaqEntry = {
      ...entry,
      ...body,
      answer: localizedDefault(body.answer, entry.answer),
      ...(body.answer === undefined ? {} : { answerI18n: body.answer }),
      category: localizedDefault(body.category, entry.category),
      ...(body.category === undefined ? {} : { categoryI18n: body.category }),
      question: localizedDefault(body.question, entry.question),
      ...(body.question === undefined ? {} : { questionI18n: body.question }),
      version: entry.version + 1,
    };
    return HttpResponse.json(replaceCatalogItem(catalogState.faqEntries, updated));
  }),
  http.delete("*/api/v1/faq-entries/:id", ({ params }) => {
    const id = String(params.id);
    if (!catalogState.faqEntries.some((entry) => entry.id === id)) {
      return apiError("NOT_FOUND", "FAQ entry not found", 404);
    }
    catalogState.faqEntries = catalogState.faqEntries.filter((entry) => entry.id !== id);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get("*/api/v1/club-pages", ({ request }) => {
    if (
      currentMockScenario().clubPagesUnavailable === true &&
      mockBrowserStorage()?.getItem(MOCK_CLUB_PAGES_BACK_KEY) !== "1"
    ) {
      return apiError("INTERNAL_ERROR", "Unavailable", 500);
    }
    const active = new URL(request.url).searchParams.get("active");
    const pages =
      active === null
        ? catalogState.clubPages
        : catalogState.clubPages.filter((page) => page.active === (active === "true"));
    return HttpResponse.json(catalogResponse(pages));
  }),
  http.get("*/api/v1/club-pages/:key", ({ params }) => {
    const page = catalogState.clubPages.find((candidate) => candidate.key === String(params.key));
    return page === undefined
      ? apiError("NOT_FOUND", "Club page not found", 404)
      : HttpResponse.json(page);
  }),
  http.post("*/api/v1/club-pages", async ({ request }) => {
    const body = (await request.json()) as ClubPageCreate;
    if (!/^(?:RULES|PRIVACY|IMAGE_CONSENT|WELCOME_GUIDE|[a-z0-9-]{2,40})$/u.test(body.key)) {
      return validationError([{ code: "INVALID", field: "key" }]);
    }
    if (catalogState.clubPages.some((page) => page.key === body.key)) {
      return apiError("DUPLICATE_NAME", "Club page key already exists", 409);
    }
    const invalidBody = invalidClubPageBody(body.body);
    if (invalidBody !== undefined) {
      return validationError([{ code: "INVALID", field: invalidBody }]);
    }
    const now = "2026-09-09T19:00:00Z";
    const page: ClubPage = {
      ...body,
      history: [],
      lastChange: { at: now, by: "account-admin" },
      publishedAt: body.active ? now : null,
      version: 1,
    };
    catalogState.clubPages.push(page);
    return HttpResponse.json(page, { status: 201 });
  }),
  http.patch("*/api/v1/club-pages/:key", async ({ params, request }) => {
    const page = catalogState.clubPages.find((candidate) => candidate.key === String(params.key));
    if (page === undefined) {
      return apiError("NOT_FOUND", "Club page not found", 404);
    }
    const body = (await request.json()) as ClubPagePatch;
    if (body.version !== page.version) {
      return apiError("STALE_VERSION", "Stale club page version", 409);
    }
    const invalidBody = invalidClubPageBody(body.body);
    if (invalidBody !== undefined) {
      return validationError([{ code: "INVALID", field: invalidBody }]);
    }
    const now = "2026-09-09T19:10:00Z";
    const bodyChanged =
      body.body !== undefined && JSON.stringify(body.body) !== JSON.stringify(page.body);
    const publishes = (body.active === true && !page.active) || (page.active && bodyChanged);
    const history =
      publishes && page.active && page.publishedAt !== null
        ? [
            {
              body: page.body,
              by: page.lastChange.by,
              publishedAt: page.publishedAt,
              title: page.title,
              version: page.version,
            },
            ...(page.history ?? []),
          ].slice(0, 10)
        : page.history;
    const updated: ClubPage = {
      ...page,
      ...body,
      ...(history === undefined ? {} : { history }),
      lastChange: { at: now, by: "account-admin" },
      publishedAt: publishes ? now : page.publishedAt,
      version: publishes ? page.version + 1 : page.version,
    };
    catalogState.clubPages = catalogState.clubPages.map((candidate) =>
      candidate.key === updated.key ? updated : candidate,
    );
    return HttpResponse.json(updated);
  }),
  http.get("*/api/v1/public/:clubSlug/pages/:key", ({ params, request }) => {
    const page = catalogState.clubPages.find(
      (candidate) => candidate.key === String(params.key) && candidate.active,
    );
    if (page?.publishedAt == null) {
      return apiError("NOT_FOUND", "Club page not found", 404);
    }
    const locale = request.headers.get("Accept-Language") ?? "ca";
    return HttpResponse.json({
      active: true,
      body: pageText(page.body, locale),
      key: page.key,
      publishedAt: page.publishedAt,
      title: pageText(page.title, locale),
      version: page.version,
    });
  }),
  http.get("*/api/v1/saved-views", ({ request }) => {
    const listKey = new URL(request.url).searchParams.get("listKey");
    return HttpResponse.json(savedViews.filter((view) => view.listKey === listKey));
  }),
  http.post("*/api/v1/saved-views", async ({ request }) => {
    const body = (await request.json()) as SavedViewCreate;
    if (
      savedViews.some(
        (view) => view.listKey === body.listKey && normalized(view.name) === normalized(body.name),
      )
    ) {
      return apiError("SAVED_VIEW_NAME_TAKEN", "Saved view name taken", 409);
    }
    const view: SavedView = {
      ...body,
      id: `view-${body.listKey}-${String(savedViews.length + 1)}`,
      ownerAccountId: "account-admin",
      system: false,
      version: 1,
    };
    savedViews.push(view);
    return HttpResponse.json(view, { status: 201 });
  }),
  http.put("*/api/v1/saved-views/:id", async ({ params, request }) => {
    const body = (await request.json()) as SavedViewUpdate;
    const id = String(params.id);
    const index = savedViews.findIndex((view) => view.id === id);
    if (index < 0) {
      return apiError("NOT_FOUND", "Saved view not found", 404);
    }
    if (
      savedViews.some(
        (view) =>
          view.id !== id &&
          view.listKey === body.listKey &&
          normalized(view.name) === normalized(body.name),
      )
    ) {
      return apiError("SAVED_VIEW_NAME_TAKEN", "Saved view name taken", 409);
    }
    const current = savedViews[index];
    if (current === undefined) {
      return apiError("NOT_FOUND", "Saved view not found", 404);
    }
    const updated: SavedView = {
      ...body,
      id,
      ownerAccountId: current.ownerAccountId,
      system: current.system,
    };
    savedViews[index] = updated;
    return HttpResponse.json(updated);
  }),
  http.delete("*/api/v1/saved-views/:id", ({ params }) => {
    const index = savedViews.findIndex((view) => view.id === String(params.id));
    if (index < 0) {
      return apiError("NOT_FOUND", "Saved view not found", 404);
    }
    if (savedViews[index]?.system === true) {
      return apiError("FORBIDDEN", "System view cannot be deleted", 403);
    }
    savedViews.splice(index, 1);
    return new HttpResponse(null, { status: 204 });
  }),
  // S12 R-12-26 (E8-W01) «Exporta per a comptabilitat» (S14 engine, listKey accounting): one row per
  // receipt line; `200` with `facturacio-YYYY-MM.{csv|xlsx}`, or a queued `ACCOUNTING` job above
  // `syncMaxRows` (and under `exportsQueued`) followed in the exports drawer. ExportJob.format has no
  // CSV: a queued accounting export is the XLSX one (E8-W01 report, question to the api).
  http.get("*/api/v1/billing/exports", ({ request }) => {
    const refused = billingExportRefusal();
    if (refused !== undefined) return refused;
    const url = new URL(request.url);
    const period = url.searchParams.get("period") ?? "";
    const format = url.searchParams.get("format") ?? "csv";
    if (!isPeriod(period)) return validationError([{ code: "INVALID_FORMAT", field: "period" }]);
    if (format !== "csv" && format !== "xlsx") {
      return validationError([{ code: "INVALID", field: "format" }]);
    }
    const rows = accountingRows(period);
    if (format === "xlsx" && exportQueued(rows)) {
      const jobId = "00000000-0000-4000-8000-000000000e81";
      const job: ExportJob = {
        createdAt: "2026-08-26T08:00:00Z",
        format: "XLSX",
        id: jobId,
        kind: "ACCOUNTING",
        listKey: "accounting",
        progressPct: 0,
        status: "QUEUED",
      };
      exportPolls = 0;
      queuedExportRows.set(jobId, rows);
      exportJobsState = [job, ...exportJobsState.filter((item) => item.id !== job.id)];
      return HttpResponse.json({ jobId, statusUrl: `/api/v1/exports/${jobId}` }, { status: 202 });
    }
    const fileName = `facturacio-${period}.${format}`;
    return format === "csv"
      ? new HttpResponse(
          // UTF-8 with BOM and `;` (R-12-26); the rows themselves are the api's (E8-T02). SEPA-09:
          // the api's two last columns, after the sixteen original ones (18 in all).
          `\uFEFFnúmero;data;mes;número d'abonat;nom;NIF;concepte;base;% impost;impost;total;mètode;estat;data de cobrament;remesa;referència;Estat de l’últim cobrament;Data de devolució\n`,
          {
            headers: {
              "Content-Disposition": `attachment; filename="${fileName}"`,
              "Content-Type": "text/csv; charset=utf-8",
            },
          },
        )
      : new HttpResponse(mockExportBody("xlsx"), {
          headers: {
            "Content-Disposition": `attachment; filename="${fileName}"`,
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        });
  }),
  // S14 R-14-12 (E2): the receipts' list export, before the receipts' `GET /invoices/:id`.
  http.get("*/api/v1/invoices/export", ({ request }) => {
    const refused = billingExportRefusal();
    if (refused !== undefined) return refused;
    const rows = invoiceExportRows(request);
    if (rows instanceof Response) return rows;
    return listExport(request, "invoices", rows, "00000000-0000-4000-8000-000000000e82");
  }),
  // S12 (E8-W01): D6, the receipt drawer and the remittances page.
  ...memberBillingHandlers,
  ...billingHandlers,
  // E5-W03 (S08/S09/S15 back office) first: a waiting entry or a ring block of another world falls
  // through to its own handlers.
  ...backofficeHandlers,
  ...planningHandlers,
  // S16 (E9-W03): D18, the placement editor, D16 «Geometria», the setups history.
  ...courseHandlers,
  ...dayGridHandlers,
  // S09 (E5-W02) before the calendar world: a ring block on a mockup day is answered here.
  ...trainingHandlers,
  ...calendarHandlers,
  ...activityHandlers,
  ...bookingHandlers,
  // S11 (E7-W02): screen 11's feed, 12's preferences, push subscriptions and the unsubscribe page.
  ...notificationHandlers,
  // S10 (E6-W01, E6-W03): screens 20, 21 and 22, and D12.
  ...attendanceHandlers,
  http.get("*/api/v1/health", () =>
    HttpResponse.json({
      status: "UP",
      version: "0.0.0-mock",
      builtAt: "2026-09-05T00:00:00Z",
      // REL-02 (api): required since the adopted snapshot; a mock build records no commit.
      commit: null,
    }),
  ),
];

/** The S16 world (E9-W03): courses, placements, geometry, inventory, setups and their keys. */
function resetCourseMockState(): void {
  resetCourseState();
  resetCourseKeys();
}

export {
  activityState,
  COURSE_IDS,
  courseState,
  PLACEMENT_IDS,
  resetCourseMockState,
  SETUP_IDS,
  AGENDA_MOCK_NOW,
  AGENDA_SELECTED_CLASS_ID,
  ATTENDANCE_MOCK_NOW,
  BILLING_MOCK_NOW,
  billingState,
  INBOX_ALL_READ_AT,
  bookingState,
  catalogState,
  CONSOLE_CLUB_IDS,
  consoleState,
  currentMockScenario,
  ERASED_MEMBER_ID,
  JOBS_MOCK_NOW,
  mockExportBody,
  mockScenario,
  supportMe,
  NOTIFICATIONS_MOCK_NOW,
  planningState,
  resetActivityState,
  resetAttendanceMockState,
  resetAuditMockState,
  resetAuthMockState,
  resetBackofficeMockState,
  resetBillingMockState,
  resetBookingMockState,
  resetCatalogState,
  resetCensusRecordState,
  resetConsoleMockState,
  resetDashboardMockState,
  resetFollowupMockState,
  resetMemberSelfServiceState,
  resetMessagingMockState,
  resetMemberBillingState,
  resetNotificationMockState,
  resetOnboardingMockState,
  resetPlanningState,
  resetSettingsState,
  resetSignupMockState,
  resetTrainingMockState,
  setSignupMockToday,
  TRAINING_MOCK_NOW,
  trainingState,
  UNSUBSCRIBE_TOKENS,
  updateFollowupNoteMock,
  type MockScenario,
};
