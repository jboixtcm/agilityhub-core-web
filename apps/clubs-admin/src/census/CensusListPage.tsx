import {
  isApiError,
  itemsWith,
  listFields,
  type ApiClient,
  type components,
  type ListItemWith,
} from "@agilityhub/api-client";
import {
  fmtDate,
  fmtMaskedIban,
  fmtPlainDate,
  isPlainDate,
  normalizeLocale,
} from "@agilityhub/i18n";
import {
  Badge,
  Button,
  DogPhoto,
  Icon,
  UniversalList,
  type UniversalFilter,
  type UniversalFilterOperator,
  type UniversalListColumn,
  type UniversalListFilterColumn,
  type UniversalListLabels,
  type UniversalListSavedView,
  type UniversalListState,
  readUniversalListState,
  universalListSearchParams,
  useBranding,
} from "@agilityhub/ui";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useListExport } from "../audit/useListExport";
import { MANUAL_CHANNELS, type ManualChannel } from "../billing/shared";
import { loadDogDocumentTypes } from "../dashboard/readmission";
import {
  type AnnouncementAudience,
  AnnouncementSent,
  SendAnnouncementDialog,
} from "../messaging/SendAnnouncementDialog";

import { dateFilterInput } from "./date-filters";
import { resolveDogOwners } from "./dog-owners";

type MemberListItem = components["schemas"]["MemberListItem"];
type DogListItem = components["schemas"]["DogListItem"];
/** A row of D5: the keys of its visible columns, and always the name (the row's label). */
type MemberRow = ListItemWith<MemberListItem, "fullName">;
/** A row of D15: the keys of its visible columns, and always the dog's name (the row's label). */
type DogRow = ListItemWith<DogListItem, "name">;
type ListFilter = components["schemas"]["Filter"];
type MemberListResponse = components["schemas"]["ListPageMemberListItem"];
type DogListResponse = components["schemas"]["ListPageDogListItem"];
type SavedView = components["schemas"]["SavedView"];
type SavedViewCreate = components["schemas"]["SavedViewCreate"];
type SavedViewUpdate = components["schemas"]["SavedViewUpdate"];

type CensusKind = "dogs" | "members";

