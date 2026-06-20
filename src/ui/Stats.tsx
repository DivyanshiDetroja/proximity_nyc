interface Props {
  people: number;
  inRange: number;
  matches: number;
  matchRate: string;
}

export default function Stats({ people, inRange, matches, matchRate }: Props) {
  return (
    <div className="stats">
      <div className="stat">
        <div className="k">people</div>
        <div className="v">{people}</div>
      </div>
      <div className="stat">
        <div className="k">in range</div>
        <div className="v">{inRange}</div>
      </div>
      <div className="stat m">
        <div className="k">matches</div>
        <div className="v">{matches}</div>
      </div>
      <div className="stat">
        <div className="k">match rate</div>
        <div className="v">{matchRate}</div>
      </div>
    </div>
  );
}
