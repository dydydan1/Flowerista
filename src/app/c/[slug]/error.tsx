"use client";

export default function CardError() {
  return (
    <main className="grid min-h-svh place-content-center px-6 text-center">
      <h1 className="text-2xl font-semibold">The card could not load</h1>
      <p className="mt-2 text-stone-600">Check your connection, then reload the page.</p>
    </main>
  );
}
