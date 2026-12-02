import type { ReactNode } from "react";

import { navigateInApp } from "../booking/shared";

import "./instructor.css";

export function StudentLink({
  children,
  dogId,
  supportClassId,
}: {
  children: ReactNode;
  dogId: string;
  supportClassId?: string | undefined;
}) {
  const base =
    supportClassId === undefined
      ? "/instructor"
      : `/suport/classes/${encodeURIComponent(supportClassId)}`;
  const href = `${base}/alumnes/${encodeURIComponent(dogId)}`;
  return (
    <a
      className="instructor-student-link"
      href={href}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        navigateInApp(href);
      }}
    >
      {children}
    </a>
  );
}
