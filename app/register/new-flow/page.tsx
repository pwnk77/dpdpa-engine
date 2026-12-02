import { readStore } from "../../../lib/store";
import { UNASSIGNED } from "../../../src/types";
import { FlowForm } from "../forms";

export default async function NewFlow({ searchParams }: { searchParams: Promise<{ activity?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await readStore();
  const reg = s.engagement.register;
  const act = reg.activities.find((a) => a.id === sp.activity);
  const silos = (s.scopingAnswers?.B15 as string[] | undefined)?.filter((x) => x !== "other");

  return (
    <>
      <p className="small"><a href={`/register#${sp.activity ?? ""}`}>← Register</a></p>
      <h1>Add a flow{act ? ` to ${act.id} ${act.name}` : sp.activity === UNASSIGNED ? " (activity not decided yet)" : ""}</h1>
      <p className="lead">One movement of personal data into, within or out of a silo. If the same data moves for a different reason, add a separate flow under that activity.</p>
      {sp.error && <div className="notice error">{sp.error}</div>}
      <FlowForm reg={reg} silos={silos} activityId={sp.activity} />
    </>
  );
}
