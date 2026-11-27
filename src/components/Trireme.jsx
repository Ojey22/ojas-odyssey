// The ship, set into the sea. The bottom edge of this element IS the waterline: the keel and oar blades
// are hidden below it, with a broken reflection and a little foam, so it never looks like it is hovering.
export default function Trireme() {
  return (
    <span className="trireme">
      <span className="trireme-hull">
        <img src="/art/hero/ship.webp" alt="" />
      </span>
      <span className="trireme-reflection">
        <img src="/art/hero/ship.webp" alt="" />
      </span>
      <span className="trireme-foam" />
    </span>
  );
}
