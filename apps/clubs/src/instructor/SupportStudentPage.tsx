import { type ApiClient, type components, useSubmissionKeys } from "@agilityhub/api-client";
import {
  AppBar,
  Button,
  Card,
  Chip,
  EmptyState,
  Skeleton,
  Toast,
  useBranding,
} from "@agilityhub/ui";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { navigateInApp, useLoader } from "../booking/shared";

import { readErrorText, studentName } from "./shared";
import "./instructor.css";

interface StudentProps {
  client: ApiClient;
  classId: string;
  dogId: string;
}
type Task = components["schemas"]["SupportTask"];
type Change = components["schemas"]["SupportTaskChange"];
const tasksPath = "/instructor-support/classes/{classId}/students/{dogId}/tasks";

function SupportTasks({ client, classId, dogId }: StudentProps) {
  const { t } = useTranslation(["instructor", "errors", "enums"]);
  const keys = useSubmissionKeys();
  const [page, setPage] = useState(0);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<Task>();
  const [draft, setDraft] = useState("");
  const [removing, setRemoving] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const load = useCallback(async () => {
    const { data } = await client.GET(tasksPath, {
      params: { path: { classId, dogId }, query: { page } },
    });
    if (data === undefined) throw new TypeError("Missing task list");
    return data;
  }, [client, classId, dogId, page]);
  const list = useLoader(load);
  const submit = async (write: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await write();
      setEditing(undefined);
      setRemoving(undefined);
      list.refetch();
    } catch (cause) {
      setError(readErrorText(t, cause, t("instructor:tasks.loadError")));
      list.refetch();
    } finally {
      setBusy(false);
    }
  };
  const create = () =>
    submit(async () => {
      const body = { text: text.trim() };
      await keys.send(body.text, (key) =>
        client.POST(tasksPath, {
          body,
          params: { path: { classId, dogId }, header: { "Idempotency-Key": key } },
        }),
      );
      setText("");
      setPage(0);
    });
  const openFile = async (taskId: string, fileId: string) => {
    try {
      const tasks = await load();
      const file = tasks
        .find((item) => item.id === taskId)
        ?.attachments.find((item) => item.id === fileId);
      if (!file) throw new TypeError("Attachment unavailable");
      window.open(file.url, "_blank", "noopener,noreferrer");
    } catch (cause) {
      setError(readErrorText(t, cause, t("instructor:tasks.openError")));
    }
  };
  const change = (task: Task, action: Change["action"]) =>
    submit(() =>
      client.PATCH("/instructor-support/classes/{classId}/students/{dogId}/tasks/{id}", {
        params: { path: { classId, dogId, id: task.id } },
        body: {
          action,
          version: task.version,
          ...(action === "EDIT" ? { text: draft.trim() } : {}),
        },
      }),
    );
  return (
    <section className="instructor-screen">
      <h2>{t("instructor:tasks.tasksTitle")}</h2>
      <form
        className="instructor-screen"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <label>
          {t("instructor:tasks.newTaskField")}
          <textarea
            value={text}
            maxLength={2000}
            onChange={(event) => {
              setText(event.currentTarget.value);
            }}
          />
        </label>
        <Button type="submit" disabled={busy || !text.trim()}>
          {t("instructor:tasks.create")}
        </Button>
      </form>
      {error ? <Toast tone="danger">{error}</Toast> : null}
      {list.status === "loading" ? (
        <Skeleton height="5rem" label={t("instructor:tasks.loading")} />
      ) : null}
      {list.status === "error" ? (
        <Toast tone="danger">
          {readErrorText(t, list.error, t("instructor:tasks.loadError"))}{" "}
          <Button
            onClick={() => {
              list.refetch();
            }}
          >
            {t("instructor:tasks.retry")}
          </Button>
        </Toast>
      ) : null}
      {list.status === "ready" ? (
        <>
          {list.data.length === 0 ? <EmptyState title={t("instructor:tasks.empty")} /> : null}
          {list.data.map((task) => (
            <Card key={task.id}>
              <p>{task.text}</p>
              <Chip>{t(`enums:taskState.${task.state}`)}</Chip>
              {task.attachments.map((file) => (
                <p key={file.id}>
                  <Button variant="secondary" onClick={() => void openFile(task.id, file.id)}>
                    {file.name}
                  </Button>
                </p>
              ))}
              {editing?.id === task.id ? (
                <div className="instructor-screen">
                  <label>
                    {t("instructor:tasks.editField")}
                    <textarea
                      value={draft}
                      maxLength={2000}
                      onChange={(e) => {
                        setDraft(e.currentTarget.value);
                      }}
                    />
                  </label>
                  <Button
                    disabled={busy || !draft.trim()}
                    onClick={() => void change(editing, "EDIT")}
                  >
                    {t("instructor:tasks.save")}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditing(undefined);
                    }}
                  >
                    {t("instructor:tasks.cancel")}
                  </Button>
                </div>
              ) : removing === task.id ? (
                <div>
                  <p>{t("instructor:tasks.deleteConfirm")}</p>
                  <Button disabled={busy} onClick={() => void change(task, "DELETE")}>
                    {t("instructor:tasks.deleteAction")}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setRemoving(undefined);
                    }}
                  >
                    {t("instructor:tasks.cancel")}
                  </Button>
                </div>
              ) : (
                <div className="instructor-sheet__actions">
                  <Button
                    disabled={busy}
                    variant="secondary"
                    onClick={() => {
                      setEditing(task);
                      setDraft(task.text);
                      setRemoving(undefined);
                    }}
                  >
                    {t("instructor:tasks.edit")}
                  </Button>
                  <Button
                    disabled={busy}
                    variant="secondary"
                    onClick={() =>
                      void change(task, task.state === "PENDING" ? "COMPLETE" : "REOPEN")
                    }
                  >
                    {t(
                      task.state === "PENDING"
                        ? "instructor:tasks.complete"
                        : "instructor:tasks.reopen",
                    )}
                  </Button>
                  <Button
                    disabled={busy}
                    variant="secondary"
                    onClick={() => {
                      setRemoving(task.id);
                      setEditing(undefined);
                    }}
                  >
                    {t("instructor:tasks.remove")}
                  </Button>
                </div>
              )}
            </Card>
          ))}
          {page > 0 ? (
            <Button
              variant="secondary"
              onClick={() => {
                setPage(page - 1);
              }}
            >
              {t("instructor:tasks.back")}
            </Button>
          ) : null}
          {list.data.length === 50 ? (
            <Button
              variant="secondary"
              onClick={() => {
                setPage(page + 1);
              }}
            >
              {t("instructor:tasks.more")}
            </Button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export function SupportStudentPage({ client, classId, dogId }: StudentProps) {
  const { t } = useTranslation(["instructor", "errors"]);
  const branding = useBranding();
  const load = useCallback(async () => {
    const { data } = await client.GET("/instructor-support/classes/{id}/attendance", {
      params: { path: { id: classId } },
    });
    return data?.rows.find((row) => row.dogId === dogId);
  }, [client, classId, dogId]);
  const student = useLoader(load);
  const row = student.status === "ready" ? student.data : undefined;
  return (
    <section className="instructor-screen">
      <AppBar
        start={
          <Button
            variant="secondary"
            onClick={() => {
              navigateInApp(`/suport/classes/${encodeURIComponent(classId)}`);
            }}
          >
            {t("instructor:tasks.back")}
          </Button>
        }
        title={row ? <h1>{studentName(t, row)}</h1> : undefined}
      />
      {student.status === "loading" ? (
        <Skeleton height="6rem" label={t("instructor:attendance.loading")} />
      ) : null}
      {student.status === "error" ? (
        <Toast tone="danger">
          {readErrorText(t, student.error, t("instructor:attendance.loadError"))}{" "}
          <Button
            onClick={() => {
              student.refetch();
            }}
          >
            {t("instructor:tasks.retry")}
          </Button>
        </Toast>
      ) : null}
      {student.status === "ready" && row === undefined ? (
        <EmptyState title={t("errors:NOT_FOUND")} />
      ) : null}
      {row ? (
        <>
          <Card>
            {row.dogPhotoThumbnailUrl || row.dogPhotoUrl ? (
              <img
                className="instructor-sheet__photo"
                src={row.dogPhotoThumbnailUrl ?? row.dogPhotoUrl ?? undefined}
                alt={row.dogName}
              />
            ) : null}
            <p>
              {t("instructor:student.owner", { name: row.memberFullName ?? row.memberFirstName })}
            </p>
            {row.levelCode ? <Chip>{row.levelCode}</Chip> : null}
          </Card>
          {branding.modules.includes("TASKS") ? (
            <SupportTasks client={client} classId={classId} dogId={dogId} />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
