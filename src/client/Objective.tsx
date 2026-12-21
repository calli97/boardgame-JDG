import type { ObjectiveView } from "../logic/game.ts";

export function ObjectiveCard({ o, owner }: { o: ObjectiveView; owner?: string }) {
  return (
    <div className="objective">
      {owner && <b>{owner}</b>}
      <p>{o.text}</p>
      {o.note && <p className="note">{o.note}</p>}
      <ul>
        {o.parts.map((p) => (
          <li key={p.text} className={p.have >= p.need ? "ok" : ""}>
            <span>{p.text}</span>
            <progress value={p.have} max={p.need} aria-label={p.text} />
            <span>{p.have}/{p.need}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
