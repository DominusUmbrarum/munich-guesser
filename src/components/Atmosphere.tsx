// Hintergrund: Grund in der Modusfarbe, drei sehr weiche Lichtflecken, die langsam wandern.
// Die Glasflächen darüber brechen dieses Licht – deshalb liegt es bewusst unter den Kacheln.
export function Atmosphere() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-void">
      <div className="atmo-a drift-a absolute -left-[18vw] -top-[20vh] h-[75vh] w-[65vw] rounded-full blur-3xl" />
      <div className="atmo-b drift-b absolute -bottom-[24vh] -right-[16vw] h-[80vh] w-[65vw] rounded-full blur-3xl" />
      <div className="atmo-c drift-a absolute left-[30vw] top-[38vh] h-[55vh] w-[45vw] rounded-full blur-3xl" />
    </div>
  );
}
