/** The same words for a wrong link and a deactivated card, so neither can be told apart. */
export default function CardUnavailable() {
  return (
    <main className="grid min-h-svh place-content-center px-6 text-center">
      <h1 className="text-2xl font-semibold">Card unavailable</h1>
      <p className="mt-2 text-stone-600">This card cannot be shown.</p>
    </main>
  );
}
