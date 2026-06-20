interface Props {
  prob: number;   // 0–100
  num: number;    // 5–60
  range: number;  // 20–200
  onProb: (v: number) => void;
  onNum: (v: number) => void;
  onRange: (v: number) => void;
  onClear: () => void;
}

export default function Controls({ prob, num, range, onProb, onNum, onRange, onClear }: Props) {
  return (
    <div className="controls">
      <div className="ctrl">
        <label>
          match chance <span>{prob}%</span>
        </label>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={prob}
          aria-label="match probability"
          onChange={e => onProb(+e.target.value)}
        />
      </div>
      <div className="ctrl">
        <label>
          people / venue <span>{num}</span>
        </label>
        <input
          type="range"
          min={5}
          max={60}
          step={1}
          value={num}
          aria-label="people per spawn"
          onChange={e => onNum(+e.target.value)}
        />
      </div>
      <div className="ctrl">
        <label>
          range <span>{range} m</span>
        </label>
        <input
          type="range"
          min={20}
          max={200}
          step={5}
          value={range}
          aria-label="proximity range in meters"
          onChange={e => onRange(+e.target.value)}
        />
      </div>
      <button className="btn" type="button" onClick={onClear}>
        clear
      </button>
    </div>
  );
}
