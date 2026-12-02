import { deleteActivity, deleteCounterparty, deleteFlow, deleteSystem, setFlowValidation } from "../../lib/actions";
import { VALIDATION_LABEL } from "../../src/labels";
import type { Flow } from "../../src/types";

const DELETE = { activity: deleteActivity, flow: deleteFlow, system: deleteSystem, counterparty: deleteCounterparty };

// Edit and Delete on a row. Delete opens a confirm step first; nothing is removed on the first click.
export function RowActions({ kind, id, back }: { kind: keyof typeof DELETE; id: string; back: string }) {
  return (
    <div className="rowactions">
      <a href={`/register/${kind}/${id}`}>Edit</a>
      <details className="confirm">
        <summary>Delete</summary>
        <form action={DELETE[kind]}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={back} />
          <span>Delete {id}?</span> <button className="danger small-btn" type="submit">Yes, delete</button>
        </form>
      </details>
    </div>
  );
}

// One-click check status for a flow, in place of a dropdown and a Save button.
export function FlowCheck({ flow, back }: { flow: Flow; back: string }) {
  const button = (to: Flow["validation"], label: string) => (
    <form action={setFlowValidation} key={to}>
      <input type="hidden" name="flowId" value={flow.id} />
      <input type="hidden" name="validation" value={to} />
      <input type="hidden" name="back" value={back} />
      <button className="link" type="submit">{label}</button>
    </form>
  );
  return (
    <div className="flowcheck">
      <span className={`vs vs-${flow.validation}`}>{VALIDATION_LABEL[flow.validation]}</span>
      <div className="flowcheck-actions">
        {flow.validation !== "reconciled" && button("reconciled", "Mark checked")}
        {flow.validation !== "unmatched" && button("unmatched", "Didn't match")}
        {flow.validation !== "silo_reported" && button("silo_reported", "Undo")}
      </div>
    </div>
  );
}
