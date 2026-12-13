import { apiWritesInFlight } from "@agilityhub/api-client";
import {
  type BuildVersion,
  Button,
  Card,
  isOtherBuild,
  isSafeMoment,
  readDeployedVersion,
  reloadDocument,
} from "@agilityhub/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { RUNNING_BUILD } from "../build-version";
import { prepareMemberAppReload, useWorkerUpdated } from "../pwa/update";

function label(build: BuildVersion) {
  return build.commit === null ? build.version : build.version + " · " + build.commit.slice(0, 8);
}

export function AppVersionCard({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation("common");
  const workerUpdated = useWorkerUpdated();
  const [latest, setLatest] = useState<BuildVersion | null>();
  const [attempt, setAttempt] = useState(0);
  const [updating, setUpdating] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (RUNNING_BUILD.commit === null) return;
    let active = true;
    void readDeployedVersion((url, init) =>
      fetch(url, { ...init, signal: AbortSignal.timeout(10000) }),
    ).then((result) => {
      if (active) setLatest(result?.commit == null ? null : result);
    });
    return () => {
      active = false;
    };
  }, [attempt, workerUpdated]);

  // Only release builds have an identity to compare.
  if (RUNNING_BUILD.commit === null) return null;
  const available = workerUpdated || isOtherBuild(RUNNING_BUILD, latest ?? undefined);
  const update = async () => {
    setBusy(false);
    if (isSafeMoment(document, () => apiWritesInFlight() > 0)) {
      setUpdating(true);
      await prepareMemberAppReload();
      setUpdating(false);
      if (isSafeMoment(document, () => apiWritesInFlight() > 0)) {
        reloadDocument();
        return;
      }
    }
    setBusy(true);
  };
  return (
    <Card className="profile-version">
      <h2>{t("newVersion.title")}</h2>
      <dl aria-live="polite">
        <div>
          <dt>{t("newVersion.installed")}</dt>
          <dd>{label(RUNNING_BUILD)}</dd>
        </div>
        <div>
          <dt>{t("newVersion.latest")}</dt>
          <dd>
            {latest === undefined
              ? t("newVersion.checking")
              : latest === null
                ? t("newVersion.unavailable")
                : label(latest)}
          </dd>
        </div>
      </dl>
      {busy ? (
        <small role="status">{t("newVersion.busy")}</small>
      ) : latest && !available ? (
        <small>{t("newVersion.current")}</small>
      ) : null}
      {available ? (
        <Button disabled={disabled || updating} onClick={() => void update()}>
          {t("newVersion.update")}
        </Button>
      ) : (
        <Button
          disabled={latest === undefined}
          variant="secondary"
          onClick={() => {
            setLatest(undefined);
            setAttempt((value) => value + 1);
          }}
        >
          {t("newVersion.check")}
        </Button>
      )}
    </Card>
  );
}
