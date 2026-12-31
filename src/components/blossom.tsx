const PETALS = [0, 72, 144, 216, 288];

/** The petals fill a 100 x 100 box. */
export function Petals() {
  return PETALS.map((angle) => (
    <ellipse key={angle} cx="50" cy="26" rx="15" ry="22" transform={`rotate(${angle} 50 50)`} />
  ));
}
