import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-zinc-50 px-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">PathMapper</h1>
      <p className="max-w-md text-zinc-600">
        Plan walking, running, and cycling routes by distance, time, or
        destination — with pace and calorie guidance built in.
      </p>
      <Link
        href="/plan"
        className="rounded-full bg-blue-600 px-6 py-3 text-white font-medium hover:bg-blue-700 transition-colors"
      >
        Plan a route
      </Link>
    </main>
  );
}
