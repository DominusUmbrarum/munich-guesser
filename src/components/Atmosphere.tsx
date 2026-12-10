// Hintergrund: schwarzer Grund, zwei sehr weiche Lichtflecken, die langsam wandern.
export function Atmosphere() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-void">
      <div className="drift-a absolute -left-[20vw] -top-[18vh] h-[70vh] w-[70vw] rounded-full bg-[radial-gradient(closest-side,rgba(240,53,127,0.22),transparent)] blur-3xl" />
      <div className="drift-b absolute -bottom-[22vh] -right-[18vw] h-[75vh] w-[70vw] rounded-full bg-[radial-gradient(closest-side,rgba(156,198,170,0.16),transparent)] blur-3xl" />
    </div>
  );
}