interface ListData<Row> {
  appliedFilters: ListFilter[];
  items: Row[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/**
 * Asked for whatever the visible columns (CONVENCIONS_API §4 `fields`, api E5-T22): the row's
 * label names the member or the dog.
 */
const MEMBER_ROW_FIELDS = ["fullName"] as const;
const DOG_ROW_FIELDS = ["name"] as const;
/** A column that shows another key than its own: the dogs' «Guia» shows `handlerName`. */
const COLUMN_FIELDS: Readonly<Record<string, readonly string[]>> = { handler: ["handlerName"] };

const MEMBER_DEFAULT_COLUMNS = [
  "fullName",
  "dogs",
  "plan",
  "displayStatus",
  "familyGroup",
  "familyGroupHolder",
];
const DOG_DEFAULT_COLUMNS = [
  "name",
  "breed",
  "level",
  "owner",
  "freeTraining",
  "licenses",
  "displayStatus",
];
// S03 §2 D5: only the status chip «Alta» applies by default; the universal filter starts inactive.
const MEMBER_DEFAULT_FILTERS: UniversalFilter[] = [
  { field: "status", operator: "eq", value: "ACTIVE" },
];
const DOG_DEFAULT_FILTERS: UniversalFilter[] = [
  { field: "status", operator: "eq", value: "ACTIVE" },
];

function filterValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(filterValue).join(",");
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? String(value)
    : "";
}

/** A `PaymentMethodView.channel` with its own label (`ManualChannel`); the api's field is free. */
function isLabelledChannel(channel: string | null | undefined): channel is ManualChannel {
  return MANUAL_CHANNELS.some((value) => value === channel);
}

/** E8-W04 round 2: a `displayStatus` filter reads its label («baixa prevista»), never the code. */
function memberDisplayStatusFilterLabel(
  value: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  switch (value) {
    case "ACTIVE":
      return t("census:members.statusFilter.ACTIVE");
    case "INACTIVE_PERIOD":
      return t("census:members.statusFilter.INACTIVE_PERIOD");
    case "LEAVE_SCHEDULED":
      return t("census:members.statusFilter.LEAVE_SCHEDULED");
    default:
      return value;
  }
}

function apiFilters(filters: readonly UniversalFilter[]): string[] {
  return filters.map((filter) => `${filter.field}:${filter.operator}:${filter.value}`);
}

function savedViewFilters(filters: readonly UniversalFilter[]): ListFilter[] {
  return filters.map((filter) => ({
    field: filter.field,
    op: filter.operator,
    value: filter.value,
  }));
}

function universalFilters(filters: readonly ListFilter[]): UniversalFilter[] {
  return filters.map((filter) => ({
    field: filter.field,
    operator: filter.op,
    value: filterValue(filter.value),
  }));
}

function toUniversalSavedView(view: SavedView): UniversalListSavedView {
  return {
    columns: [...view.columns],
    filters: universalFilters(view.filters),
    id: view.id,
    name: view.name,
    shared: view.shared,
    sort: [...view.sort],
    system: view.system,
  };
}

function queryFor(kind: CensusKind, state: UniversalListState) {
  const requestedFields = [
    ...(kind === "members" ? MEMBER_ROW_FIELDS : DOG_ROW_FIELDS),
    // WEB-05: the row shows the photo's thumbnail, else the photo (the api sends no thumbnail for
    // a photo it cannot reduce); the members' `dogs[]` carry both without being asked.
    ...(kind === "dogs" ? ["photoUrl", "photoThumbnailUrl"] : []),
    ...state.columns.flatMap((column) => COLUMN_FIELDS[column] ?? [column]),
  ];
  return {
    fields: listFields(requestedFields),
    filter: apiFilters(state.filters),
    page: state.page,
    ...(state.q === "" ? {} : { q: state.q }),
    size: state.size,
    sort: state.sort,
  };
}

/**
 * A list date: a business date (`YYYY-MM-DD`) is the day it names (R-06-14); an instant
 * (`levelAssignedAt`, `registeredAt`) is the club's calendar day of it, never UTC's nor the
 * browser's (E11-W02 round 2, INC-41).
 */
function formatDate(
  value: string,
  locale: string,
  timeZone: string,
  presentation: "short" | "dayMonthNumeric" = "short",
): string {
  return isPlainDate(value)
    ? fmtPlainDate(value, normalizeLocale(locale), presentation)
    : fmtDate(value, normalizeLocale(locale), timeZone, presentation);
}

function toneForStatus(kind: components["schemas"]["DisplayStatus"]["kind"]) {
  if (kind === "ACTIVE") {
    return "success" as const;
  }
  if (kind === "INACTIVE_PERIOD" || kind === "LEAVE_SCHEDULED" || kind === "PENDING") {
    return "warning" as const;
  }
  return "danger" as const;
}

function levelChip(code: string): ReactNode {
  return <span className="census-level-chip">{code}</span>;
}

function useCensusData<Row extends DogRow | MemberRow>(
  client: ApiClient,
  kind: CensusKind,
  state: UniversalListState,
) {
  const [data, setData] = useState<ListData<Row>>();
  const [failure, setFailure] = useState<{ error: unknown; key: string }>();
  const [completedKey, setCompletedKey] = useState("");
  const [reload, setReload] = useState(0);
  const requestKey = JSON.stringify({ kind, reload, state });

  useEffect(() => {
    let current = true;
    const request: Promise<{ data?: DogListResponse | MemberListResponse }> =
      kind === "members"
        ? client.GET("/members", { params: { query: queryFor(kind, state) } })
        : client.GET("/dogs", { params: { query: queryFor(kind, state) } });
    void request.then(
      (result) => {
        if (!current) {
          return;
        }
        if (result.data === undefined) {
          setFailure({
            error: new TypeError("List response did not contain data"),
            key: requestKey,
          });
        } else {
          try {
            // An item without the row's label breaks the contract: the list shows its error.
            const items =
              kind === "members"
                ? itemsWith(result.data.items as MemberListItem[], MEMBER_ROW_FIELDS)
                : itemsWith(result.data.items as DogListItem[], DOG_ROW_FIELDS);
            setData({ ...result.data, items } as ListData<Row>);
            setFailure(undefined);
          } catch (error) {
            setFailure({ error, key: requestKey });
          }
        }
        setCompletedKey(requestKey);
      },
      (reason: unknown) => {
        if (current) {
          setFailure({ error: reason, key: requestKey });
          setCompletedKey(requestKey);
        }
      },
    );
    return () => {
      current = false;
    };
  }, [client, kind, reload, requestKey, state]);

  return {
    data,
    error: failure?.key === requestKey ? failure.error : undefined,
    loading: completedKey !== requestKey,
    retry: () => {
      setReload((value) => value + 1);
    },
  };
}

function useSavedViews(
  client: ApiClient,
  listKey: CensusKind,
  onDefaultView: (view: UniversalListSavedView) => void,
) {
  const [views, setViews] = useState<SavedView[]>([]);

  useEffect(() => {
    let current = true;
    void client.GET("/saved-views", { params: { query: { listKey } } }).then(
      (result) => {
        if (current && result.data !== undefined) {
          setViews(result.data);
          const defaultViewId = localStorage.getItem(`agilityhub.list.defaultView.${listKey}`);
          const defaultView = result.data.find((view) => view.id === defaultViewId);
          if (defaultView !== undefined && new URLSearchParams(window.location.search).size === 0) {
            onDefaultView(toUniversalSavedView(defaultView));
          }
        }
      },
      () => {
        // E11-W02 step 4: without its saved views the list still works; its own read says what failed.
      },
    );
    return () => {
      current = false;
    };
  }, [client, listKey, onDefaultView]);

  const create = async (
    name: string,
    shared: boolean,
    state: UniversalListState,
  ): Promise<UniversalListSavedView> => {
    const body: SavedViewCreate = {
      columns: state.columns,
      filters: savedViewFilters(state.filters),
      listKey,
      name,
      shared,
      sort: state.sort,
    };
    const result = await client.POST("/saved-views", { body });
    if (result.data === undefined) {
      throw new TypeError("Saved view response did not contain data");
    }
    setViews((current) => [...current, result.data]);
    return toUniversalSavedView(result.data);
  };

  const rename = async (
    view: UniversalListSavedView,
    name: string,
  ): Promise<UniversalListSavedView> => {
    const source = views.find((item) => item.id === view.id);
    if (source === undefined) {
      throw new TypeError("Saved view version is unavailable");
    }
    const body: SavedViewUpdate = {
      columns: view.columns,
      filters: savedViewFilters(view.filters),
      listKey,
      name,
      shared: view.shared,
      sort: view.sort,
      version: source.version,
    };
    const result = await client.PUT("/saved-views/{id}", {
      body,
      params: { path: { id: view.id } },
    });
    if (result.data === undefined) {
      throw new TypeError("Saved view response did not contain data");
    }
    setViews((current) => current.map((item) => (item.id === view.id ? result.data : item)));
    return toUniversalSavedView(result.data);
  };

  const remove = async (id: string): Promise<void> => {
    await client.DELETE("/saved-views/{id}", { params: { path: { id } } });
    setViews((current) => current.filter((view) => view.id !== id));
  };

  return { create, remove, rename, views: views.map(toUniversalSavedView) };
}

function useSyncedListState(kind: CensusKind, modules: readonly string[]) {
  const defaults =
    kind === "members"
      ? {
          columns: MEMBER_DEFAULT_COLUMNS.filter(
            (column) =>
              (column !== "plan" || modules.includes("BILLING")) &&
              (!column.startsWith("familyGroup") || modules.includes("FAMILY_GROUP")),
          ),
          filters: MEMBER_DEFAULT_FILTERS,
          size: 50 as const,
          sort: ["memberNumber,asc"],
        }
      : {
          columns: DOG_DEFAULT_COLUMNS.filter(
            (column) => column !== "freeTraining" || modules.includes("FREE_TRAINING"),
          ),
          filters: DOG_DEFAULT_FILTERS,
          size: 50 as const,
          sort: [],
        };
  const [state, setState] = useState(() =>
    readUniversalListState(window.location.search, defaults),
  );
  const update = useCallback((next: UniversalListState, origin?: "preference") => {
    if (origin !== "preference") {
      const parameters = universalListSearchParams(next);
      window.history.replaceState(null, "", `${window.location.pathname}?${parameters.toString()}`);
    }
    setState(next);
  }, []);
  const applySavedView = useCallback((view: UniversalListSavedView) => {
    setState((current) => {
      const next = {
        ...current,
        columns: view.columns,
        filters: view.filters,
        page: 0,
        sort: view.sort,
      };
      const parameters = universalListSearchParams(next);
      window.history.replaceState(null, "", `${window.location.pathname}?${parameters.toString()}`);
      return next;
    });
  }, []);
  return [state, update, applySavedView] as const;
}

function useFilterValues(client: ApiClient, kind: CensusKind, state: UniversalListState) {
  return useCallback(
    async (field: string) => {
      const query = {
        field,
        filter: apiFilters(state.filters.filter((filter) => filter.field !== field)),
        ...(state.q === "" ? {} : { q: state.q }),
      };
      const result =
        kind === "members"
          ? await client.GET("/members/filter-values", { params: { query } })
          : await client.GET("/dogs/filter-values", { params: { query } });
      if (result.data === undefined) {
        throw new TypeError("Filter values response did not contain data");
      }
      return result.data.values.map((item) => ({
        ...item,
        value: filterValue(item.value),
      }));
    },
    [client, kind, state.filters, state.q],
  );
}

/** The active count for the header's badge; `undefined` until read, or when the read fails. */
function useActiveCount(client: ApiClient, kind: CensusKind): number | undefined {
  const [count, setCount] = useState<{ kind: CensusKind; value: number | undefined }>();
  useEffect(() => {
    let current = true;
    const query = {
      fields: "id",
      filter: ["status:eq:ACTIVE"],
      page: 0,
      size: 20 as const,
      sort: [] as string[],
    };
    const request =
      kind === "members"
        ? client.GET("/members", { params: { query } })
        : client.GET("/dogs", { params: { query } });
    // E11-W02 round 2 (review #12): no badge without a count read (never a false «0 d'alta»);
    // the list's own read says what failed.
    void request.then(
      (result) => {
        if (current) setCount({ kind, value: result.data?.totalItems });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [client, kind]);
  return count?.kind === kind ? count.value : undefined;
}

/** The club's dog document types' labels by key (`census.dogDocumentTypes`), read once. */
function useDocumentTypeLabels(client: ApiClient, language: string): ReadonlyMap<string, string> {
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(() => new Map());
  useEffect(() => {
    let current = true;
    loadDogDocumentTypes(client, language).then(
      (types) => {
        if (current) setLabels(new Map(types.map((type) => [type.key, type.label])));
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [client, language]);
  return labels;
}

function CensusListPage({ client, kind }: { client: ApiClient; kind: CensusKind }) {
  const { i18n, t } = useTranslation(["census", "enums", "errors", "admin-census"]);
  const branding = useBranding();
  const modules = branding.modules;
  const [state, setState, applySavedView] = useSyncedListState(kind, modules);
  const { data, error, loading, retry } = useCensusData<DogRow | MemberRow>(client, kind, state);
  const savedViews = useSavedViews(client, kind, applySavedView);
  const loadFilterValues = useFilterValues(client, kind, state);
  const activeCount = useActiveCount(client, kind);
  const listExport = useListExport(client);
  const locale = i18n.resolvedLanguage ?? branding.defaultLocale;
  const timeZone = branding.timeZone;
  const documentTypeLabels = useDocumentTypeLabels(client, i18n.resolvedLanguage ?? i18n.language);
  // A pending document by its type's label (`census.dogDocumentTypes`), as D10 names it; while the
  // labels load, or for a type the club no longer lists, «Document pendent» (never its key).
  const documentLabels = useCallback(
    (documents: readonly string[] | undefined) =>
      documents === undefined || documents.length === 0
        ? t("census:values.empty")
        : documents
            .map((key) => documentTypeLabels.get(key) ?? t("admin-census:member.documentPending"))
            .join(" · "),
    [documentTypeLabels, t],
  );
  // «Enviar comunicat» (S11 R-11-13): the recipients the dialog was opened with.
  const [announcement, setAnnouncement] = useState<AnnouncementAudience>();
  const [announcementSent, setAnnouncementSent] = useState<number>();
  const [ownersPending, setOwnersPending] = useState(false);
  const [ownersError, setOwnersError] = useState<string>();

  /** D15's selection is dogs: the dialog sends to their owners, each once (read, not guessed). */
  const announceToOwners = async (dogIds: readonly string[]) => {
    setOwnersPending(true);
    setOwnersError(undefined);
    try {
      // Every selected dog, by batches (E7-W01 round 2 #6): a dog the api did not return would
      // leave its owner out, so the dialog does not open with an incomplete audience.
      const { memberIds, missing } = await resolveDogOwners(client, dogIds);
      if (missing.length > 0) {
        setOwnersError(t("census:list.ownersMissing", { count: missing.length }));
        return;
      }
      setAnnouncement({ dogs: dogIds.length, kind: "selection", memberIds });
    } catch (cause) {
      setOwnersError(
        isApiError(cause) && cause.status !== 0
          ? t(`errors:${cause.code}`, { defaultValue: t("census:list.genericError") })
          : t("census:list.genericError"),
      );
    } finally {
      setOwnersPending(false);
    }
  };

  const operatorLabels: Record<UniversalFilterOperator, string> = {
    between: t("census:list.operators.between"),
    contains: t("census:list.operators.contains"),
    eq: t("census:list.operators.eq"),
    exists: t("census:list.operators.exists"),
    gt: t("census:list.operators.gt"),
    gte: t("census:list.operators.gte"),
    in: t("census:list.operators.in"),
    lt: t("census:list.operators.lt"),
    lte: t("census:list.operators.lte"),
    ne: t("census:list.operators.ne"),
    nin: t("census:list.operators.nin"),
    startsWith: t("census:list.operators.startsWith"),
  };

  const commonLabels = {
    addFilter: t("census:list.addFilter"),
    clearFilters: t("census:list.clearFilters"),
    closeError: t("census:list.closeError"),
    columns: t("census:list.columns"),
    createView: t("census:list.createView"),
    defaultView: t("census:list.defaultView"),
    deleteView: t("census:list.deleteView"),
    export: t("census:list.export"),
    filter: t("census:list.filter"),
    filterField: t("census:list.filterField"),
    filterOperator: t("census:list.filterOperator"),
    filterValue: t("census:list.filterValue"),
    formatPdf: t("census:list.formatPdf"),
    formatXlsx: t("census:list.formatXlsx"),
    loading: t("census:list.loading"),
    loadingFilterValues: t("census:list.loadingFilterValues"),
    nextPage: t("census:list.nextPage"),
    noSavedView: t("census:list.noSavedView"),
    operators: operatorLabels,
    page: (page: number, totalPages: number) => t("census:list.page", { page, totalPages }),
    previousPage: t("census:list.previousPage"),
    removeFilter: (field: string) => t("census:list.removeFilter", { field }),
    renameView: t("census:list.renameView"),
    retry: t("census:list.retry"),
    rowsPerPage: t("census:list.rowsPerPage"),
    saveError: t("census:list.saveError"),
    saveViewName: t("census:list.saveViewName"),
    selectAll: t("census:list.selectAll"),
    selected: (count: number) => t("census:list.selected", { count }),
    sharedView: t("census:list.sharedView"),
    sortAscending: (column: string) => t("census:list.sortAscending", { column }),
    sortDescending: (column: string) => t("census:list.sortDescending", { column }),
    view: (name: string) => t("census:list.view", { name }),
    views: t("census:list.views"),
  };

  // A cell reads only the key its column asks for; one the row does not have reads «—».
  const memberStatus = useCallback(
    (item: MemberRow) => {
      const status = item.displayStatus;
      if (status === undefined) return t("census:values.empty");
      const label =
        status.kind === "ACTIVE"
          ? t("census:values.activeMember")
          : status.kind === "INACTIVE_PERIOD"
            ? status.date == null
              ? t("census:members.status.inactive")
              : t("census:members.status.inactiveUntil", {
                  date: formatDate(status.date, locale, timeZone),
                })
            : status.kind === "LEAVE_SCHEDULED" && status.date != null
              ? t("census:members.status.leaveScheduled", {
                  date: formatDate(status.date, locale, timeZone),
                })
              : status.kind === "LEFT"
                ? t("census:members.statuses.left")
                : status.label;
      return <Badge tone={toneForStatus(status.kind)}>{label}</Badge>;
    },
    [locale, t, timeZone],
  );

  const dogStatus = useCallback(
    (item: DogRow) => {
      const status = item.displayStatus;
      if (status === undefined) return t("census:values.empty");
      const label =
        status.kind === "ACTIVE"
          ? t("census:values.activeDog")
          : status.kind === "INACTIVE"
            ? t("census:dogs.statuses.inactive")
            : status.label;
      return <Badge tone={toneForStatus(status.kind)}>{label}</Badge>;
    },
    [t],
  );

  const memberColumns = useMemo<UniversalListColumn<MemberRow>[]>(
    () =>
      [
        {
          key: "fullName",
          label: t("census:members.columns.fullName"),
          render: (item) => item.fullName,
          sortKey: "lastName",
        },
        {
          key: "dogs",
          label: t("census:members.columns.dogs"),
          render: (item) => (
            <span className="census-dogs-cell">
              {/* A member without dogs reads «—»: the row link in this cell always has a name. */}
              {(item.dogs ?? []).length === 0
                ? t("census:values.empty")
                : (item.dogs ?? []).map((dog) => (
                    <span className="ah-dog-identity" key={dog.id}>
                      <DogPhoto name={dog.name} src={dog.photoThumbnailUrl ?? dog.photoUrl} />
                      {dog.name} {dog.level === undefined ? null : levelChip(dog.level.code)}
                    </span>
                  ))}
            </span>
          ),
        },
        ...(modules.includes("BILLING")
          ? [
              {
                key: "plan",
                label: t("census:members.columns.plan"),
                render: (item: MemberRow) => item.plan?.name ?? t("census:values.empty"),
              },
            ]
          : []),
        {
          key: "displayStatus",
          label: t("census:members.columns.displayStatus"),
          render: memberStatus,
        },
        {
          key: "memberNumber",
          label: t("census:members.columns.memberNumber"),
          render: (item) => item.memberNumber,
          sortKey: "memberNumber",
        },
        {
          key: "contact",
          label: t("census:members.columns.contact"),
          render: (item) =>
            [
              ...(item.contact?.emails.map((entry) => entry.email) ?? []),
              ...(item.contact?.phones.map((entry) => `${entry.prefix}${entry.number}`) ?? []),
            ].join(" · "),
        },
        ...(modules.includes("BILLING")
          ? [
              {
                key: "paymentMethod",
                label: t("census:members.columns.paymentMethod"),
                // The masked account, else the channel's or the type's label, never its code. The
                // api's `channel` is a free string: one with no label reads the type's (E11-W05).
                render: (item: MemberRow) =>
                  fmtMaskedIban(item.paymentMethod?.maskedAccount) ??
                  (item.paymentMethod === undefined
                    ? t("census:values.empty")
                    : isLabelledChannel(item.paymentMethod.channel)
                      ? t(`enums:paymentChannel.${item.paymentMethod.channel}`)
                      : t(`enums:paymentMethodType.${item.paymentMethod.type}`)),
              },
              {
                key: "nextInvoiceDate",
                label: t("census:members.columns.nextInvoiceDate"),
                render: (item: MemberRow) =>
                  item.nextInvoiceDate == null
                    ? t("census:values.empty")
                    : formatDate(item.nextInvoiceDate, locale, timeZone),
                sortKey: "nextInvoiceDate",
              },
            ]
          : []),
        ...(modules.includes("FAMILY_GROUP")
          ? [
              {
                key: "familyGroup",
                label: t("census:members.columns.familyGroup"),
                render: (item: MemberRow) =>
                  item.familyGroup == null
                    ? t("census:values.empty")
                    : t("census:members.columns.familyGroup"),
              },
              {
                key: "familyGroupHolder",
                label: t("census:members.columns.familyGroupHolder"),
                render: (item: MemberRow) =>
                  item.familyGroupHolder
                    ? t("census:members.columns.familyGroupHolder")
                    : t("census:values.empty"),
              },
            ]
          : []),
        {
          key: "joinedAt",
          label: t("census:members.columns.joinedAt"),
          render: (item) =>
            item.joinedAt == null
              ? t("census:values.empty")
              : formatDate(item.joinedAt, locale, timeZone),
          sortKey: "joinedAt",
        },
        {
          key: "leaveDate",
          label: t("census:members.columns.leaveDate"),
          render: (item) =>
            item.leaveDate == null
              ? t("census:values.empty")
              : formatDate(item.leaveDate, locale, timeZone),
          sortKey: "leaveDate",
        },
        {
          key: "leaveSource",
          label: t("census:members.columns.leaveSource"),
          render: (item) =>
            item.leaveSource == null
              ? t("census:values.empty")
              : t(`enums:leaveSource.${item.leaveSource}`),
        },
        {
          key: "inactivityUntil",
          label: t("census:members.columns.inactivityUntil"),
          render: (item) =>
            item.inactivityUntil == null
              ? t("census:values.empty")
              : formatDate(item.inactivityUntil, locale, timeZone),
        },
        {
          key: "bookingBlocked",
          label: t("census:members.columns.bookingBlocked"),
          render: (item) => (item.bookingBlocked ? t("census:values.yes") : t("census:values.no")),
        },
        {
          key: "imageRights",
          label: t("census:members.columns.imageRights"),
          render: (item) =>
            item.imageRights?.granted === true ? t("census:values.yes") : t("census:values.no"),
        },
        {
          key: "roles",
          label: t("census:members.columns.roles"),
          render: (item) =>
            (item.roles ?? [])
              .map((role) =>
                role === "INSTRUCTOR"
                  ? t("census:values.instructor")
                  : role === "ADMIN"
                    ? t("census:values.admin")
                    : t("census:values.member"),
              )
              .join(", "),
        },
        {
          key: "city",
          label: t("census:members.columns.city"),
          render: (item) => item.city,
          sortKey: "city",
        },
        {
          key: "postalCode",
          label: t("census:members.columns.postalCode"),
          render: (item) => item.postalCode,
        },
        {
          key: "pendingDocuments",
          label: t("census:members.columns.pendingDocuments"),
          render: (item) => documentLabels(item.pendingDocuments),
        },
        ...(modules.includes("FREE_TRAINING")
          ? [
              {
                key: "freeTraining",
                label: t("census:members.columns.freeTraining"),
                render: (item: MemberRow) =>
                  item.freeTraining === true ? t("census:values.yes") : t("census:values.no"),
              },
            ]
          : []),
        {
          key: "birthday",
          label: t("census:members.columns.birthday"),
          // Use a leap year only for formatting a month/day, including 29 February.
          render: (item) =>
            item.birthday == null
              ? t("census:values.empty")
              : fmtPlainDate(`2000-${item.birthday}`, normalizeLocale(locale), "dayMonthNumeric"),
        },
        {
          key: "birthDate",
          label: t("census:members.columns.birthDate"),
          render: (item) =>
            item.birthDate == null
              ? t("census:values.empty")
              : formatDate(item.birthDate, locale, timeZone),
        },
        {
          key: "age",
          label: t("census:members.columns.age"),
          render: (item) => item.age ?? t("census:values.empty"),
        },
        {
          key: "gender",
          label: t("census:members.columns.gender"),
          render: (item) =>
            item.gender === "FEMALE"
              ? t("census:values.female")
              : item.gender === "MALE"
                ? t("census:values.male")
                : t("census:values.unspecified"),
        },
        {
          key: "idDocument",
          label: t("census:members.columns.idDocument"),
          render: (item) => item.idDocument,
        },
      ] satisfies UniversalListColumn<MemberRow>[],
    [documentLabels, locale, memberStatus, modules, t, timeZone],
  );

  const dogColumns = useMemo<UniversalListColumn<DogRow>[]>(
    () =>
      [
        {
          key: "name",
          label: t("census:dogs.columns.name"),
          render: (item) => (
            <span className="ah-dog-identity">
              <DogPhoto name={item.name} src={item.photoThumbnailUrl ?? item.photoUrl} />
              {item.name}
            </span>
          ),
          sortKey: "name",
        },
        {
          key: "breed",
          label: t("census:dogs.columns.breed"),
          render: (item) => item.breed,
          sortKey: "breed",
        },
        {
          key: "level",
          label: t("census:dogs.columns.level"),
          render: (item) =>
            item.level === undefined ? t("census:values.empty") : levelChip(item.level.code),
          sortKey: "levelOrder",
        },
        {
          key: "owner",
          label: t("census:dogs.columns.owner"),
          render: (item) => item.owner?.fullName ?? t("census:values.empty"),
          sortKey: "ownerLastName",
        },
        {
          key: "handler",
          label: t("census:dogs.columns.handler"),
          render: (item) => item.handlerName ?? t("census:values.empty"),
        },
        ...(modules.includes("FREE_TRAINING")
          ? [
              {
                key: "freeTraining",
                label: t("census:dogs.columns.freeTraining"),
                render: (item: DogRow) =>
                  item.freeTraining?.allowed === true ? (
                    <Badge tone="success">{t("census:values.freeTraining")}</Badge>
                  ) : (
                    t("census:values.empty")
                  ),
              },
            ]
          : []),
        {
          key: "licenses",
          label: t("census:dogs.columns.licenses"),
          // The contract makes `licenses` optional (a list read with `fields` may leave it out).
          render: (item) =>
            (item.licenses ?? []).length === 0
              ? t("census:values.empty")
              : (item.licenses ?? [])
                  .map(
                    (license) =>
                      `${license.organisation} ${license.number}${license.grade === undefined ? "" : ` (${license.grade})`}`,
                  )
                  .join(" · "),
        },
        {
          key: "displayStatus",
          label: t("census:dogs.columns.displayStatus"),
          render: dogStatus,
        },
        {
          key: "sex",
          label: t("census:dogs.columns.sex"),
          render: (item) =>
            item.sex === "FEMALE" ? t("census:values.female") : t("census:values.male"),
        },
        {
          key: "birthDate",
          label: t("census:dogs.columns.birthDate"),
          render: (item) =>
            item.birthDate == null
              ? t("census:values.empty")
              : formatDate(item.birthDate, locale, timeZone),
        },
        {
          key: "age",
          label: t("census:dogs.columns.age"),
          render: (item) => t("census:values.years", { count: item.age }),
        },
        {
          key: "chip",
          label: t("census:dogs.columns.chip"),
          render: (item) => item.chip,
        },
        {
          key: "pendingDocuments",
          label: t("census:dogs.columns.pendingDocuments"),
          render: (item) => documentLabels(item.pendingDocuments),
        },
        {
          key: "levelAssignedAt",
          label: t("census:dogs.columns.levelAssignedAt"),
          render: (item) =>
            item.levelAssignedAt === undefined
              ? t("census:values.empty")
              : formatDate(item.levelAssignedAt, locale, timeZone),
          sortKey: "levelAssignedAt",
        },
        ...(modules.includes("PACKS")
          ? [
              {
                key: "pack",
                label: t("census:dogs.columns.pack"),
                render: (item: DogRow) =>
                  item.pack === undefined
                    ? t("census:values.empty")
                    : `${String(item.pack.remaining)}/${String(item.pack.total)}`,
              },
            ]
          : []),
        {
          key: "registeredAt",
          label: t("census:dogs.columns.registeredAt"),
          render: (item) =>
            item.registeredAt === undefined
              ? t("census:values.empty")
              : formatDate(item.registeredAt, locale, timeZone, "dayMonthNumeric"),
          sortKey: "registeredAt",
        },
      ] satisfies UniversalListColumn<DogRow>[],
    [documentLabels, dogStatus, locale, modules, t, timeZone],
  );

  const memberFilterColumns: UniversalListFilterColumn[] = [
    { key: "memberNumber", label: t("census:members.columns.memberNumber"), type: "number" },
    { key: "lastName", label: t("census:members.filters.lastName"), type: "text" },
    { key: "fullName", label: t("census:members.filters.fullName"), type: "text" },
    { key: "status", label: t("census:members.filters.status"), type: "enum" },
    { key: "displayStatus", label: t("census:members.filters.displayStatus"), type: "enum" },
    ...(modules.includes("BILLING")
      ? [
          {
            key: "planId",
            label: t("census:members.filters.planId"),
            type: "relation" as const,
          },
          {
            key: "priceId",
            label: t("census:members.filters.priceId"),
            type: "relation" as const,
          },
          {
            key: "paymentMethodType",
            label: t("census:members.filters.paymentMethodType"),
            type: "enum" as const,
          },
          {
            key: "nextInvoiceDate",
            label: t("census:members.columns.nextInvoiceDate"),
            type: "date" as const,
          },
        ]
      : []),
    { key: "joinedAt", label: t("census:members.columns.joinedAt"), type: "date" },
    { key: "leaveDate", label: t("census:members.columns.leaveDate"), type: "date" },
    { key: "leaveSource", label: t("census:members.columns.leaveSource"), type: "enum" },
    { key: "inactivityUntil", label: t("census:members.columns.inactivityUntil"), type: "date" },
    {
      key: "hasPendingRequest",
      label: t("census:members.filters.hasPendingRequest"),
      type: "boolean",
    },
    { key: "bookingBlocked", label: t("census:members.filters.bookingBlocked"), type: "boolean" },
    ...(modules.includes("FAMILY_GROUP")
      ? [
          {
            key: "familyGroupId",
            label: t("census:members.filters.familyGroupId"),
            type: "relation" as const,
          },
        ]
      : []),
    {
      key: "imageRightsGranted",
      label: t("census:members.filters.imageRightsGranted"),
      type: "boolean",
    },
    { key: "roles", label: t("census:members.columns.roles"), type: "enum" },
    { key: "city", label: t("census:members.columns.city"), type: "relation" },
    { key: "postalCode", label: t("census:members.columns.postalCode"), type: "text" },
    { key: "dogLevelId", label: t("census:members.filters.dogLevelId"), type: "relation" },
    { key: "dogName", label: t("census:members.filters.dogName"), type: "text" },
    {
      key: "hasPendingDocuments",
      label: t("census:members.filters.hasPendingDocuments"),
      type: "boolean",
    },
    ...(modules.includes("FREE_TRAINING")
      ? [
          {
            key: "freeTrainingAllowed",
            label: t("census:members.filters.freeTrainingAllowed"),
            type: "boolean" as const,
          },
        ]
      : []),
    { key: "gender", label: t("census:members.columns.gender"), type: "enum" },
    { key: "birthDate", label: t("census:members.columns.birthDate"), type: "date" },
  ];
  const dogFilterColumns: UniversalListFilterColumn[] = [
    { key: "name", label: t("census:dogs.columns.name"), type: "text" },
    { key: "breed", label: t("census:dogs.columns.breed"), type: "text" },
    { key: "levelId", label: t("census:dogs.columns.level"), type: "relation" },
    { key: "memberId", label: t("census:dogs.filters.memberId"), type: "relation" },
    { key: "ownerName", label: t("census:dogs.filters.ownerName"), type: "text" },
    { key: "handlerName", label: t("census:dogs.filters.handlerName"), type: "text" },
    { key: "status", label: t("census:dogs.filters.status"), type: "enum" },
    ...(modules.includes("FREE_TRAINING")
      ? [
          {
            key: "freeTrainingAllowed",
            label: t("census:dogs.filters.freeTrainingAllowed"),
            type: "boolean" as const,
          },
        ]
      : []),
    { key: "hasLicense", label: t("census:dogs.filters.hasLicense"), type: "boolean" },
    {
      key: "licenseOrganisation",
      label: t("census:dogs.filters.licenseOrganisation"),
      type: "relation",
    },
    {
      key: "hasPendingDocuments",
      label: t("census:dogs.filters.hasPendingDocuments"),
      type: "boolean",
    },
    { key: "sex", label: t("census:dogs.columns.sex"), type: "enum" },
    { key: "birthDate", label: t("census:dogs.columns.birthDate"), type: "date" },
    { key: "chip", label: t("census:dogs.columns.chip"), type: "text" },
    { key: "registeredAt", label: t("census:dogs.columns.registeredAt"), type: "date" },
    { key: "levelAssignedAt", label: t("census:dogs.columns.levelAssignedAt"), type: "date" },
  ];

  const memberLabels: UniversalListLabels<MemberRow> = {
    ...commonLabels,
    emptyDescription: t("census:members.emptyDescription"),
    emptyTitle: t("census:members.emptyTitle"),
    search: t("census:members.search"),
    selectRow: (item) => t("census:members.selectRow", { name: item.fullName }),
  };
  const dogLabels: UniversalListLabels<DogRow> = {
    ...commonLabels,
    emptyDescription: t("census:dogs.emptyDescription"),
    emptyTitle: t("census:dogs.emptyTitle"),
    search: t("census:dogs.search"),
    selectCheckbox: (item) => t("census:dogs.selectCheckbox", { name: item.name }),
    selectRow: (item) => t("census:dogs.selectRow", { name: item.name }),
  };

  const errorMessage =
    error === undefined
      ? undefined
      : isApiError(error, "INVALID_FILTER")
        ? t("errors:INVALID_FILTER")
        : t("census:list.genericError");

  // The list's `q`, filters, sort and visible columns (CONVENCIONS_API §4). «Exportar selecció» is
  // `filter=id:in:{ids}` alone (R-03-24): the selection outlives a new search or filter, and ANDing
  // them would drop selected rows.
  const runExport = (
    format: "pdf" | "xlsx",
    current: UniversalListState,
    selected?: readonly string[],
  ) => {
    void listExport.run(
      kind === "members" ? "/members/export" : "/dogs/export",
      {
        columns: current.columns.join(","),
        format,
        sort: current.sort,
        ...(selected === undefined
          ? { filter: apiFilters(current.filters), ...(current.q === "" ? {} : { q: current.q }) }
          : { filter: [`id:in:${selected.join(",")}`] }),
      },
      selected === undefined ? "list" : "selection",
    );
  };
  const exportProps = {
    exportBusy: listExport.busy,
    ...(listExport.error?.source === "list" ? { exportError: listExport.error.message } : {}),
    onExport: (format: "pdf" | "xlsx", current: UniversalListState) => {
      runExport(format, current);
    },
  };
  const applied = (data?.appliedFilters ?? []).map((filter) => {
    const definitions = kind === "members" ? memberFilterColumns : dogFilterColumns;
    const value = filterValue(filter.value);
    const memberItems = (data?.items ?? []) as MemberRow[];
    const dogItems = (data?.items ?? []) as DogRow[];
    const dateColumn =
      definitions.find((definition) => definition.key === filter.field)?.type === "date";
    const dateLabel =
      dateColumn && filter.op !== "exists"
        ? [...new Set(value.split(",").map((part) => formatDate(part, locale, timeZone)))].join(
            " – ",
          )
        : undefined;
    const valueLabel =
      dateLabel ??
      (kind === "members" && filter.field === "planId"
        ? (memberItems.find((item) => item.plan?.id === value)?.plan?.name ?? value)
        : kind === "dogs" && filter.field === "levelId"
          ? (dogItems.find((item) => item.level?.id === value)?.level?.name ?? value)
          : kind === "dogs" && filter.field === "memberId"
            ? (dogItems.find((item) => item.owner?.id === value)?.owner?.fullName ?? value)
            : kind === "members" && filter.field === "displayStatus"
              ? memberDisplayStatusFilterLabel(value, t)
              : value === "true"
                ? t("census:values.yes")
                : value === "false"
                  ? t("census:values.no")
                  : value);
    return {
      field: filter.field,
      fieldLabel:
        definitions.find((definition) => definition.key === filter.field)?.label ?? filter.field,
      operator: filter.op,
      value,
      valueLabel,
    };
  });

  return (
    <div className="census-page">
      <header className="census-page__header">
        <h1>
          {kind === "members" ? t("census:members.title") : t("census:dogs.title")}
          {activeCount === undefined ? null : (
            <Badge>
              {kind === "members"
                ? t("census:members.activeCount", { count: activeCount })
                : t("census:dogs.activeCount", { count: activeCount })}
            </Badge>
          )}
        </h1>
        {/* «Nou abonat» opens the S04 signup form inside the back office (S03 §2 D5, open point 1);
            that form does not exist yet, so the button stays hidden instead of a dead link. */}
        {kind === "members" ? (
          // S11 R-11-13: the members of the list's current filters and search (GET /members's).
          <Button
            onClick={() => {
              setAnnouncement({ filters: apiFilters(state.filters), kind: "filters", q: state.q });
            }}
            variant="secondary"
          >
            <Icon aria-hidden="true" name="send" />
            {t("census:members.bulk.sendAnnouncement")}
          </Button>
        ) : null}
      </header>
      {announcementSent === undefined ? null : (
        <AnnouncementSent
          count={announcementSent}
          onDismiss={() => {
            setAnnouncementSent(undefined);
          }}
        />
      )}

      {kind === "members" ? (
        <UniversalList<MemberRow>
          appliedFilters={applied}
          bulkActions={(ids) => (
            <>
              <Button
                onClick={() => {
                  setAnnouncement({ kind: "selection", memberIds: ids });
                }}
                variant="ghost"
              >
                <Icon aria-hidden="true" name="send" />
                {t("census:members.bulk.sendAnnouncement")}
              </Button>
              <Button
                aria-busy={listExport.busy || undefined}
                disabled={listExport.busy}
                onClick={() => {
                  runExport("xlsx", state, ids);
                }}
                variant="ghost"
              >
                <Icon aria-hidden="true" name="export" />
                {t("census:members.bulk.exportSelection")}
              </Button>
              {listExport.error?.source === "selection" ? (
                <span className="ah-universal-list__export-error" role="alert">
                  {listExport.error.message}
                </span>
              ) : null}
              {/* Mockup D5's «Canviar nivell» waits for a bulk level endpoint in the contract
                  (AGENTS rule 3: no dead action; E11-W02 round 3). */}
            </>
          )}
          caption={t("census:members.caption")}
          columns={memberColumns}
          {...(errorMessage === undefined ? {} : { error: errorMessage })}
          filterColumns={memberFilterColumns.map((column) =>
            dateFilterInput(column, timeZone, t("census:list.dateFrom"), t("census:list.dateTo")),
          )}
          labels={memberLabels}
          listKey="members"
          loadFilterValues={loadFilterValues}
          loading={loading}
          onCreateView={savedViews.create}
          onDeleteView={savedViews.remove}
          {...exportProps}
          onRenameView={savedViews.rename}
          onRetry={retry}
          onStateChange={setState}
          rowHref={(item) => `/abonats/${item.id}`}
          rowKey={(item) => item.id}
          rows={(data?.items ?? []) as MemberRow[]}
          savedViews={savedViews.views}
          selectable
          state={state}
          statusFilter={{
            field: "status",
            label: t("census:members.statusLabel"),
            options: [
              { label: t("census:members.statuses.active"), value: "ACTIVE" },
              { label: t("census:members.statuses.left"), value: "LEFT" },
              { label: t("census:members.statuses.all"), value: "" },
            ],
          }}
          totalPages={data?.totalPages ?? 0}
        />
      ) : (
        <UniversalList<DogRow>
          appliedFilters={applied}
          bulkActions={(ids) => (
            <>
              <Button
                aria-busy={ownersPending || undefined}
                disabled={ownersPending}
                onClick={() => void announceToOwners(ids)}
                variant="ghost"
              >
                <Icon aria-hidden="true" name="send" />
                {t("census:dogs.bulk.sendAnnouncement")}
              </Button>
              {ownersError === undefined ? null : (
                <span className="ah-universal-list__export-error" role="alert">
                  {ownersError}
                </span>
              )}
            </>
          )}
          caption={t("census:dogs.caption")}
          columns={dogColumns}
          {...(errorMessage === undefined ? {} : { error: errorMessage })}
          filterColumns={dogFilterColumns.map((column) =>
            dateFilterInput(column, timeZone, t("census:list.dateFrom"), t("census:list.dateTo")),
          )}
          labels={dogLabels}
          listKey="dogs"
          loadFilterValues={loadFilterValues}
          loading={loading}
          onCreateView={savedViews.create}
          onDeleteView={savedViews.remove}
          {...exportProps}
          onRenameView={savedViews.rename}
          onRetry={retry}
          onStateChange={setState}
          rowHref={(item) => `/gossos/${item.id}`}
          rowKey={(item) => item.id}
          rows={(data?.items ?? []) as DogRow[]}
          savedViews={savedViews.views}
          selectable
          state={state}
          statusFilter={{
            field: "status",
            label: t("census:dogs.statusLabel"),
            options: [
              { label: t("census:dogs.statuses.active"), value: "ACTIVE" },
              { label: t("census:dogs.statuses.inactive"), value: "INACTIVE" },
              { label: t("census:dogs.statuses.all"), value: "" },
            ],
          }}
          totalPages={data?.totalPages ?? 0}
        />
      )}
      {announcement === undefined ? null : (
        <SendAnnouncementDialog
          audience={announcement}
          client={client}
          onClose={() => {
            setAnnouncement(undefined);
          }}
          onSent={(count) => {
            setAnnouncement(undefined);
            setAnnouncementSent(count);
          }}
        />
      )}
    </div>
  );
}

export function MembersPage({ client }: { client: ApiClient }) {
  return <CensusListPage client={client} kind="members" />;
}

export function DogsPage({ client }: { client: ApiClient }) {
  return <CensusListPage client={client} kind="dogs" />;
}
