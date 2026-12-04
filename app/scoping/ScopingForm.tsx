"use client";

import { useMemo, useState } from "react";
import { Icon } from "../components/Icons";

export type ScopingOption = { value: string; label: string };
export type ScopingQuestion = { id: string; text: string; type: "single" | "multi" | "text"; options?: ScopingOption[] };
export type ScopingSection = { id: string; title: string; note: string; questions: ScopingQuestion[] };

type Answer = string | string[];
type Answers = Record<string, Answer>;

const answered = (v: Answer | undefined) =>
  Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim().length > 0 : false;

// The questionnaire, in sections, with a live count as questions are answered.
export function ScopingForm({
  action,
  sections,
  initial,
  problems,
}: {
  action: (formData: FormData) => void | Promise<void>;
  sections: ScopingSection[];
  initial: Answers;
  problems: Record<string, string>;
}) {
  const [answers, setAnswers] = useState<Answers>(initial);

  const all = useMemo(() => sections.flatMap((s) => s.questions), [sections]);
  const doneAll = all.filter((q) => answered(answers[q.id])).length;
  const pct = all.length ? Math.round((doneAll / all.length) * 100) : 0;

  const set = (id: string, value: Answer) => setAnswers((prev) => ({ ...prev, [id]: value }));
  const toggle = (id: string, value: string) =>
    setAnswers((prev) => {
      const cur = Array.isArray(prev[id]) ? (prev[id] as string[]) : [];
      return { ...prev, [id]: cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value] };
    });

  return (
    <form action={action} className="panel scoping-form">
      {sections.map((section) => {
        const total = section.questions.length;
        const done = section.questions.filter((q) => answered(answers[q.id])).length;
        const complete = total > 0 && done === total;
        return (
          <section className="q-section" data-done={complete} key={section.id}>
            <div className="q-section-head">
              <div className="q-section-title">
                <h2>{section.title}</h2>
                <p className="small muted">{section.note}</p>
              </div>
              <div className="q-count" aria-label={`${done} of ${total} answered`}>
                {complete && <Icon name="check" size={13} />}
                <span>{done}</span>/{total}
              </div>
            </div>
            <div className="bar q-bar" aria-hidden="true">
              <div style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} className={complete ? "full" : ""} />
            </div>

            <div className="q-list">
              {section.questions.map((q, n) => {
                const v = answers[q.id];
                const isAnswered = answered(v);
                const problem = problems[q.id];
                return (
                  <div
                    key={q.id}
                    id={`q-${q.id}`}
                    className={`q-row${problem ? " missing" : ""}`}
                    data-answered={isAnswered}
                    style={{ animationDelay: `${Math.min(n, 8) * 28}ms` }}
                  >
                    <div className="q-code">{q.id}</div>
                    <div className="q-body">
                      <div className="q-text" id={`qt-${q.id}`}>{q.text}</div>

                      {q.type === "text" && (
                        <textarea
                          name={q.id}
                          rows={2}
                          defaultValue={(v as string) ?? ""}
                          onChange={(e) => set(q.id, e.currentTarget.value)}
                          aria-labelledby={`qt-${q.id}`}
                        />
                      )}

                      {q.type === "single" && (
                        <div className="checks" role="radiogroup" aria-labelledby={`qt-${q.id}`}>
                          {(q.options ?? []).map((o) => (
                            <label key={o.value}>
                              <input
                                type="radio"
                                name={q.id}
                                value={o.value}
                                defaultChecked={v === o.value}
                                onChange={() => set(q.id, o.value)}
                              />
                              {o.label}
                            </label>
                          ))}
                        </div>
                      )}

                      {q.type === "multi" && (
                        <div className="checks" role="group" aria-labelledby={`qt-${q.id}`}>
                          {(q.options ?? []).map((o) => (
                            <label key={o.value}>
                              <input
                                type="checkbox"
                                name={q.id}
                                value={o.value}
                                defaultChecked={Array.isArray(v) && v.includes(o.value)}
                                onChange={() => toggle(q.id, o.value)}
                              />
                              {o.label}
                            </label>
                          ))}
                        </div>
                      )}

                      {problem && <div className="problem">{problem}</div>}
                    </div>
                    <span className="q-tick" aria-hidden="true"><Icon name="check" size={12} /></span>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="scoping-actions">
        <div className="sa-progress">
          <span className="sa-label" data-done={doneAll === all.length && all.length > 0}>
            {doneAll === all.length && all.length > 0 ? `All ${all.length} answered` : `${doneAll} of ${all.length} answered`}
          </span>
          <div className="bar" aria-hidden="true">
            <div style={{ width: `${pct}%` }} className={pct === 100 ? "full" : ""} />
          </div>
        </div>
        <div className="sa-note muted small">Overlays update once every question is answered.</div>
        <button type="submit">Save and run scoping</button>
      </div>
    </form>
  );
}
