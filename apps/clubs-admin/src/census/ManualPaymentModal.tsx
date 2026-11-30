import {
  isApiError,
  useSubmissionKeys,
  type ApiClient,
  type components,
} from "@agilityhub/api-client";
import { minorUnits, useClubFormats } from "@agilityhub/i18n";
import { Button, Input, Modal, Select, Textarea, useBranding } from "@agilityhub/ui";
import { useState, type SyntheticEvent } from "react";
import { useTranslation } from "react-i18next";

import { clubToday } from "../billing/shared";

type Payment = components["schemas"]["UpfrontPayment"];
type Change = components["schemas"]["ManualPaymentChange"];
export function canAdjustPayment(p: Payment) {
  return (
    (p.provider?.type == null || p.provider.type === "MANUAL") &&
    !p.activityRegistrationId &&
    !p.bookingId &&
    !p.provider?.checkoutSessionId &&
    !p.dispute &&
    p.refunds.length === 0 &&
    ["DUE", "PARTIAL", "PAID"].includes(p.status)
  );
}

export function ManualPaymentModal({
  client,
  payment,
  memberName,
  onSaved,
  onClose,
}: {
  client: ApiClient;
  payment: Payment;
  memberName: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(["admin-census", "enums", "errors"]);
  const actionLabels = {
    SETTLE: t("admin-census:member.billing.SETTLE"),
    CHANGE_DUE: t("admin-census:member.billing.CHANGE_DUE"),
    CANCEL: t("admin-census:member.billing.CANCEL"),
    REVERSE: t("admin-census:member.billing.REVERSE"),
  };
  const { timeZone } = useBranding();
  const formats = useClubFormats();
  const keys = useSubmissionKeys();
  const currency = payment.amountDue.currency;
  const [action, setAction] = useState<Change["action"]>(
    payment.status === "PAID" ? "REVERSE" : "SETTLE",
  );
  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<components["schemas"]["ManualChannel"]>("CASH");
  const [paidOn, setPaidOn] = useState(() => clubToday(timeZone));
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const needsAmount = action === "SETTLE" || action === "CHANGE_DUE";
  const amountMinor = minorUnits(amount, currency);
  const choices: Change["action"][] =
    payment.status === "PAID" ? ["REVERSE"] : ["SETTLE", "CHANGE_DUE", "CANCEL"];
  if (payment.status === "PARTIAL") choices.push("REVERSE");
  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reason.trim() || (needsAmount && (amountMinor === undefined || amountMinor <= 0))) return;
    const body: Change = {
      action,
      expectedStatus: payment.status,
      expectedDue: payment.amountDue,
      expectedPaid: payment.amountPaid,
      reason: reason.trim(),
      ...(needsAmount && amountMinor !== undefined ? { amount: { amountMinor, currency } } : {}),
      ...(action === "SETTLE" ? { channel, paidOn } : {}),
    };
    setPending(true);
    setError(undefined);
    try {
      await keys.send(JSON.stringify([payment.id, body]), (key) =>
        client.POST("/upfront-payments/{id}/adjustments", {
          body,
          params: { path: { id: payment.id }, header: { "Idempotency-Key": key } },
        }),
      );
      onSaved();
    } catch (cause) {
      setError(isApiError(cause) ? cause.code : "NETWORK");
    } finally {
      setPending(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!pending}
      title={t("admin-census:member.billing.managePayment")}
      closeLabel={t("admin-census:common.close")}
    >
      <form onSubmit={(event) => void submit(event)} className="member-billing__form">
        <p>
          {memberName} · {t(`enums:upfrontConcept.${payment.concept}`)} ·{" "}
          {formats.formatMoneyMinor(payment.amountPaid)} /{" "}
          {formats.formatMoneyMinor(payment.amountDue)}
        </p>
        <label>
          {t("admin-census:member.billing.managePayment")}
          <Select
            value={action}
            onChange={(e) => {
              setAction(e.currentTarget.value as Change["action"]);
              setError(undefined);
            }}
          >
            {choices.map((value) => (
              <option key={value} value={value}>
                {actionLabels[value]}
              </option>
            ))}
          </Select>
        </label>
        {needsAmount && (
          <label>
            {t("admin-census:member.billing.adjustAmount")} ({currency})
            <Input
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.currentTarget.value);
              }}
            />
          </label>
        )}
        {action === "SETTLE" && (
          <>
            <label>
              {t("admin-census:member.billing.channel")}
              <Select
                value={channel}
                onChange={(e) => {
                  setChannel(e.currentTarget.value as typeof channel);
                }}
              >
                {(["CASH", "TRANSFER", "BIZUM"] as const).map((value) => (
                  <option value={value} key={value}>
                    {t(`enums:paymentChannel.${value}`)}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              {t("admin-census:member.billing.paidAt")}
              <Input
                required
                type="date"
                max={clubToday(timeZone)}
                value={paidOn}
                onChange={(e) => {
                  setPaidOn(e.currentTarget.value);
                }}
              />
            </label>
          </>
        )}
        {action === "CANCEL" && <p>{t("admin-census:member.billing.cancelExplanation")}</p>}
        {action === "REVERSE" && <p>{t("admin-census:member.billing.reverseExplanation")}</p>}
        <label>
          {t("admin-census:member.billing.reason")}
          <Textarea
            required
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.currentTarget.value);
            }}
          />
        </label>
        {error && <p role="alert">{t(`errors:${error}`)}</p>}
        <Button
          type="submit"
          disabled={
            pending ||
            reason.trim() === "" ||
            (needsAmount && !(amountMinor !== undefined && amountMinor > 0))
          }
        >
          {actionLabels[action]}
        </Button>
      </form>
    </Modal>
  );
}
